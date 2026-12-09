import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { categoryIcon } from '../../components/icons';
import { OptionThumb } from '../../components/OptionThumb';
import { PieceThumb } from '../../components/PieceThumb';
import { Icon } from '../../components/ui';
import { SAMPLES } from '../../data/samples';
import { chosenOn, put, type Scope } from '../../model/apply';
import { makeLookup } from '../../model/budget';
import { WALL_AREA } from '../../model/categories';
import { isOn, pieceOn } from '../../model/libraries';
import { pieceOf, PIECES } from '../../model/pieces';
import { isCabinet } from '../../model/stock';
import { shapeOf } from '../../model/things';
import { roomOf } from '../../model/things';
import { areaCover, faceOf, spanOf } from '../../model/wallArea';
import type { Option, Project, Target, Thing } from '../../model/types';
import { useStore } from '../../store';
import type { Part } from './hands';
import { useRig } from './rig';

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
  // A cabinet takes the finishes made for its kind. Pieces you already have, like the entry cabinet, aren't finishes. Anything else is swapped, not finished.
  if (thing && thing.category !== WALL_AREA && !isCabinet(thing)) return [];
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
    ...(thing ? [{ label: 'Veneers', icon: categoryIcon('Cabinets'), picks: named(finishes(p, ['Cabinets']), WOOD) }] : []),
    { label: 'Tiles', icon: categoryIcon('Wall tile'), picks: finishes(p, ['Wall tile', 'Backsplash']) },
  ];
}

const close = () => useStore.setState({ patterns: null });

/** Others of the same kind to swap a thing for: stock pieces for a cabinet, and products for anything else, each once, as long as they are switched on. */
function swapsFor(p: Project, thing: Thing) {
  const off = useStore.getState().off, shape = shapeOf(thing);
  if (PIECES.some((x) => x.shape === shape)) return { pieces: PIECES.filter((x) => x.shape === shape && pieceOn(off, x)), now: pieceOf(thing, shape)?.id, options: [] };
  const seen = new Set<string>();
  const options = [...p.catalog, ...SAMPLES].filter((o) => o.category === thing.category && !o.isNone && isOn(off, o) && !seen.has(o.name) && !!seen.add(o.name));
  return { pieces: [], now: thing.optionId, options };
}

/** Finishes for whatever was right-clicked, where it was clicked. */
export function Patterns() {
  const at = useStore((s) => s.patterns), project = useStore((s) => s.project), rig = useRig();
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
      // Wallpaper and tile lie over the paint, on as much of the wall as they had, or all of it, and can be pulled smaller from their edges.
      if (next && target.kind === 'wall' && x.category !== 'Wall paint') {
        const room = next.rooms.find((r) => r.id === target.room), c = room?.cover[target.face], f = faceOf(next, target.room, target.face);
        if (room && c?.optionId && f) room.cover[target.face] = { ...c, area: areaCover(project.rooms.find((r) => r.id === target.room), target.face)?.area ?? spanOf(f) };
        useStore.getState().select(target);
      }
      if (next) edit(() => next);
    }
    close();
  };
  // On a wall or a floor, cabinets and cupboards can be added, to set down where you click. A thing can be swapped for another of its kind.
  const adds = !thing && (part === 'wall' || part === 'floor') && (target.kind === 'wall' || target.kind === 'floor');
  const swaps = thing && thing.category !== WALL_AREA && part !== 'top' ? swapsFor(project, thing) : undefined, off = useStore.getState().off;
  const name = part === 'floor' ? 'the floor' : part === 'top' ? 'the counter' : thing ? (thing.name ?? thing.category).toLowerCase() : 'the wall';
  return (
    <div className={adds && groups.length ? 'hud patterns wide' : 'hud patterns'} ref={box} role="dialog" aria-label={`Finish for ${name}`} style={spot ?? { left: at.x, top: at.y, visibility: 'hidden' }} onContextMenu={(e) => e.preventDefault()}>
      {adds && (
        <section aria-label="Add">
          <h3 title="Add"><Icon name="plus" size={18} /></h3>
          <div className="patterns-grid">
            {PIECES.filter((x) => pieceOn(off, x)).map((x) => <button key={x.id} type="button" title={`Add a ${x.name.toLowerCase()}`} aria-label={`Add a ${x.name.toLowerCase()}`} onClick={() => { close(); rig?.hands.addCabinet(x.id); }}><PieceThumb piece={x} /></button>)}
          </div>
        </section>
      )}
      {swaps && swaps.pieces.length + swaps.options.length > 1 && (
        <section aria-label="Swap for">
          <h3 title="Swap for"><Icon name="swap" size={18} /></h3>
          <div className="patterns-grid">
            {swaps.pieces.map((x) => <button key={x.id} type="button" aria-pressed={swaps.now === x.id} title={x.name} aria-label={`Swap for a ${x.name.toLowerCase()}`} onClick={() => { close(); if (swaps.now !== x.id) rig?.hands.replace(thing!.id, { piece: x.id }); }}><PieceThumb piece={x} /></button>)}
            {swaps.options.map((o) => <button key={o.id} type="button" aria-pressed={swaps.now === o.id} title={o.name} aria-label={`Swap for ${o.name}`} onClick={() => { close(); if (swaps.now !== o.id) rig?.hands.replace(thing!.id, { optionId: o.id }); }}><OptionThumb option={o} drawnOnly /></button>)}
          </div>
        </section>
      )}
      {groups.length ? <div className="patterns-col">{groups.map((g) => (
        <section key={g.label} aria-label={g.label}>
          <h3 title={g.label}><Icon name={g.icon} size={18} /></h3>
          <div className="patterns-grid">
            {g.picks.map((x) => (
              <button key={x.option.id} type="button" aria-pressed={now(x)} title={x.option.name} aria-label={x.option.name} onClick={() => pick(x)}><OptionThumb option={x.option} drawnOnly /></button>
            ))}
          </div>
        </section>
      ))}</div> : !swaps && !adds && <p>Nothing suits this yet.</p>}
    </div>
  );
}
