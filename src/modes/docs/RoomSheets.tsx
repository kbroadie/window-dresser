import type { ReactNode } from 'react';
import { defaultHouse, hasTrim, isGuess, NORTH, TRIM } from '../../data/house';
import { coverOf } from '../../model/apply';
import { categoryDef } from '../../model/categories';
import { nameOf } from '../../model/place';
import { eighths, facing, feet, fromLeft, isBuiltIn, lengthsOf, nearestWalls, piecesAlong, pieceSize, planStrings, roomBox, roomRuns, runOpenings, runProfile, runThings, runTops, tiersOf, wallPieces, type DimString, type Piece, type Run, type RunOpening, type RunThing } from '../../model/roomDrawing';
import { cellsArea, floorCells, isFlat, middleOf, OUTSIDE, shapeBox, wallBox, wallLine } from '../../model/structure';
import { corners, frontOf, mountOf, roomOf, shapeOf, thingSize } from '../../model/things';
import type { Lookup, Opening, OpeningKind, Project, Room, Thing } from '../../model/types';
import { AREA, codeOf, ELECTRIC, FAINT, INK, Notes, OpeningPlan, sqFt, Table, Tag, TAG, THIN, type Col, type Ctx, type Sheet } from './pieces';

/**
 * Two kinds of sheet for every room, with what a contractor, an interior designer or a kitchen designer measures on a first visit:
 * its plan, and each of its walls seen straight on. Sizes are in inches to the nearest eighth, from finished wall to finished wall.
 */

const KIND: Record<OpeningKind, string> = { door: 'Door', slider: 'Sliding glass', closet: 'Closet door', window: 'Window', cased: 'Doorway', garage: 'Garage door' };
/** Scales to draw at, biggest first, in units of paper to an inch of house. Four is 1/2 in. = 1 ft. */
const PLAN_SCALES = [8, 6, 4, 3, 2, 1.5, 1], WALL_SCALES = [4, 3, 2, 1.5, 1];
const WIDE = AREA.x1 - AREA.x0, HIGH = AREA.y1 - AREA.y0, ROW = 16, WHITE = 'hsl(0, 0%, 100%)';
/** White behind writing, so lines under it don't cross it. */
const HALO = { stroke: WHITE, strokeWidth: 2.5, paintOrder: 'stroke' } as const;
/** Roughly how wide writing is at size 9. */
const wide = (s: string) => s.length * 5;
type Spot = [number, number];
/** The sizes of pieces of wall, apart from the rest of the writing. */
const SIZE = 'hsl(350, 65%, 34%)';

/* ---------- Strings of dimensions ---------- */

interface Label { a: number; b: number; text: string; level: number }
/** Lifts each length that is too wide for its place clear of the ones beside it. */
function lift(segs: { a: number; b: number; text: string }[]): Label[] {
  const ends: number[] = [];
  return [...segs].sort((p, q) => p.a - q.a).map((q) => {
    const w = wide(q.text), x0 = (q.a + q.b - w) / 2;
    let level = w + 4 <= q.b - q.a ? 0 : 1;
    while (level < 4 && (ends[level] ?? -Infinity) > x0 - 4) level++;
    ends[level] = x0 + w;
    return { ...q, level };
  });
}
const depthOf = (labels: Label[]) => 17 + 10 * Math.max(0, ...labels.map((l) => l.level));

/** Lengths end to end along a line, each with a slash at both ends. `from` is where the thin lines out to each end start. */
function Chain({ labels, at, flat, from }: { labels: Label[]; at: number; flat: boolean; from: (i: number) => number }) {
  const P = (u: number, v: number) => (flat ? { x: u, y: v } : { x: v, y: u });
  return (
    <g>
      {labels.map((l, i) => {
        const c = (l.a + l.b) / 2, m = P(c, at - 4 - 10 * l.level), up = P(c, at - 2 - 10 * l.level), foot = P(c, at), ends = [l.a, l.b].map((u) => ({ e: P(u, from(i)), f: P(u, at) }));
        return (
          <g key={i}>
            {ends.map(({ e, f }, j) => <line key={j} x1={e.x} y1={e.y} x2={f.x} y2={f.y} stroke={THIN} strokeWidth={0.3} strokeDasharray="3 2" />)}
            <line x1={ends[0].f.x} y1={ends[0].f.y} x2={ends[1].f.x} y2={ends[1].f.y} stroke={INK} strokeWidth={0.6} />
            {ends.map(({ f }, j) => <line key={j} x1={f.x - 3} y1={f.y + 3} x2={f.x + 3} y2={f.y - 3} stroke={INK} strokeWidth={1.1} />)}
            {l.level > 0 && <line x1={foot.x} y1={foot.y} x2={up.x} y2={up.y} stroke={THIN} strokeWidth={0.3} />}
            <text x={m.x} y={m.y} fontSize={9} textAnchor="middle" fill={INK} transform={flat ? undefined : `rotate(-90 ${m.x} ${m.y})`} {...HALO}>{l.text}</text>
          </g>
        );
      })}
    </g>
  );
}

const both = (n: number) => `${eighths(n)} (${feet(n)})`;
/** The width of something with a mark on it starts with the mark. */
const named = (tag: string | undefined, text: string) => (tag ? `${tag}: ${text}` : text);
const partly = (tag: string | undefined, cut: boolean) => (tag && cut ? `${tag} part` : tag);
/** Lengths along a string, rounded so the ones that run on from each other add up. */
function textsOf(d: DimString, tag: (id: string) => string | undefined): string[] {
  if (d.kind !== 'parts') return d.segs.map((s) => both(s.b - s.a));
  const out: string[] = [];
  for (let i = 0; i < d.segs.length;) {
    let j = i + 1;
    while (j < d.segs.length && d.segs[j].a === d.segs[j - 1].b && d.segs[j].at === d.segs[i].at) j++;
    out.push(...lengthsOf([d.segs[i].a, ...d.segs.slice(i, j).map((s) => s.b)]).map((l, n) => named(tag(d.segs[i + n].id ?? ''), eighths(l))));
    i = j;
  }
  return out;
}

/** Puts marks where they don't cover each other: the first spot that is free, or the first one when none is. */
function spacer() {
  const taken: [number, number, number, number][] = [];
  const isFree = (w: number, h: number, [x, y]: Spot) => taken.every(([a, b, c, d]) => Math.abs(a - x) * 2 >= c + w || Math.abs(b - y) * 2 >= d + h);
  const take = (w: number, h: number, spots: Spot[]): Spot => {
    const at = spots.find((q) => isFree(w, h, q)) ?? spots[0];
    taken.push([at[0], at[1], w, h]);
    return at;
  };
  return Object.assign(take, { isFree });
}
/** Which way along the page the room is from a wall: right or down is 1. */
const sideOf = (r: Run) => (r.side === '+' ? 1 : -1);
const around = ([x, y]: Spot, d = 18): Spot[] => [[x, y], [x + d, y], [x - d, y], [x, y + d], [x, y - d], [x + d, y + d], [x - d, y - d], [x + d, y - d], [x - d, y + d]];

const WallLetter = ({ x, y, text, r = 9, on = true }: { x: number; y: number; text: string; r?: number; on?: boolean }) =>
  <g><circle cx={x} cy={y} r={r} fill={on ? INK : WHITE} stroke={INK} strokeWidth={0.7} /><text x={x} y={y + r * 0.42} fontSize={r * 1.25} fontWeight={700} textAnchor="middle" fill={on ? WHITE : INK}>{text}</text></g>;

/* ---------- The plan of a room ---------- */

/** How far past the faces of the walls the plan is drawn, to show how thick they are. */
const PAST = 9;
/** How wide each table beside the plan is, and the space between them. */
const T = 344, GAP = 24;
const WALLS: Col[] = [{ name: 'Wall', w: 36 }, { name: 'Length', w: 134 }, { name: 'In feet', w: 174 }];
const DOORS: Col[] = [{ name: 'Mark', w: 34 }, { name: 'Kind', w: 76 }, { name: 'Opening, W × H', w: 94 }, { name: 'Over the trim', w: 94 }, { name: 'Sill', w: 46 }];
const OVER: Col[] = [{ name: 'Mark', w: 34 }, { name: 'Item', w: 122 }, { name: 'To a wall', w: 94 }, { name: 'And to', w: 94 }];

function planSheet(p: Project, lookup: Lookup, tags: Map<string, string>, room: Room, runs: Run[], id: string): Sheet {
  const b = roomBox(p, room), w = b.x1 - b.x0, h = b.y1 - b.y0, strings = planStrings(p, room, runs);
  const opens = [...new Map(runs.flatMap((r) => runOpenings(p, r)).map((q) => [q.o.id, q])).values()];
  // Only part of a window that runs on into the next room is in this one.
  const part = new Set(opens.filter((q) => q.cut).map((q) => q.o.id)), tag = (o: string) => partly(tags.get(o), part.has(o));
  // Doors that swing out of the room need paper past its walls.
  const swings = opens.filter(({ o }) => o.kind === 'door').map(({ o }) => { const z = p.walls.find((q) => q.id === o.wall)!, out = (o.swing === '+' ? 1 : -1) * (z.t / 2 + (o.opens === 'pair' ? o.w / 2 : o.w)), to = wallLine(z) + out; return isFlat(z) ? { top: b.y0 - to, bottom: to - b.y1, left: 0, right: 0 } : { top: 0, bottom: 0, left: b.x0 - to, right: to - b.x1 }; });
  const only = WALLS_ONLY.has(room.id), old = markedIn(p, lookup, room, runs);
  const mine = only ? [] : p.things.filter((t) => isBuiltIn(t) && roomOf(p, t, lookup) === room.id), over = mine.filter((t) => mountOf(t) === 'ceiling');
  /** Everything about the drawing at one scale: where each string goes, and how much room they take. */
  const at = (k: number) => {
    const used = { top: PAST * k + 8, bottom: PAST * k + 8, left: PAST * k + 8, right: PAST * k + 8 };
    const placed = strings.map((d) => {
      const flat = d.edge === 'top' || d.edge === 'bottom', o = flat ? b.x0 : b.y0, texts = textsOf(d, tag);
      const segs = d.segs.map((s, i) => ({ a: (s.a - o) * k, b: (s.b - o) * k, text: texts[i], at: s.at })).sort((m, n) => m.a - n.a), labels = lift(segs), deep = depthOf(labels);
      // Writing sits above its line, so on the top and left it reaches away from the room, and on the others toward it.
      const off = d.edge === 'top' || d.edge === 'left' ? used[d.edge] : used[d.edge] + deep - 6;
      used[d.edge] += deep + 4;
      return { edge: d.edge, flat, labels, off, from: segs.map((s) => (s.at - (flat ? b.y0 : b.x0)) * k) };
    });
    for (const e of ['top', 'bottom', 'left', 'right'] as const) used[e] = Math.max(used[e], ...swings.map((q) => q[e] * k + 4));
    return { k, used, placed, w: w * k + used.left + used.right, h: h * k + used.top + used.bottom };
  };
  const highs = [runs.length, opens.length, over.length].filter(Boolean).map((n) => ROW * (n + 1) + 34), beside = highs.reduce((s, n) => s + n, 0), below = Math.max(0, ...highs);
  const { v, side } = PLAN_SCALES.map(at).map((v) => ({ v, side: v.w + GAP + T <= WIDE && Math.max(v.h, beside) <= HIGH, under: v.w <= WIDE && v.h + GAP + below <= HIGH })).find((q) => q.side || q.under) ?? { v: at(1), side: true };
  return {
    id, title: `${room.name}: plan`, room: room.id, scale: v.k / 8,
    aside: () => <PlanAside p={p} room={room} guess={mine.some(isGuess)} gone={markedNote(markedIn(p, lookup, room, runs))} />,
    body: (c) => {
      const { k, used, placed } = v, s = 1 / k, left = side ? AREA.x0 + Math.max(0, (WIDE - T - GAP - v.w) / 2) : AREA.x0 + (WIDE - v.w) / 2, top = side ? AREA.y0 + (HIGH - v.h) / 2 : AREA.y0;
      const X = (x: number) => (x - b.x0) * k, Y = (y: number) => (y - b.y0) * k, take = spacer();
      const r = { x0: b.x0 - PAST, x1: b.x1 + PAST, y0: b.y0 - PAST, y1: b.y1 + PAST };
      const walls = p.walls.map((q) => ({ q, z: wallBox(q, p.walls) })).filter(({ z }) => z.x1 > r.x0 && z.x0 < r.x1 && z.y1 > r.y0 && z.y0 < r.y1).map(({ q, z }) => ({ q, x0: Math.max(z.x0, r.x0), x1: Math.min(z.x1, r.x1), y0: Math.max(z.y0, r.y0), y1: Math.min(z.y1, r.y1) }));
      // A window that runs on into the next room stops where the drawing does.
      const shown = (q: RunOpening): Opening => (q.cut ? { ...q.o, at: q.c0, w: q.c1 - q.c0 } : q.o);
      const electric = mine.filter((t) => ELECTRIC.has(shapeOf(t))), hung = mine.filter((t) => mountOf(t) !== 'ceiling' && !ELECTRIC.has(shapeOf(t)));
      const mid = (t: Thing): Spot => { const q = corners(t, lookup); return [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2]; }, onPage = (t: Thing): Spot => { const [x, y] = mid(t); return [X(x), Y(y)]; };
      const mark = (t: Thing) => `${c.tags.get(t.id) ?? ''}${isGuess(t) ? '*' : ''}`;

      // Every mark finds its place in turn, clear of the switches and outlets.
      for (const t of electric) { const f = frontOf(t.rot), [x, y] = onPage(t); take(10, 14, [[x + f.x * 7, y + f.y * 7]]); }
      const letters = runs.map((q) => {
        // Smaller on short walls, so all four fit in a closet.
        const small = (q.c1 - q.c0) * k < 58, n = sideOf(q) * (small ? 9 : 15), size = small ? 15.5 : 20;
        return { q, r: small ? 7 : 9, at: take(size, size, [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.12, 0.88].map((f): Spot => { const m = q.c0 + (q.c1 - q.c0) * f; return q.flat ? [X(m), Y(q.at) + n] : [X(q.at) + n, Y(m)]; })) };
      });
      // Windows over one another are told apart by their dimensions instead.
      const doors = opens.filter((q) => !opens.some((r) => r !== q && r.o.wall === q.o.wall && r.c0 < q.c1 && r.c1 > q.c0)).map((q) => { const wall = p.walls.find((z) => z.id === q.o.wall)!, flat = isFlat(wall), z = wallBox(wall, p.walls), out = flat ? Y((z.y0 + z.y1) / 2) : X((z.x0 + z.x1) / 2); return { q, at: take(24, 14, [0, -14, 14, -22, 22, -34, 34].flatMap((n) => [0.5, 0.25, 0.75].map((f): Spot => { const m = q.c0 + (q.c1 - q.c0) * f; return flat ? [X(m), out + n] : [out + n, Y(m)]; }))) }; });
      const plates = electric.map((t) => { const f = frontOf(t.rot), [x, y] = onPage(t), spot: Spot = [x + f.x * 7, y + f.y * 7]; return { t, spot, tag: take(26, 14, [22, 34, 46].map((d): Spot => [x + f.x * d, y + f.y * d])) }; });
      const lights = over.map((t) => { const [x, y] = onPage(t); return { t, at: [x, y] as Spot, tag: take(22, 16, around([x + 16, y - 14], 22)) }; });
      const stands = hung.filter((t) => mountOf(t) === 'floor' && c.tags.has(t.id)).map((t) => ({ t, at: take(20, 16, around(onPage(t))) }));

      const tables = [
        runs.length > 0 && <Table x={0} y={0} title="Walls" cols={WALLS} rows={runs.map((q) => { const len = q.c1 - q.c0; return [q.letter, eighths(len), feet(len)]; })} />,
        opens.length > 0 && <Table x={0} y={0} title="Doors and windows" cols={DOORS} rows={opens.map((q) => { const { o } = q, tall = tallOf(q); return [c.tags.get(o.id) ?? '', KIND[o.kind], `${eighths(o.w)} × ${eighths(tall)}`, hasTrim(o) ? `${eighths(o.w + TRIM * 2)} × ${eighths(tall + TRIM)}` : 'No trim', o.sill ? eighths(o.sill) : 'Floor']; })} />,
        over.length > 0 && <Table x={0} y={0} title="On the ceiling, to the middle" cols={OVER} rows={over.map((t) => { const n = nearestWalls(runs, ...mid(t)).map((z) => `${eighths(z.d)} to ${z.line ? 'line ' : ''}${z.run.letter}`); return [mark(t), nameOf(t, lookup), n[0] ?? '', n[1] ?? '']; })} />,
      ].filter(Boolean);
      return (
        <>
          <g transform={`translate(${left + used.left} ${top + used.top})`} fontFamily="Helvetica, Arial, sans-serif">
            <g transform={`scale(${k}) translate(${-b.x0} ${-b.y0})`}>
              {floorCells(p, room).map((z, i) => <rect key={i} x={z.x0} y={z.y0} width={z.x1 - z.x0} height={z.y1 - z.y0} fill="hsl(40, 20%, 97%)" />)}
              {hung.map((t) => { const up = mountOf(t) === 'wall'; return <polygon key={t.id} points={corners(t, lookup).map((q) => q.join(',')).join(' ')} fill={up ? 'none' : 'hsla(200, 30%, 90%, 0.6)'} stroke={up ? THIN : INK} strokeWidth={0.6 * s} strokeDasharray={up ? `${4 * s} ${3 * s}` : undefined} />; })}
              {walls.map(({ q, ...z }) => { const half = !!q.h && q.h < 60; return <rect key={q.id} x={z.x0} y={z.y0} width={z.x1 - z.x0} height={z.y1 - z.y0} fill={half ? FAINT : INK} stroke={half ? INK : 'none'} strokeWidth={0.6 * s} />; })}
              {opens.map((q) => <OpeningPlan key={q.o.id} o={shown(q)} p={p} s={s} />)}
              {old.map(({ t }) => <polygon key={t.id} points={corners(t, lookup).map((q) => q.join(',')).join(' ')} fill="none" stroke={INK} strokeWidth={0.8 * s} strokeDasharray={`${5 * s} ${3 * s}`} />)}
            </g>
            {placed.map((d, i) => <Chain key={i} labels={d.labels} flat={d.flat} from={(j) => d.from[j]} at={d.edge === 'top' || d.edge === 'left' ? -d.off : (d.flat ? h * k : w * k) + d.off} />)}
            {lights.map(({ t, at: [x, y], tag }) => {
              const z = thingSize(t, lookup(t.optionId)), square = ['skylight', 'vent', 'fan'].includes(shapeOf(t));
              return (
                <g key={t.id}>
                  <g fill="none" stroke={INK} strokeWidth={0.7}>{square ? <polygon points={corners(t, lookup).map(([q, n]) => `${X(q)},${Y(n)}`).join(' ')} strokeDasharray="4 3" /> : <circle cx={x} cy={y} r={Math.max(5, (Math.min(z.w, z.d) * k) / 2)} strokeDasharray="4 3" />}<path d={`M ${x - 5} ${y} H ${x + 5} M ${x} ${y - 5} V ${y + 5}`} /></g>
                  <line x1={x} y1={y} x2={tag[0]} y2={tag[1]} stroke={TAG} strokeWidth={0.4} /><Tag x={tag[0]} y={tag[1]} text={mark(t)} />
                </g>
              );
            })}
            {stands.map(({ t, at: [x, y] }) => <Tag key={t.id} x={x} y={y} text={mark(t)} />)}
            {plates.map(({ t, spot: [x, y], tag }) => (
              <g key={t.id}>
                <line x1={x} y1={y} x2={tag[0]} y2={tag[1]} stroke={TAG} strokeWidth={0.4} />
                {shapeOf(t) === 'switch' ? <text x={x} y={y + 4} fontSize={11} fontWeight={700} textAnchor="middle" fill={INK} {...HALO}>S</text> : <g stroke={INK} strokeWidth={0.8}><circle cx={x} cy={y} r={4} fill={WHITE} /><path d={`M ${x - 1.5} ${y - 6} V ${y + 6} M ${x + 1.5} ${y - 6} V ${y + 6}`} /></g>}
                <Tag x={tag[0]} y={tag[1]} text={mark(t)} />
              </g>
            ))}
            {doors.map(({ q, at: [x, y] }) => <Tag key={q.o.id} x={x} y={y} text={c.tags.get(q.o.id) ?? ''} round={false} />)}
            {old.map(({ name, letter, t }) => { const [x, y] = onPage(t), face = frontOf(t.rot); return <text key={t.id} x={x + face.x * 4} y={y + face.y * 4 + 3} fontSize={8} fontWeight={700} textAnchor="middle" fill={INK} {...HALO}>{`${name.toUpperCase()}, WALL ${letter}`}</text>; })}
            {letters.map(({ q, r, at: [x, y] }) => <WallLetter key={q.letter} x={x} y={y} r={r} text={q.letter} />)}
          </g>
          {tables.map((t, i) => { const [x, y] = side ? [AREA.x1 - T, AREA.y0 + 16 + highs.slice(0, i).reduce((m, n) => m + n, 0)] : [AREA.x0 + i * (T + GAP), AREA.y0 + v.h + GAP + 16]; return <g key={i} transform={`translate(${x} ${y})`}>{t}</g>; })}
        </>
      );
    },
  };
}
/** How tall an opening is, at its lower end when its top follows the roof. */
const tallOf = ({ o, top0, top1 }: RunOpening) => Math.min(top0, top1) - o.sill;

/* ---------- The kitchen's appliances ---------- */

/** What the kitchen's walls are marked with, by id, and its name on the notes. */
const APPLIANCES: [string, string][] = [['fridge', 'Refrigerator'], ['range', 'Range'], ['sink', 'Sink'], ['dishwasher', 'Dishwasher']];

/** The ones that aren't going for good, and what to say of them where they are out of the stripped house. */
const KEPT: Record<string, string> = { dishwasher: 'is being kept', fridge: 'may be kept' };

/** Rooms drawn as their walls alone, with only the places of the appliances marked on them, whether they are there or taken out. */
const WALLS_ONLY = new Set(['kitchen']);

/** The appliances of a room where they stand, or where they stood if they are taken out. Their elevation is set, since what they stand on may be gone too. */
function appliancesOf(p: Project, lookup: Lookup, room: Room): { name: string; out: boolean; t: Thing }[] {
  const house = defaultHouse();
  return APPLIANCES.flatMap(([id, name]) => {
    const now = p.things.find((q) => q.id === id), t = now ?? house.things.find((q) => q.id === id);
    if (!t || roomOf(now ? p : house, t, lookup) !== room.id || !WALLS_ONLY.has(room.id)) return [];
    const { on, ...rest } = t;
    return [{ name, out: !now, t: { ...rest, elev: shapeOf(t) === 'sink' ? 36 : t.elev } }];
  });
}

/** The walls each of those is against, by letter, for whoever plans what goes there next. */
function markedIn(p: Project, lookup: Lookup, room: Room, runs: Run[]): Marked[] {
  return appliancesOf(p, lookup, room).flatMap(({ name, out, t }) => {
    const near = runs.filter((q) => { const c = q.flat ? t.x : t.y; return c >= q.c0 - 1 && c <= q.c1 + 1; }).map((q) => ({ q, d: Math.abs((q.flat ? t.y : t.x) - q.at) })).sort((a, b) => a.d - b.d)[0];
    return near ? [{ name, out, letter: near.q.letter, t }] : [];
  });
}
interface Marked { name: string; out: boolean; letter: string; t: Thing }
/** "refrigerator on wall I; range on wall E; sink and dishwasher on wall F" */
const wallsOf = (list: Marked[]) => {
  const by = new Map<string, string[]>();
  for (const g of list) by.set(g.letter, [...(by.get(g.letter) ?? []), g.name.toLowerCase()]);
  return [...by].map(([letter, names]) => `${names.join(' and ')} on wall ${letter}`).join('; ');
};
const markedNote = (all: Marked[]) => {
  const out = all.filter((g) => g.out), here = wallsOf(all.filter((g) => !g.out));
  return [here && `${here[0].toUpperCase()}${here.slice(1)}.`, out.length && `Cleared out: ${out.map((g) => g.name.toLowerCase()).join(', ')}. They stood: ${wallsOf(out)}.`, ...out.filter((g) => KEPT[g.t.id]).map((g) => `The ${g.name.toLowerCase()} ${KEPT[g.t.id]}.`), out.length && 'Check the supply, drain, gas and outlets there.'].filter(Boolean).join(' ');
};
/** Under a wall's name: what is on it, and what was. */
const onWall = (all: Marked[]) => {
  const names = (out: boolean) => all.filter((g) => g.out === out).map((g) => g.name.toLowerCase()), here = names(false), old = names(true);
  return [here.length && `The ${here.join(' and ')} ${here.length > 1 ? 'are' : 'is'} on this wall.`, old.length && `The ${old.join(' and ')} stood on this wall.`, ...all.filter((g) => g.out && KEPT[g.t.id]).map((g) => `The ${g.name.toLowerCase()} ${KEPT[g.t.id]}.`)].filter(Boolean).join(' ');
};

/* ---------- The title block ---------- */

/** Where the sizes come from, for anyone about to order or cut. */
const SOURCE = 'Rooms were measured from wall to wall with a laser. Doors, windows and fixtures can be off by an inch or so.', STAR = '* A guess. Find it on site before you cut or order.';

function PlanAside({ p, room, guess, gone }: { p: Project; room: Room; guess: boolean; gone: string }) {
  const b = roomBox(p, room);
  return (
    <g fill={INK} fontFamily="Helvetica, Arial, sans-serif">
      <text fontSize={9} fill={THIN}>ROOM</text><text y={16} fontSize={12}>{`${eighths(b.x1 - b.x0)} × ${eighths(b.y1 - b.y0)}`}</text><text y={31} fontSize={12}>{sqFt(cellsArea(floorCells(p, room)))}</text>
      <g transform={`translate(190 14) rotate(${NORTH})`}><circle r={14} fill="none" stroke={INK} strokeWidth={0.8} /><path d="M 0 -12 L 6 8 L 0 3 L -6 8 Z" /><text y={-17} fontSize={10} fontWeight={700} textAnchor="middle" transform={`rotate(${-NORTH} 0 -21)`}>N</text></g>
      <Notes x={0} y={66} title="Notes" width={42} notes={['Sizes are in inches to the nearest 1/8, between finished walls.', 'Door and window openings are measured inside the trim.', 'Letters match the wall drawings after this sheet.', 'Dashed outlines hang on the wall or ceiling.', SOURCE, ...(guess ? [STAR] : []), ...(gone ? [gone] : [])]} />
    </g>
  );
}

/** The room with its letters, beside the walls they stand for. */
function WallsAside({ room, runs, on, guess, gone }: { room: Room; runs: Run[]; on: Set<string>; guess: boolean; gone: string }) {
  const b = shapeBox(room.shape), k = Math.min(190 / (b.x1 - b.x0), 165 / (b.y1 - b.y0));
  const P = (r: Run, c: number, n = 0): Spot => (r.flat ? [(c - b.x0) * k, (r.at - b.y0) * k + n] : [(r.at - b.x0) * k + n, (c - b.y0) * k]);
  // Each letter is beside its wall, or at the end of a line from it where walls are close together. No line runs through another letter.
  const letters: { r: Run; foot: Spot; at: Spot; far: boolean }[] = [];
  const clear = ([x, y]: Spot, [u, v]: Spot, [m, n]: Spot) => { const l = (u - x) ** 2 + (v - y) ** 2, f = l ? Math.max(0, Math.min(1, ((m - x) * (u - x) + (n - y) * (v - y)) / l)) : 0; return Math.hypot(x + (u - x) * f - m, y + (v - y) * f - n) > 8; };
  for (const r of runs) {
    const n = sideOf(r) * 11, len = r.c1 - r.c0, spots = [[n, 0], ...[2.2, 3.6, 5].flatMap((d) => [0, 14, -14, 28, -28].flatMap((s) => [[-n * d, s], [n * d, s]]))].flatMap(([d, s]) => [0.5, 0.3, 0.7, 0.15, 0.85].map((f) => ({ r, foot: P(r, r.c0 + len * f), at: P(r, r.c0 + len * f + s / k, d), far: d !== n })));
    // A letter beside its wall has to be on the room's side of it, and not past the next wall.
    const past = (f: number) => runs.some((q) => q !== r && q.flat === r.flat && f >= q.c0 && f <= q.c1 && (q.at - r.at) * sideOf(r) > 0 && (q.at - r.at) * sideOf(r) * k < 18);
    const ok = spots.find(({ at, foot, far }, i) => (i > 4 || !past(r.c0 + len * [0.5, 0.3, 0.7, 0.15, 0.85][i])) && at[0] > -6 && at[0] < 218 && at[1] > -4 && at[1] < (b.y1 - b.y0) * k + 22 && letters.every((l) => Math.hypot(l.at[0] - at[0], l.at[1] - at[1]) >= 16 && (!far || clear(foot, at, l.at)) && (!l.far || clear(l.foot, l.at, at))));
    letters.push(ok ?? spots[0]);
  }
  return (
    <g fontFamily="Helvetica, Arial, sans-serif">
      <text fontSize={9} fill={THIN}>KEY PLAN</text>
      <g transform="translate(0 14)">
        <polygon points={room.shape.map(([x, y]) => `${(x - b.x0) * k},${(y - b.y0) * k}`).join(' ')} fill="hsl(40, 20%, 97%)" stroke={THIN} strokeWidth={0.6} />
        {runs.map((r) => { const [[x0, y0], [x1, y1]] = [P(r, r.c0), P(r, r.c1)]; return <line key={r.letter} x1={x0} y1={y0} x2={x1} y2={y1} stroke={INK} strokeWidth={on.has(r.letter) ? 3 : 1} />; })}
        {letters.map(({ r, foot, at: [x, y], far }) => <g key={r.letter}>{far && <g stroke={TAG} fill={TAG} strokeWidth={0.7}><line x1={foot[0]} y1={foot[1]} x2={x} y2={y} /><circle cx={foot[0]} cy={foot[1]} r={1.6} stroke="none" /></g>}<WallLetter x={x} y={y} text={r.letter} r={7} on={on.has(r.letter)} /></g>)}
      </g>
      <Notes x={0} y={14 + (b.y1 - b.y0) * k + 34} title="Notes" width={42} notes={['Each wall is drawn as you face it from inside the room.', '"From left" and "From right" are to the middle of the item, from the corner of the wall on that side.', 'Bottom and top are heights off the floor.', 'Sizes are in inches to the nearest 1/8, between finished walls and inside any trim.', 'Each piece of plain wall has its width and then its height on it.', SOURCE, ...(guess ? [STAR] : []), ...(gone ? [gone] : [])]} />
    </g>
  );
}

/* ---------- The walls of a room ---------- */

/** Room for the heights at each end. */
const MARGIN = 36;
const ITEMS: Col[] = [{ name: 'Mark', w: 32 }, { name: 'Item', w: 84 }, { name: 'W × H', w: 86 }, { name: 'From left', w: 50 }, { name: 'From right', w: 52 }, { name: 'Bottom', w: 49 }, { name: 'Top', w: 49 }];
const LEAST = ITEMS.reduce((s, c) => s + c.w, 0);
/** The narrowest a plain wall with nothing on it gets, for its name, and the widest a table grows. */
const PLAIN = 200, MOST = LEAST + 130;

interface WallView { taken: boolean; ghosts: RunThing[]; run: Run; opens: RunOpening[]; things: RunThing[]; fixed: RunThing[]; len: number; high: number }
const viewOf = (p: Project, lookup: Lookup, room: Room, run: Run, old: Thing[]): WallView => {
  const things = WALLS_ONLY.has(room.id) ? [] : runThings(p, run, room, lookup), ids = new Set(old.map((t) => t.id));
  // The appliances, taken out or not.
  const ghosts = old.length ? runThings({ ...p, things: [...p.things.filter((t) => !ids.has(t.id)), ...old] }, run, room, lookup).filter((q) => ids.has(q.t.id)) : [];
  return { taken: ghosts.length > 0, ghosts, run, opens: runOpenings(p, run), things, fixed: things.filter((q) => isBuiltIn(q.t)), len: run.c1 - run.c0, high: Math.max(...runTops(p, run).map((t) => t.z)) };
};
/** Cabinets and machines side by side, on the floor or up on the wall, which get a string of widths. */
const standing = (v: WallView) => v.fixed.filter((q) => mountOf(q.t) === 'floor' && q.z1 - q.z0 > 10), upper = (v: WallView) => v.fixed.filter((q) => ['cabinetUpper', 'hood', 'microwave'].includes(shapeOf(q.t)));

/** Strings of dimensions over and under a wall, at one scale. */
function stringsOf(v: WallView, k: number, tags: Map<string, string>) {
  const strings = <P extends { c0: number; c1: number }>(parts: P[], tag: (p: P) => string | undefined) => tiersOf(parts).map((tier) => {
    const segs = piecesAlong(v.run, tier).map(({ a, b, part }) => ({ a: Math.min(fromLeft(v.run, a), fromLeft(v.run, b)), b: Math.max(fromLeft(v.run, a), fromLeft(v.run, b)), part })).sort((p, q) => p.a - q.a), lens = lengthsOf([0, ...segs.map((s) => s.b)]);
    return lift(segs.map((s, i) => ({ a: s.a * k, b: s.b * k, text: named(s.part && tag(s.part), eighths(lens[i])) })));
  });
  const low = [...v.opens].sort((p, q) => p.bottom - q.bottom);
  const whole = lift([{ a: 0, b: v.len * k, text: both(v.len) }]);
  return { over: strings(upper(v), (q) => tags.get(q.t.id)), under: [...strings(low, (q) => partly(tags.get(q.o.id), q.cut)), ...strings(standing(v), (q) => tags.get(q.t.id)), whole] };
}
const itemOf = (t: Thing) => t.name ?? categoryDef(t.category).name;
/** The narrowest a wall's table gets with every name in it whole. */
const leastOf = (v: WallView) => LEAST + Math.max(0, ...v.fixed.map(({ t }) => Math.ceil(itemOf(t).length * 4.9) + 9 - ITEMS[1].w));
/** What a wall takes up on the sheet, with its dimensions and table. */
function cellOf(v: WallView, k: number, tags: Map<string, string>) {
  const { over, under } = stringsOf(v, k, tags), top = 16 + over.reduce((s, q) => s + depthOf(q) + 4, 0), dims = under.reduce((s, q) => s + depthOf(q) + 4, 0), rows = v.opens.length + v.fixed.length;
  return { w: Math.max(rows ? leastOf(v) : PLAIN, v.len * k + MARGIN * 2), top, dims, h: top + v.high * k + 8 + dims + 34 + (v.taken ? 12 : 0) + (rows ? ROW * (rows + 1) + 10 : 0) };
}

/** A height up the wall, written beside its line when there is no room along it. */
function Height({ u, y0, y1, text }: { u: number; y0: number; y1: number; text: string }) {
  const m = (y0 + y1) / 2, fits = y1 - y0 > wide(text) + 4;
  return (
    <g>
      <line x1={u} y1={y0} x2={u} y2={y1} stroke={INK} strokeWidth={0.5} />
      {[y0, y1].map((y) => <line key={y} x1={u - 2.5} y1={y + 2.5} x2={u + 2.5} y2={y - 2.5} stroke={INK} strokeWidth={1} />)}
      <text x={fits ? u - 3 : u + 5} y={fits ? m : m + 3} fontSize={9} textAnchor={fits ? 'middle' : 'start'} transform={fits ? `rotate(-90 ${u - 3} ${m})` : undefined} fill={INK} {...HALO}>{text}</text>
    </g>
  );
}

/** Slivers, where the edges of two windows over each other don't quite line up, aren't worth a size. */
const bigEnough = (q: Piece) => q.c1 - q.c0 >= 1 && Math.max(q.t0 - q.b0, q.t1 - q.b1) >= 1;
type Box4 = [x0: number, y0: number, x1: number, y1: number];
interface Written { lines: string[]; size: number; turned: boolean; at: Spot }
/** Where the size of a piece of wall is written in it: on one line, on two, or turned on its side, as big as fits and clear of what stands against the wall when there is room. */
function fitPiece(q: Piece, [x0, y0, x1, y1]: Box4, things: Box4[], take: ReturnType<typeof spacer>): Written {
  const text = pieceSize(q), [a, b] = text.split(' × '), w = x1 - x0, h = y1 - y0, ways = [8.5, 7.5, 6.5, 5.5].flatMap((size) => [{ lines: [text], turned: false, size }, { lines: [text], turned: true, size }, { lines: [a, `× ${b}`], turned: false, size }]);
  const box = (v: (typeof ways)[number]): Spot => { const long = (Math.max(...v.lines.map(wide)) * v.size) / 9, high = v.lines.length * (v.size + 1); return v.turned ? [high, long] : [long, high]; };
  const way = ways.find((v) => { const [l, t] = box(v); return l <= w - 3 && t <= h - 2; }) ?? ways[ways.length - (w >= h ? 3 : 2)], [l, t] = box(way), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, dx = Math.max(0, (w - l) / 2 - 3), dy = Math.max(0, (h - t) / 2 - 3);
  const spots = [0, 0.5, -0.5, 0.9, -0.9].flatMap((v) => [0, 0.5, -0.5, 0.9, -0.9].map((u): Spot => [mx + dx * u, my - dy * v])), free = spots.filter(([x, y]) => things.every((z) => x + l / 2 <= z[0] || x - l / 2 >= z[2] || y + t / 2 <= z[1] || y - t / 2 >= z[3]));
  return { lines: way.lines, size: way.size, turned: way.turned, at: take(l + 2, t + 1, free.length ? free : spots) };
}
const PieceSize = ({ lines, size, turned, at: [x, y] }: Written) => (
  <g transform={turned ? `rotate(-90 ${x} ${y})` : undefined} fontSize={size} textAnchor="middle" fill={SIZE} {...HALO}>{lines.map((l, i) => <text key={i} x={x} y={y + size * 0.36 + (i - (lines.length - 1) / 2) * (size + 1)}>{l}</text>)}</g>
);

function WallDrawing({ p, lookup, tags, codes, room, v, k, w, taken }: Ctx & { room: Room; v: WallView; k: number; w: number; taken: Marked[] }) {
  const { run, opens, things, fixed } = v, { over, under } = stringsOf(v, k, tags), cell = cellOf(v, k, tags), U = (c: number) => fromLeft(run, c) * k, Z = (z: number) => (v.high - z) * k;
  const len = v.len * k, x0 = Math.max(MARGIN, (w - len) / 2), right = facing(run) > 0, profile = runProfile(p, run), along = runTops(p, run).map((t) => ({ u: U(t.c), z: t.z })), tops = right ? along : along.reverse(), take = spacer();
  const topAt = (c: number) => { const q = profile.find((r) => c >= r.c0 - 0.1 && c <= r.c1 + 0.1); return q ? q.t0 + ((q.t1 - q.t0) * (c - q.c0)) / (q.c1 - q.c0) : v.high; };
  const height = (key: string, u: number, a: number, b: number) => {
    const text = eighths(b - a), m = (Z(a) + Z(b)) / 2, n = wide(text);
    // Keeps marks off the writing.
    if ((b - a) * k > n + 4) take(10, n, [[u - 6, m]]); else take(n, 10, [[u + 5 + n / 2, m]]);
    return <Height key={key} u={u} y0={Z(b)} y1={Z(a)} text={text} />;
  };
  const cover = coverOf(room, { kind: 'wall', room: room.id, face: run.faces[0].id })?.optionId, code = codeOf(codes, 'W', cover, 'painted'), area = run.faces.reduce((s, f) => s + f.area, 0);
  const mark = (t: Thing) => `${tags.get(t.id) ?? ''}${isGuess(t) ? '*' : ''}`;
  const rows = [
    ...opens.map((q) => {
      const { o, cut, c0, c1 } = q, m = fromLeft(run, o.at + o.w / 2), tall = tallOf(q);
      return { at: fromLeft(run, (c0 + c1) / 2), row: [tags.get(o.id) ?? '', `${KIND[o.kind]}${cut ? ', runs on' : ''}`, `${eighths(o.w)} × ${eighths(tall)}`, cut ? '' : eighths(m), cut ? '' : eighths(v.len - m), eighths(o.sill), eighths(o.sill + tall)] };
    }),
    ...fixed.map(({ t, c0, c1, z0, z1 }) => { const m = fromLeft(run, (c0 + c1) / 2); return { at: m, row: [mark(t), itemOf(t), `${eighths(c1 - c0)} × ${eighths(z1 - z0)}`, eighths(m), eighths(v.len - m), eighths(z0), eighths(z1)] }; }),
  ].sort((a, b) => a.at - b.at).map((q) => q.row);
  const ground = Z(0), ends = [{ open: right ? run.open0 : run.open1, u: 0, c: right ? run.c0 : run.c1 }, { open: right ? run.open1 : run.open0, u: len, c: right ? run.c1 : run.c0 }];
  const on = ends.filter((e) => e.open).map((e) => (e.u ? 'right' : 'left'));
  // Only where the top steps or bends. A height that a flat stretch shares with the one before it, or with the right end, is written already.
  const straight = (i: number) => { const [a, t, b] = tops.slice(i - 1, i + 2); return Math.abs(b.u - a.u) > 0.1 && Math.abs(a.z + ((b.z - a.z) * (t.u - a.u)) / (b.u - a.u) - t.z) < 0.15; };
  const steps = tops.filter((t, i) => i > 0 && i < tops.length - 1 && !straight(i) && Math.abs(t.z - tops[i - 1].z) > 0.1 && !(i === tops.length - 2 && Math.abs(t.z - tops[i + 1].z) < 0.1)).map((t) => ({ ...t, y: Z(t.z) + (over.length ? 11 : -5) }));
  for (const t of steps) take(52, 10, [[t.u, t.y - 3]]);
  const inside = opens.map(({ o, c0, c1, bottom, top0, top1 }) => {
    const a = Math.min(U(c0), U(c1)), u = a + Math.min(16, (c1 - c0) * k * 0.4), c = right ? run.c0 + u / k : run.c1 - u / k;
    return height(o.id, u, bottom, top0 + ((top1 - top0) * (c - c0)) / (c1 - c0 || 1));
  });
  // Small pieces choose first, since big ones have room to move over.
  const inWay = [...things, ...v.ghosts].map(({ c0, c1, z0, z1 }): Box4 => [Math.min(U(c0), U(c1)), Z(z1), Math.max(U(c0), U(c1)), Z(z0)]);
  const plain = wallPieces(p, run).filter(bigEnough).sort((a, b) => (a.c1 - a.c0) * (a.t0 - a.b0) - (b.c1 - b.c0) * (b.t0 - b.b0)).map((q) => <PieceSize key={`${q.c0} ${q.b0}`} {...fitPiece(q, [Math.min(U(q.c0), U(q.c1)), Z(Math.min(q.t0, q.t1)), Math.max(U(q.c0), U(q.c1)), Z(Math.max(q.b0, q.b1))], inWay, take)} />);
  let y = ground + 8, up = -12;
  const strings = under.map((q, i): ReactNode => { const at = (y += depthOf(q)); y += 4; return <Chain key={i} labels={q} at={at} flat from={() => ground + 2} />; });
  return (
    <g fontFamily="Helvetica, Arial, sans-serif">
      <g transform={`translate(${x0} ${cell.top})`}>
        {profile.map((q, i) => <polygon key={i} points={([[q.c0, q.b], [q.c1, q.b], [q.c1, q.t1], [q.c0, q.t0]] as Spot[]).map(([c, z]) => `${U(c)},${Z(z)}`).join(' ')} fill={WHITE} />)}
        {profile.map((q, i) => <g key={i} stroke={INK} strokeWidth={1.1}><line x1={U(q.c0)} y1={Z(q.t0)} x2={U(q.c1)} y2={Z(q.t1)} />{q.b > 0.5 && <line x1={U(q.c0)} y1={Z(q.b)} x2={U(q.c1)} y2={Z(q.b)} />}</g>)}
        {/* Where the wall steps up or down between its ends, or the end of another wall meets it. */}
        {profile.slice(1).map((q, i) => {
          const o = profile[i], drop = o.t1 - q.t0, c = drop > 0 ? o.c1 : q.c0, line = Math.abs(drop) > 1.5 ? `M ${U(o.c1)} ${Z(o.t1)} L ${U(c)} ${Z(Math.min(o.t1, q.t0))} L ${U(c)} ${Z(q.t0)} L ${U(q.c0)} ${Z(q.t0)}` : `M ${U(o.c1)} ${Z(o.t1)} L ${U(q.c0)} ${Z(q.t0)}`;
          return Math.abs(drop) > 0.1 || q.c0 - o.c1 > 0.1 ? <path key={i} d={line} fill="none" stroke={INK} strokeWidth={1.1} /> : null;
        })}
        {ends.map(({ open, u, c }) => <g key={u}><line x1={u} y1={Z(topAt(c))} x2={u} y2={ground} stroke={INK} strokeWidth={open ? 0.8 : 1.1} strokeDasharray={open ? '6 4' : undefined} /></g>)}
        {opens.map(({ o, c0, c1, bottom, top0, top1 }) => <polygon key={o.id} points={`${U(c0)},${Z(bottom)} ${U(c1)},${Z(bottom)} ${U(c1)},${Z(top1)} ${U(c0)},${Z(top0)}`} fill={o.kind === 'window' || o.kind === 'slider' ? 'hsl(200, 40%, 94%)' : 'hsl(0, 0%, 96%)'} stroke={INK} strokeWidth={0.8} />)}
        {/* Furniture is only dashed in, as it isn't part of the house. */}
        {things.map(({ t, c0, c1, z0, z1 }) => { const fix = isBuiltIn(t); return <rect key={t.id} x={Math.min(U(c0), U(c1))} y={Z(z1)} width={(c1 - c0) * k} height={(z1 - z0) * k} fill={fix ? 'hsla(200, 30%, 90%, 0.6)' : 'none'} stroke={fix ? INK : THIN} strokeWidth={0.6} strokeDasharray={fix ? undefined : '3 2'} />; })}
        {v.ghosts.map(({ t, c0, c1, z0, z1 }) => { const a = Math.min(U(c0), U(c1)), name = APPLIANCES.find(([id]) => id === t.id)![1]; return <g key={t.id}><rect x={a} y={Z(z1)} width={(c1 - c0) * k} height={(z1 - z0) * k} fill="none" stroke={INK} strokeWidth={0.8} strokeDasharray="5 3" /><text x={a + ((c1 - c0) * k) / 2} y={Z((z0 + z1) / 2)} fontSize={9} fontWeight={700} textAnchor="middle" fill={INK} {...HALO}>{name.toUpperCase()}</text></g>; })}
        {inside}{plain}
        <line x1={-8} y1={ground} x2={len + 8} y2={ground} stroke={INK} strokeWidth={1.6} />
        {over.map((q, i) => { const at = up; up -= depthOf(q) + 4; return <Chain key={i} labels={q} at={at} flat from={() => 0} />; })}
        {height('left', -14, 0, tops[0].z)}{height('right', len + 20, 0, tops[tops.length - 1].z)}
        {steps.map((t, i) => <text key={i} x={t.u} y={t.y} fontSize={9} textAnchor="middle" fill={INK} {...HALO}>{`${eighths(t.z)} high`}</text>)}
        {opens.map((q) => { const m = (U(q.c0) + U(q.c1)) / 2, z = Z(q.bottom + tallOf(q) / 2), above = Z(topAt((q.c0 + q.c1) / 2)) - 10, [x, yy] = take(24, 14, [[m, z], [m + 8, z], [m + 20, z], [m, z + 16], [m, above], [m - 14, above], [m + 14, above]]); return <g key={q.o.id}>{yy === above && <line x1={x} y1={yy} x2={m} y2={z} stroke={TAG} strokeWidth={0.4} />}<Tag x={x} y={yy} text={tags.get(q.o.id) ?? ''} round={false} /></g>; })}
        {things.filter(({ t }) => tags.has(t.id)).map(({ t, c0, c1, z0, z1 }) => {
          // Something small gets its mark beside it, so the mark doesn't hide it.
          const m = (U(c0) + U(c1)) / 2, z = Z((z0 + z1) / 2), d = (z1 - z0) * k < 22 || (c1 - c0) * k < 22 ? 18 : 0, [x, yy] = take(22, 16, [[m + d, z - d], [m - 18, z - 18], [m + 18, z + 18], [m - 18, z + 18], [m, z - 24], [m, z + 24], [m + 34, z], [m - 34, z]]);
          return <g key={t.id}>{(x !== m || yy !== z) && <line x1={m} y1={z} x2={x} y2={yy} stroke={TAG} strokeWidth={0.4} />}<Tag x={x} y={yy} text={mark(t)} /></g>;
        })}
        {strings}
      </g>
      <g transform={`translate(0 ${cell.top + ground + 8 + cell.dims + 14})`}>
        <WallLetter x={9} y={-4} text={run.letter} /><text x={24} y={0} fontSize={11} fontWeight={700} fill={INK}>{`${room.name.toUpperCase()}, WALL ${run.letter}`}</text>
        <text x={24} y={11} fontSize={8.5} fill={INK}>{`${code ? `${code}: ` : ''}${cover ? short(lookup(cover)?.name ?? '', 34) : 'As it is now, painted'}, ${sqFt(area)}${on.length ? `. Runs on past the ${on.join(' and ')} end` : ''}`}</text>
        {taken.length > 0 && <text x={24} y={22} fontSize={8.5} fontWeight={700} fill={INK}>{onWall(taken)}</text>}
        {rows.length > 0 && <Table x={0} y={taken.length ? 32 : 20} title="" cols={ITEMS.map((c, i) => (i === 1 ? { ...c, w: c.w + Math.min(w, Math.max(MOST, leastOf(v))) - LEAST } : c))} rows={rows} />}
      </g>
    </g>
  );
}
const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

type Placed = { v: WallView; x: number; y: number; w: number };
/** The walls in rows at one scale, over as many sheets as they need. */
function rowsAt(views: WallView[], k: number, tags: Map<string, string>): { fits: boolean; pages: Placed[][] } {
  const pages: Placed[][] = [[]], gap = 34;
  let x = 0, y = 0, row = 0, fits = true;
  for (const v of views) {
    const c = cellOf(v, k, tags);
    if (c.w > WIDE || c.h > HIGH) fits = false;
    if (x && x + c.w > WIDE + 0.5) { x = 0; y += row + gap; row = 0; }
    // A taller wall can push its whole row past the bottom, so what is already in the row goes with it.
    if (y && y + c.h > HIGH) { const from = pages[pages.length - 1], moved = from.filter((q) => q.y === y); pages[pages.length - 1] = from.filter((q) => q.y !== y); pages.push(moved.map((q) => ({ ...q, y: 0 }))); y = 0; }
    pages[pages.length - 1].push({ v, x, y, w: c.w });
    x += c.w + gap; row = Math.max(row, c.h);
  }
  return { fits, pages };
}

/** Every wall of a room, at 1/2 in. = 1 ft., or 3/8 in. when that takes fewer sheets, or smaller only when a wall wouldn't fit. */
function wallSheets(p: Project, lookup: Lookup, tags: Map<string, string>, room: Room, runs: Run[], id: () => string): Sheet[] {
  const gone = markedIn(p, lookup, room, runs), views = runs.map((r) => viewOf(p, lookup, room, r, gone.filter((g) => g.letter === r.letter).map((g) => g.t))), tries = WALL_SCALES.map((k) => ({ k, ...rowsAt(views, k, tags) })), fit = tries.filter((q) => q.fits), big = fit.filter((q) => q.k >= 3);
  const { k, pages } = (big.length ? big : fit.slice(0, 1)).reduce<(typeof tries)[number] | undefined>((a, b) => (a && a.pages.length <= b.pages.length ? a : b), undefined) ?? tries[tries.length - 1];
  return pages.map((page) => {
    const on = page.map((q) => q.v.run.letter), guess = page.some((q) => q.v.fixed.some((f) => isGuess(f.t)));
    return {
      id: id(), title: `${room.name}: ${on.length > 1 ? `walls ${on[0]} to ${on[on.length - 1]}` : `wall ${on[0]}`}`, room: room.id, scale: k / 8,
      aside: () => <WallsAside room={room} runs={runs} on={new Set(on)} guess={guess} gone={markedNote(markedIn(p, lookup, room, runs))} />,
      body: (c: Ctx) => <>{page.map((q) => <g key={q.v.run.letter} transform={`translate(${AREA.x0 + q.x} ${AREA.y0 + q.y})`}><WallDrawing {...c} room={room} v={q.v} k={k} w={q.w} taken={gone.filter((g) => g.letter === q.v.run.letter)} /></g>)}</>,
    };
  });
}

/* ---------- Every wall of the house at once ---------- */

/** Which rooms share a sheet, so every part of the house is drawn big enough to write on. */
const PARTS: { title: string; rooms: string[] }[] = [
  { title: 'Wall sizes: living room', rooms: ['living'] },
  { title: 'Wall sizes: kitchen, entry, family, hall', rooms: ['kitchen', 'entry', 'family', 'hall'] },
  { title: 'Wall sizes: bedrooms 2 and 3', rooms: ['bedroom-2', 'bedroom-3'] },
  { title: 'Wall sizes: primary, baths, laundry', rooms: ['primary-bedroom', 'primary-bath', 'hall-bath', 'laundry'] },
  { title: 'Wall sizes: patio, garage, storage', rooms: ['patio', 'garage', 'storage'] },
];

/** What is left of a stretch of wall between its openings. */
const piecesOf = (lo: number, hi: number, opens: Opening[]): Spot[] => opens.reduce<Spot[]>((out, o) => out.flatMap(([a, b]): Spot[] => (o.at >= b || o.at + o.w <= a ? [[a, b]] : ([[a, o.at], [o.at + o.w, b]] as Spot[]).filter(([p, q]) => q > p))), [[lo, hi]]);

/** The plan with the width of every piece of wall on the side of it that faces each room, the same for doors and windows, and how thick each wall is. Heights are left to the wall drawings. */
export function wallSizeSheets(p: Project): Omit<Sheet, 'id'>[] {
  const inside = p.rooms.filter((r) => r.shape.length && r.id !== OUTSIDE), out = p.rooms.find((r) => r.id === OUTSIDE);
  return PARTS.flatMap(({ title, rooms }) => {
    const mine = inside.filter((r) => rooms.includes(r.id)), boxes = mine.map((r) => roomBox(p, r));
    if (!mine.length) return [];
    const near = { x0: Math.min(...boxes.map((b) => b.x0)) - 10, x1: Math.max(...boxes.map((b) => b.x1)) + 10, y0: Math.min(...boxes.map((b) => b.y0)) - 10, y1: Math.max(...boxes.map((b) => b.y1)) + 10 };
    const k = PLAN_SCALES.find((s) => (near.x1 - near.x0) * s <= WIDE - 110 && (near.y1 - near.y0) * s <= HIGH - 130) ?? 1, s = 1 / k;
    const X = (x: number) => (x - near.x0) * k, Y = (y: number) => (y - near.y0) * k;
    const within = (x: number, y: number) => x > near.x0 - 1 && x < near.x1 + 1 && y > near.y0 - 1 && y < near.y1 + 1;
    return [{
      title, scale: k / 8,
      aside: () => <Notes x={0} y={10} title="Notes" width={42} notes={['Each length of plain wall has its width beside it, on the side it is seen from. The same wall can be longer on one side than on the other.', 'In blue: the width of each door, window and opening. One over another has its own.', 'Written in a wall: how thick it is.', 'Heights are on each room\'s wall drawings.', 'Gray walls are half walls, with nothing over them.', 'Sizes are in inches to the nearest 1/8, between finished walls.', SOURCE]} />,
      body: () => {
        const take = spacer(), { isFree } = take, names = mine.map((r) => { const b = roomBox(p, r), [x, y] = middleOf(p, r), w = r.name.length * 7.6; return { r, at: take(w, 13, [0, 20, -20, 40, -40, 60, -60].flatMap((d) => [0, 40, -40].map((e): Spot => [X(x) + ((b.x1 - b.x0) * k > w + 90 ? e : 0), Y(y) + d]))) }; });
        // A wall that runs on past the part drawn is marked only as far as the drawing goes.
        const stop = (flat: boolean, c: number) => (flat ? Math.max(near.x0 - 8, Math.min(near.x1 + 8, c)) : Math.max(near.y0 - 8, Math.min(near.y1 + 8, c)));
        const runs = [...mine, ...(out ? [out] : [])].flatMap((r) => roomRuns(p, r));
        const marks = runs.flatMap((r) => {
          const opens = runOpenings(p, r), full = wallPieces(p, r).filter(bigEnough).filter((q) => { const m = (q.c0 + q.c1) / 2; return !opens.some((o) => o.c0 < m && o.c1 > m); });
          return [...full.map((q) => ({ r, c0: q.c0, c1: q.c1, text: eighths(q.c1 - q.c0), color: SIZE })), ...opens.map((q) => ({ r, c0: q.c0, c1: q.c1, text: eighths(q.c1 - q.c0), color: TAG }))];
        }).filter(({ r, c0, c1 }) => { const m = (c0 + c1) / 2; return r.flat ? within(m, r.at) : within(r.at, m); }).map((q) => ({ ...q, c0: stop(q.r.flat, q.c0), c1: stop(q.r.flat, q.c1) })).sort((a, b) => a.c1 - a.c0 - (b.c1 - b.c0));
        const seen = p.walls.map((q) => ({ q, z: wallBox(q, p.walls) })).filter(({ z }) => z.x1 > near.x0 && z.x0 < near.x1 && z.y1 > near.y0 && z.y0 < near.y1).map(({ q, z }) => ({ q, x0: Math.max(z.x0, near.x0 - 8), x1: Math.min(z.x1, near.x1 + 8), y0: Math.max(z.y0, near.y0 - 8), y1: Math.min(z.y1, near.y1 + 8) })), ids = new Set(seen.map(({ q }) => q.id));
        const solid = seen.map((z): Box4 => [X(z.x0), Y(z.y0), X(z.x1), Y(z.y1)]), offWalls = (x: number, y: number, w: number, h: number) => solid.every((z) => x + w / 2 <= z[0] || x - w / 2 >= z[2] || y + h / 2 <= z[1] || y - h / 2 >= z[3]);
        const SIZED = 7.5, placed = marks.map((q) => {
          const { r } = q, dir = sideOf(r), long = (wide(q.text) * SIZED) / 9 + 3, m = (q.c0 + q.c1) / 2, half = ((q.c1 - q.c0) * k) / 2, slack = Math.max(0, half - long / 2);
          const spot = (off: number, d: number): Spot => (r.flat ? [X(m) + d, Y(r.at) + dir * off] : [X(r.at) + dir * off, Y(m) + d]);
          // Along the wall where it fits, pointing away from it where it doesn't, and at the end of a line where that is taken too.
          const beside = slack ? [0, 0.4, -0.4, 0.8, -0.8].map((f) => ({ at: spot(11, slack * f), across: false, far: false })) : [], out = [0, 5, -5].map((d) => ({ at: spot(8 + long / 2, d), across: true, far: Math.abs(d) > half })), away = [20, 31, 42, 53, 64, 80].flatMap((off) => [0, 12, -12, 26, -26, 42, -42].map((d) => ({ at: spot(off, d), across: false, far: true })));
          const ways = [...beside, ...out, ...away, ...[14, -14, 24, -24].map((d) => ({ at: spot(8 + long / 2, d), across: true, far: true }))].map((v) => { const wide = r.flat !== v.across; return { ...v, wide, w: wide ? long : 9, h: wide ? 9 : long }; });
          const free = (v: (typeof ways)[number], walls: boolean) => isFree(v.w, v.h, v.at) && (!walls || offWalls(v.at[0], v.at[1], v.w, v.h));
          const way = ways.find((v) => free(v, true)) ?? ways.find((v) => free(v, false)) ?? ways[0];
          take(way.w, way.h, [way.at]);
          return { ...q, at: way.at, wide: way.wide, foot: spot(4, 0), moved: way.far };
        });
        // How thick each wall is, in the longest part of it without a door or window.
        const thick = seen.flatMap(({ q, ...z }) => {
          const flat = isFlat(q), [lo, hi] = flat ? [z.x0, z.x1] : [z.y0, z.y1], text = eighths(q.t), size = Math.min(7.5, q.t * k - 2), [best] = piecesOf(lo, hi, p.openings.filter((o) => o.wall === q.id)).sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
          if (!best || size < 4 || (best[1] - best[0]) * k < (wide(text) * size) / 9 + 6) return [];
          const m = (best[0] + best[1]) / 2, n = wallLine(q);
          return [{ id: q.id, flat, text, size, x: flat ? X(m) : X(n), y: flat ? Y(n) : Y(m), fill: !!q.h && q.h < 60 ? INK : WHITE }];
        });
        const ox = (AREA.x0 + AREA.x1) / 2 - ((near.x1 - near.x0) * k) / 2, oy = (AREA.y0 + AREA.y1) / 2 - ((near.y1 - near.y0) * k) / 2;
        return (
          <g transform={`translate(${ox} ${oy})`} fontFamily="Helvetica, Arial, sans-serif">
            <g transform={`scale(${k}) translate(${-near.x0} ${-near.y0})`}>
              {seen.map(({ q, ...z }) => { const half = !!q.h && q.h < 60; return <rect key={q.id} x={z.x0} y={z.y0} width={z.x1 - z.x0} height={z.y1 - z.y0} fill={half ? FAINT : INK} stroke={half ? INK : 'none'} strokeWidth={0.6 * s} />; })}
              {p.openings.filter((o) => { const w = p.walls.find((q) => q.id === o.wall)!, m = o.at + o.w / 2; return ids.has(o.wall) && (isFlat(w) ? within(m, wallLine(w)) : within(wallLine(w), m)); }).map((o) => { const flat = isFlat(p.walls.find((q) => q.id === o.wall)!), at = stop(flat, o.at); return <OpeningPlan key={o.id} o={{ ...o, at, w: stop(flat, o.at + o.w) - at, ...(o.kind === 'door' ? { kind: 'cased' as const } : {}) }} p={p} s={s} />; })}
            </g>
            {thick.map((t) => <text key={t.id} x={t.x} y={t.y + t.size * 0.36} fontSize={t.size} textAnchor="middle" fill={t.fill} transform={t.flat ? undefined : `rotate(-90 ${t.x} ${t.y})`}>{t.text}</text>)}
            {placed.map(({ r, c0, c1, color, at: [x, y], foot, moved }, i) => {
              const n = sideOf(r) * 4, ends = [c0, c1].map((c): Spot => (r.flat ? [X(c), Y(r.at) + n] : [X(r.at) + n, Y(c)]));
              return <g key={i} stroke={color} strokeWidth={0.5}><line x1={ends[0][0]} y1={ends[0][1]} x2={ends[1][0]} y2={ends[1][1]} />{ends.map(([u, v], j) => <line key={j} x1={u - 2} y1={v + 2} x2={u + 2} y2={v - 2} strokeWidth={0.9} />)}{moved && <line x1={foot[0]} y1={foot[1]} x2={x} y2={y} strokeWidth={0.35} />}</g>;
            })}
            {placed.map(({ wide: level, text, color, at: [x, y] }, i) => <text key={i} x={x} y={y + SIZED * 0.36} fontSize={SIZED} textAnchor="middle" fill={color} transform={level ? undefined : `rotate(-90 ${x} ${y})`} {...HALO}>{text}</text>)}
            {names.map(({ r, at: [x, y] }) => <text key={r.id} x={x} y={y + 4} fontSize={11} fontWeight={700} textAnchor="middle" fill={INK} {...HALO}>{r.name.toUpperCase()}</text>)}
          </g>
        );
      },
    }];
  });
}

/** Every room inside, its plan and then its walls. */
export function roomSheets(p: Project, lookup: Lookup, tags: Map<string, string>): Sheet[] {
  let n = 201;
  const id = () => `A-${n++}`;
  return p.rooms.filter((r) => r.shape.length && r.id !== OUTSIDE && !r.sky).flatMap((room) => {
    const runs = roomRuns(p, room);
    return runs.length ? [planSheet(p, lookup, tags, room, runs, id()), ...wallSheets(p, lookup, tags, room, runs, id)] : [];
  });
}
