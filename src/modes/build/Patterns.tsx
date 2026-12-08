import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { categoryIcon } from '../../components/icons';
import { OptionThumb } from '../../components/OptionThumb';
import { Icon } from '../../components/ui';
import { makeLookup } from '../../model/budget';
import { WALL_AREA } from '../../model/categories';
import { roomOf } from '../../model/things';
import type { Option, Project } from '../../model/types';
import { useStore } from '../../store';
import { Hands } from './hands';

/** The floors first, then the tile and wallpaper made for walls. */
const GROUPS = [
  { label: 'Floor patterns', categories: ['Floor'] },
  { label: 'Decor patterns', categories: ['Backsplash', 'Wall tile', 'Accent wallpaper'] },
];

/** Each pattern once, from your products and the samples. */
function patterns(p: Project, categories: string[]): Option[] {
  const seen = new Set<string>();
  return categories.flatMap((c) => Hands.options(p, c)).filter((o): o is Option => !!o && !o.isNone && !seen.has(o.name) && !!seen.add(o.name));
}

const close = () => useStore.setState({ patterns: null });

/** Patterns for a backsplash, where it was right-clicked. Picking one covers the whole backsplash in that room. */
export function Patterns() {
  const at = useStore((s) => s.patterns), project = useStore((s) => s.project), box = useRef<HTMLDivElement>(null), [spot, setSpot] = useState<{ left: number; top: number }>();
  const thing = at && project.things.find((t) => t.id === at.id);
  // Open from the click, kept on screen.
  useLayoutEffect(() => {
    const el = box.current;
    if (!at || !el) return setSpot(undefined);
    const { width, height } = el.getBoundingClientRect();
    setSpot({ left: Math.max(8, Math.min(at.x, innerWidth - width - 8)), top: Math.max(8, Math.min(at.y, innerHeight - height - 8)) });
  }, [at]);
  // Esc, or a press anywhere else, puts it away.
  useEffect(() => {
    if (!at) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close(); };
    addEventListener('keydown', esc, true); addEventListener('pointerdown', away, true);
    return () => { removeEventListener('keydown', esc, true); removeEventListener('pointerdown', away, true); };
  }, [at]);
  if (!at || !thing) return null;
  const pick = (o: Option) => {
    const lookup = makeLookup(project.catalog), room = roomOf(project, thing, lookup), same = (p: Project) => p.things.filter((x) => x.category === WALL_AREA && (x.name ?? '') === (thing.name ?? '') && roomOf(p, x, lookup) === room);
    useStore.getState().edit((p) => { for (const x of same(p)) x.optionId = o.id; });
    close();
  };
  return (
    <div className="hud patterns" ref={box} role="dialog" aria-label={`Pattern for the ${(thing.name ?? 'wall').toLowerCase()}`} style={spot ?? { left: at.x, top: at.y, visibility: 'hidden' }} onContextMenu={(e) => e.preventDefault()}>
      {GROUPS.map((g) => (
        <section key={g.label} aria-label={g.label}>
          <h3 title={g.label}><Icon name={categoryIcon(g.categories[0])} size={18} /></h3>
          <div className="patterns-grid">
            {patterns(project, g.categories).map((o) => (
              <button key={o.id} type="button" aria-pressed={o.id === thing.optionId} title={o.name} aria-label={o.name} onClick={() => pick(o)}><OptionThumb option={o} drawnOnly /></button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
