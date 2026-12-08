import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { categoryIcon } from '../../components/icons';
import { OptionThumb } from '../../components/OptionThumb';
import { Icon } from '../../components/ui';
import { SAMPLES } from '../../data/samples';
import { chosenOn, put, type Scope } from '../../model/apply';
import { makeLookup } from '../../model/budget';
import { WALL_AREA } from '../../model/categories';
import { isOn } from '../../model/libraries';
import { roomOf } from '../../model/things';
import type { Option, Project, Target } from '../../model/types';
import { useStore } from '../../store';
import type { Part } from './hands';

/** Wood looks, which are veneers on a cabinet. The rest of the cabinet finishes are paint. */
const WOOD = /veneer|walnut|oak|teak|wood|pine|maple|cherry|birch|hickory|timber|bamboo/i;
/** Floors that are tile, then concrete, then planks. Carpet isn't any of them. */
const TILE = /tile|porcelain|travertine|slate|saltillo|terracotta|checkerboard|zellige|terrazzo|mosaic|marble/i;
const CONCRETE = /concrete|cement/i;
const PLANK = /lvp|plank|hardwood|board|engineered|wood|oak|pine|hickory|walnut|maple|bamboo|laminate/i;

interface Pick { option: Option; category: string }
interface Group { label: string; icon: ReturnType<typeof categoryIcon>; picks: Pick[] }

/** Each finish once, yours first and then the samples, made for these kinds of surface. */
function finishes(p: Project, categories: string[]): Pick[] {
  const seen = new Set<string>(), off = useStore.getState().off;
  // Anything switched off in its library isn't offered.
  return categories.flatMap((category) => [...p.catalog, ...SAMPLES].filter((o) => o.category === category && !o.isNone && isOn(off, o)).map((option) => ({ option, category })))
    .filter((x) => !seen.has(x.option.name) && !!seen.add(x.option.name));
}

/** What suits what was clicked: tile, concrete and planks on a floor, countertops on a counter, and on anything standing up, paint, wallpaper, veneers and tile. */
function groupsFor(p: Project, target: Target, part: Part): Group[] {
  const named = (picks: Pick[], test: RegExp, not?: RegExp) => picks.filter((x) => test.test(x.option.name) && !not?.test(x.option.name));
  if (part === 'floor') {
    const all = finishes(p, ['Floor']);
    return [
      { label: 'Tiles', icon: categoryIcon('Wall tile'), picks: named(all, TILE) },
      { label: 'Concrete', icon: categoryIcon('Floor'), picks: named(all, CONCRETE, TILE) },
      { label: 'Planks', icon: categoryIcon('Floor'), picks: named(all, PLANK, new RegExp(`${TILE.source}|${CONCRETE.source}`, 'i')) },
    ];
  }
  if (part === 'top') return [{ label: 'Countertops', icon: categoryIcon('Countertop'), picks: finishes(p, ['Countertop']) }];
  const thing = target.kind === 'thing' ? p.things.find((t) => t.id === target.id) : undefined;
  // A cabinet takes the finishes made for its kind. Pieces you already have, like the entry cabinet, aren't finishes.
  if (thing && thing.category !== WALL_AREA) {
    const all = finishes(p, [thing.category]).filter((x) => x.option.status !== 'installed');
    return [
      { label: 'Veneers', icon: categoryIcon(thing.category), picks: named(all, WOOD) },
      { label: 'Paint', icon: categoryIcon('Wall paint'), picks: all.filter((x) => !WOOD.test(x.option.name)) },
    ];
  }
  // A patch of wall, like a backsplash or the end of a half wall, can be faced in cabinet veneer too.
  return [
    { label: 'Paint', icon: categoryIcon('Wall paint'), picks: finishes(p, ['Wall paint']) },
    { label: 'Wallpaper', icon: categoryIcon('Accent wallpaper'), picks: finishes(p, ['Accent wallpaper']) },
    ...(thing ? [{ label: 'Veneers', icon: categoryIcon('Base cabinets'), picks: named(finishes(p, ['Base cabinets']), WOOD) }] : []),
    { label: 'Tiles', icon: categoryIcon('Wall tile'), picks: finishes(p, ['Wall tile', 'Backsplash']) },
  ];
}

const close = () => useStore.setState({ patterns: null });

/** Finishes for whatever was right-clicked, where it was clicked. */
export function Patterns() {
  const at = useStore((s) => s.patterns), project = useStore((s) => s.project);
  useStore((s) => s.off);
  const box = useRef<HTMLDivElement>(null), [spot, setSpot] = useState<{ left: number; top: number }>();
  const target = at?.target, thing = target?.kind === 'thing' ? project.things.find((t) => t.id === target.id) : undefined;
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
  if (!at || !target || (target.kind === 'thing' && !thing)) return null;
  const { part } = at, groups = groupsFor(project, target, part).filter((g) => g.picks.length);
  const now = (x: Pick) => (thing?.category === WALL_AREA ? thing.optionId : chosenOn(project, target, x.category)) === x.option.id;
  const pick = (x: Pick) => {
    const { edit } = useStore.getState();
    if (thing?.category === WALL_AREA) {
      // Every patch with the same name in the room changes together, like the whole backsplash.
      const lookup = makeLookup(project.catalog), room = roomOf(project, thing, lookup);
      edit((p) => { for (const y of p.things) if (y.category === WALL_AREA && (y.name ?? '') === (thing.name ?? '') && roomOf(p, y, lookup) === room) y.optionId = x.option.id; });
    } else {
      // Paint goes on every wall in the room, and the rest on the one wall. Cabinets and counters change all through the room, to match.
      const scope: Scope = target.kind === 'wall' ? (x.category === 'Wall paint' ? 'room' : 'one') : target.kind === 'thing' ? 'room' : 'one';
      const next = put(project, target, scope, x.category, x.option.id);
      if (next) edit(() => next);
    }
    close();
  };
  const name = part === 'floor' ? 'the floor' : part === 'top' ? 'the counter' : thing ? (thing.name ?? thing.category).toLowerCase() : 'the wall';
  return (
    <div className="hud patterns" ref={box} role="dialog" aria-label={`Finish for ${name}`} style={spot ?? { left: at.x, top: at.y, visibility: 'hidden' }} onContextMenu={(e) => e.preventDefault()}>
      {groups.length ? groups.map((g) => (
        <section key={g.label} aria-label={g.label}>
          <h3 title={g.label}><Icon name={g.icon} size={18} /></h3>
          <div className="patterns-grid">
            {g.picks.map((x) => (
              <button key={x.option.id} type="button" aria-pressed={now(x)} title={x.option.name} aria-label={x.option.name} onClick={() => pick(x)}><OptionThumb option={x.option} drawnOnly /></button>
            ))}
          </div>
        </section>
      )) : <p>Nothing suits this yet.</p>}
    </div>
  );
}
