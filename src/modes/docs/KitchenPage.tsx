import { defaultHouse } from '../../data/house';
import { SAMPLES } from '../../data/samples';
import { eighths, faceWidths, planStrings, roomBox, roomRuns, runTops, tallest, wallPieces, type Run } from '../../model/roomDrawing';
import { ceilingAt, exactIn, floorCells } from '../../model/structure';
import type { Project } from '../../model/types';
import { FAINT, INK, Table, Tag, THIN, type Col } from './pieces';
import { Chain, depthOf, lift, ownWalls, sideOf, WallLetter } from './RoomSheets';

/**
 * The kitchen on one Letter page, for whoever lays out new cabinets: its walls with their lengths and heights, the way in, where the water, gas,
 * power and air come out of the walls, and the appliances that have to fit. Nothing else is on it.
 */

const W = 816, H = 1056, M = 40, K = 4, TALL = 1.1;

/** What the new cabinets have to work around, where it is now. What wasn't measured was placed from photos. */
const NOW: { id: string; name: string; up?: true; measured?: true }[] = [
  { id: 'sink', name: 'Sink: water, drain' }, { id: 'dishwasher', name: 'Dishwasher' }, { id: 'range', name: 'Range: gas' }, { id: 'fridge', name: 'Refrigerator' },
  { id: 'kitchen-outlet', name: 'Outlet and switch', up: true }, { id: 'kitchen-vent', name: 'Air vent', up: true }, { id: 'hood-hole', name: 'Hood vent hole', up: true, measured: true },
];
/** Which of these are staying. The rest are to choose from. */
const STAYS: Record<string, string> = { MDB4949SKZ: 'Dishwasher, staying', FFHT2045VW: 'Refrigerator, here now' };

const rank = (model = '') => { const i = Object.keys(STAYS).indexOf(model); return i < 0 ? 9 : i; };

const COLS = {
  walls: [{ name: 'Wall', w: 36 }, { name: 'Length', w: 66 }, { name: 'Height', w: 180 }] as Col[],
  now: [{ name: '', w: 24 }, { name: 'What', w: 126 }, { name: 'Wall', w: 40 }, { name: 'From a corner', w: 96 }, { name: 'From the floor', w: 82 }] as Col[],
  fit: [{ name: 'Appliance', w: 112 }, { name: 'Model', w: 92 }, { name: 'W × D × H', w: 164 }] as Col[],
};

/** The wall whose length is only what the rest leave, and the one whose half wall starts where a photo puts it. */
const LEFT_OVER = 'bar-end', BY_PHOTO = 'bar';
const has = (r: Run, id: string) => r.faces.some((f) => f.wall.id === id);

export default function KitchenPage({ p }: { p: Project }) {
  const room = p.rooms.find((r) => r.id === 'kitchen');
  if (!room) return null;
  const runs = roomRuns(p, room), b = roomBox(p, room), walls = ownWalls(p, runs), house = defaultHouse();
  const X = (x: number) => (x - b.x0) * K, Y = (y: number) => (y - b.y0) * K;

  // Around the plan: the parts of a wall that changes height, then each wall whole, with the way in between two of them.
  const parts = (r: Run) => { const q = faceWidths(p, r); return q.length > 1 ? q : []; };
  const strings = (['top', 'bottom', 'left', 'right'] as const).flatMap((edge) => {
    const flat = edge === 'top' || edge === 'bottom', o = flat ? b.x0 : b.y0, side = flat ? (edge === 'top' ? '+' : '-') : edge === 'left' ? '+' : '-';
    const split = runs.filter((r) => r.flat === flat && r.side === side).flatMap((r) => parts(r).map((q) => ({ a: q.c0, b: q.c1, at: r.at, way: false, mark: has(r, BY_PHOTO) ? '*' : '' })));
    const rows = [...(split.length ? [split] : []), ...planStrings(p, room, runs).filter((d) => d.edge === edge && d.kind === 'walls').map((d) => d.segs.map((s) => ({ ...s, way: !!s.way, mark: runs.some((r) => has(r, LEFT_OVER) && r.at === s.at && r.c0 === s.a) ? '†' : '' })))];
    let off = 26;
    return rows.map((segs) => {
      const sorted = [...segs].sort((m, n) => m.a - n.a), labels = lift(sorted.map((s) => ({ a: (s.a - o) * K, b: (s.b - o) * K, text: `${s.way ? 'Opening: ' : ''}${eighths(s.b - s.a)}${s.mark}` }))), deep = depthOf(labels);
      const at = edge === 'top' || edge === 'left' ? -off : (flat ? Y(b.y1) : X(b.x1)) + off + deep - 6;
      off += deep + 3;
      return { key: `${edge}${off}`, flat, labels, at, from: sorted.map((s) => (s.at - (flat ? b.y0 : b.x0)) * K) };
    });
  });

  // Where each thing is, from the nearer corner of its wall.
  const found = NOW.flatMap(({ id, name, up, measured }, i) => {
    const t = house.things.find((q) => q.id === id);
    const on = t && runs.map((r) => ({ r, c: r.flat ? t.x : t.y, d: Math.abs((r.flat ? t.y : t.x) - r.at) })).filter(({ r, c }) => r.flat === (t.rot % 180 === 0) && c >= r.c0 && c <= r.c1).sort((m, n) => m.d - n.d)[0];
    if (!t || !on) return [];
    const { r, c } = on, low = c - r.c0 <= r.c1 - c, end = low ? r.c0 : r.c1, [x, y] = r.flat ? [end, r.at] : [r.at, end];
    const next = runs.filter((q) => q !== r && q.flat !== r.flat).map((q) => ({ q, d: Math.hypot((q.flat ? Math.max(q.c0 - x, 0, x - q.c1) : q.at - x), (q.flat ? q.at - y : Math.max(q.c0 - y, 0, y - q.c1))) })).sort((m, n) => m.d - n.d)[0].q;
    const n = sideOf(r) * 13, at = r.flat ? [X(c), Y(r.at) + n] : [X(r.at) + n, Y(c)], star = measured ? '' : '*';
    return [{ mark: `${i + 1}`, at, row: [`${i + 1}`, id === 'kitchen-vent' ? `${name}, ${eighths(t.size.w)} × ${eighths(t.size.h)}` : id === 'hood-hole' ? `${name}, ${eighths(t.size.w)} across` : name, r.letter, `${eighths(Math.abs(c - end))} from ${next.letter}${star}`, up ? `${eighths(t.elev + t.size.h / 2)}*` : ''] }];
  });

  // The hole was measured down from the ceiling, so that is the number to go by.
  const hole = house.things.find((t) => t.id === 'hood-hole'), below = hole && `The middle of the hood vent hole was measured ${eighths((ceilingAt(house, hole.x, hole.y + 1) ?? 0) - hole.elev - hole.size.h / 2)} below the ceiling.`;

  const high = (t0: number, t1: number) => { const s = tallest([t0, t1]); return Math.max(t0, t1) > 84 ? `${s}*` : s; };
  const lengths = runs.flatMap((r) => {
    const name = (n: number) => `${eighths(n)}${has(r, LEFT_OVER) ? '†' : ''}`, parted = wallPieces(p, r);
    if (parted.length < 2) { const [q] = parted; return [[r.letter, name(r.c1 - r.c0), `${high(q.t0, q.t1)}${q.t0 < 60 ? ', a half wall' : ''}`]]; }
    return [[r.letter, name(r.c1 - r.c0), 'In two heights:'], ...parted.map((q) => ['', `${eighths(q.c1 - q.c0)}${has(r, BY_PHOTO) ? '*' : ''}`, `${high(q.t0, q.t1)}${q.t0 < 60 ? ', a half wall' : q.t0 < 84 ? ', open above' : ', to the ceiling'}`])];
  });
  const fit = SAMPLES.filter((o) => ['Dishwasher', 'Refrigerator', 'Range'].includes(o.category) && o.model && o.sizeIn).sort((m, n) => rank(m.model) - rank(n.model))
    .map((o) => [STAYS[o.model!] ?? `${o.category}, maybe`, o.model!, `${exactIn(o.sizeIn!.w)} × ${exactIn(o.depthIn ?? 0)} × ${exactIn(o.sizeIn!.h)}`]);

  const left = (W - X(b.x1)) / 2, top = 116, half = walls.filter(({ q }) => q.h !== undefined && q.h < 60), low = walls.find(({ q }) => q.h !== undefined && q.h >= 60);
  const ends = runs.filter((r) => !r.flat).sort((m, n) => m.at - n.at), tallAt = (r: Run) => high(Math.max(...runTops(p, r).map((t) => t.z)), Math.max(...runTops(p, r).map((t) => t.z)));
  const under = top + Y(b.y1) + 108, right = W - M - 368 * TALL;
  const at = (x: number, y: number) => `translate(${x} ${y}) scale(${TALL})`;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${W} ${H}`} width={`${W / 96}in`} height={`${H / 96}in`} className="sheet portrait" role="img" aria-label="Kitchen, for a kitchen designer" fontFamily="Helvetica, Arial, sans-serif">
      <rect width={W} height={H} fill="hsl(0, 0%, 100%)" />
      <g fill={INK}>
        <text x={M} y={M + 16} fontSize={20} fontWeight={700}>KITCHEN</text>
        <text x={W - M} y={M + 16} fontSize={10.5} textAnchor="end">Existing walls. 1/2 in. = 1 ft. Sizes are in inches, between finished walls.</text>
      </g>
      <g transform={`translate(${left} ${top})`}>
        {floorCells(p, room).map((z, i) => <rect key={i} x={X(z.x0)} y={Y(z.y0)} width={(z.x1 - z.x0) * K} height={(z.y1 - z.y0) * K} fill="hsl(40, 20%, 97%)" />)}
        {walls.map(({ q, z }) => { const faint = half.some((h) => h.q === q); return <rect key={q.id} x={X(z.x0)} y={Y(z.y0)} width={(z.x1 - z.x0) * K} height={(z.y1 - z.y0) * K} fill={faint ? FAINT : INK} stroke={faint ? INK : 'none'} strokeWidth={0.6} />; })}
        {half.map(({ q, z }) => { const x = X((z.x0 + z.x1) / 2), y = Y((z.y0 + z.y1) / 2), up = z.y1 - z.y0 > z.x1 - z.x0; return <text key={q.id} x={x} y={y + 3.5} fontSize={10} fontWeight={700} textAnchor="middle" fill={INK} transform={up ? `rotate(-90 ${x} ${y})` : undefined}>{`${up ? 'HALF WALL, ' : ''}${eighths(q.h!)} HIGH`}</text>; })}
        {low && <text x={X((low.z.x0 + low.z.x1) / 2)} y={Y((low.z.y0 + low.z.y1) / 2) + 3.5} fontSize={10} fontWeight={700} textAnchor="middle" fill="hsl(0, 0%, 100%)">{`${eighths(low.q.h!)} HIGH`}</text>}
        {strings.map((d) => <Chain key={d.key} labels={d.labels} at={d.at} flat={d.flat} from={(i) => d.from[i]} />)}
        {[ends[0], ends[ends.length - 1]].map((r, i) => <text key={r.letter} x={X(r.at) + (i ? -30 : 30)} y={Y((r.c0 + r.c1) / 2) - 34} fontSize={10} textAnchor={i ? 'end' : 'start'} fill={INK}>{`Ceiling ${tallAt(r)} at wall ${r.letter}`}</text>)}
        {runs.map((r) => { const m = (r.c0 + r.c1) / 2, n = sideOf(r) * 15; return <WallLetter key={r.letter} x={r.flat ? X(m) : X(r.at) + n} y={r.flat ? Y(r.at) + n : Y(m)} text={r.letter} />; })}
        {found.map(({ mark, at: [x, y] }) => <Tag key={mark} x={x} y={y} text={mark} />)}
      </g>
      <g transform={at(M, under)}><Table x={0} y={0} title="Walls" cols={COLS.walls} rows={lengths} /></g>
      <g transform={at(right, under)}><Table x={0} y={0} title="Where things are now, to the middle" cols={COLS.now} rows={found.map((q) => q.row)} /></g>
      <g transform={at(right, under + (found.length + 1) * 16 * TALL + 34)}><Table x={0} y={0} title="Appliances to fit" cols={COLS.fit} rows={fit} /></g>
      <line x1={M} y1={H - M - 62} x2={W - M} y2={H - M - 62} stroke={THIN} strokeWidth={0.5} />
      <g fontSize={10} fill={INK}>
        {['There are no windows or doors in the kitchen.', ...(below ? [below] : []), '* From photos, not measured. Check on site.', '† Not measured. It is what the other walls and the opening leave. Check on site.'].map((s, i) => <text key={s} x={M} y={H - M - 46 + i * 14}>{s}</text>)}
      </g>
    </svg>
  );
}
