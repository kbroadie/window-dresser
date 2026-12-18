import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { download, Icon, IconButton, type IconName } from '../../components/ui';
import { NORTH } from '../../data/house';
import { coverOf, openingCategory, openingRooms } from '../../model/apply';
import { makeLookup } from '../../model/lookup';
import { categoryDef, RAISED_BAR, WALL_AREA } from '../../model/categories';
import { ASSUMED, frame, JOIST, type Member, type V3 } from '../../model/framing';
import { nameOf, OPENING_NAMES } from '../../model/place';
import { cellsArea, ceilingAt, facesOf, floorCells, formatIn, isFlat, middleOf, openingTop, OUTSIDE, roomAt, shapeBox, wallBox, wallLine } from '../../model/structure';
import { elevOf, roomOf, shapeOf, skylights, thingSize } from '../../model/things';
import type { Lookup, Option, Project, Room, Wall } from '../../model/types';
import { houseDxf, planDxf } from '../../io/dxf';
import { today } from '../../io/schema';
import { useStore } from '../../store';
import { AREA, BLOCK, bounds, CEILING, codeOf, Dim, ELECTRIC, FAINT, finishCodes, Fixture, H, INK, M, Notes, OpeningPlan, ROWS, scaleText, sqFt, Table, Tag, TAG, tagsFor, THIN, ThingPlan, W, type Col, type Ctx, type Sheet } from './pieces';
import KitchenPage from './KitchenPage';
import { roomSheets, wallSizeSheets } from './RoomSheets';

/**
 * Interior design drawings, the way a designer hands them over: plans, schedules, and every room with each of its walls,
 * laid out on 17 x 11 in. sheets. One unit is a 96th of an inch of paper, so at 1/8 in. = 1 ft. an inch of house is one unit.
 * On ARCH D (36 x 24 in.) the same drawings go up twice the size, so every scale doubles, and on Letter there are
 * only the floor plan, without the title block or the tags, and the kitchen for whoever lays out its cabinets.
 */

/**
 * The house in plan, with the walls poched and the doors swinging. What goes on top differs by sheet.
 * At most 1/8 in. = 1 ft., smaller if it must to fit the area; `text` keeps the writing that size on paper however small the house is drawn.
 */
function PlanBase({ p, tags, fill, children, label, area = AREA, text = false }: { p: Project; tags?: Map<string, string>; fill?: (r: Room) => string; children?: ReactNode; label?: (r: Room) => ReactNode[]; area?: typeof AREA; text?: boolean }) {
  const b = bounds(p), fits = (ts: number) => Math.min(1, (area.x1 - area.x0 - 120 * ts) / (b.x1 - b.x0), (area.y1 - area.y0 - 120 * ts) / (b.y1 - b.y0));
  const k = text ? fits(1 / fits(1)) : fits(1), ts = text ? 1 / k : 1;
  const ox = (area.x0 + area.x1) / 2 - ((b.x0 + b.x1) / 2) * k, oy = (area.y0 + area.y1) / 2 - ((b.y0 + b.y1) / 2) * k;
  return (
    <g transform={`translate(${ox} ${oy}) scale(${k})`} fontFamily="Helvetica, Arial, sans-serif">
      {p.rooms.filter((r) => r.shape.length).map((r) => <polygon key={r.id} points={r.shape.map((q) => q.join(',')).join(' ')} fill={fill?.(r) ?? 'none'} stroke="none" />)}
      {p.walls.map((w) => { const q = wallBox(w, p.walls); return <rect key={w.id} x={q.x0} y={q.y0} width={q.x1 - q.x0} height={q.y1 - q.y0} fill={INK} />; })}
      {p.openings.map((o) => <OpeningPlan key={o.id} o={o} p={p} tag={tags?.get(o.id)} />)}
      {children}
      {p.rooms.filter((r) => r.shape.length && r.id !== OUTSIDE).map((r) => {
        const [x, y] = middleOf(p, r), lines = label?.(r) ?? [];
        return <g key={r.id} textAnchor="middle"><text x={x} y={y - 4 * ts} fontSize={11 * ts} fontWeight={700} fill={INK}>{r.name.toUpperCase()}</text>{lines.map((l, i) => <text key={i} x={x} y={y + (9 + i * 10) * ts} fontSize={8.5 * ts} fill={INK}>{l}</text>)}</g>;
      })}
      <Dim a={b.x0} b={b.x1} at={b.y0 - 34 * ts} flat from={b.y0 - 4} ts={ts} />
      <Dim a={b.y0} b={b.y1} at={b.x0 - 34 * ts} flat={false} from={b.x0 - 4} ts={ts} />
      <g transform={`translate(${b.x0 - 10 * ts} ${b.y1 + 36 * ts}) rotate(${NORTH}) scale(${ts})`}><circle r={14} fill="none" stroke={INK} strokeWidth={0.8} /><path d="M 0 -12 L 6 8 L 0 3 L -6 8 Z" fill={INK} /><text y={-17} fontSize={10} fontWeight={700} textAnchor="middle" transform={`rotate(${-NORTH} 0 -21)`}>N</text></g>
    </g>
  );
}

const roomSize = (p: Project, r: Room) => {
  const cells = floorCells(p, r), b = cells.length ? { x0: Math.min(...cells.map((c) => c.x0)), x1: Math.max(...cells.map((c) => c.x1)), y0: Math.min(...cells.map((c) => c.y0)), y1: Math.max(...cells.map((c) => c.y1)) } : shapeBox(r.shape);
  return { text: `${formatIn(b.x1 - b.x0)} × ${formatIn(b.y1 - b.y0)}`, area: cells.length ? cellsArea(cells) : 0 };
};
const ceilingText = (p: Project, r: Room) => {
  if (r.sky) return 'Open to the sky';
  const [x, y] = middleOf(p, r), b = shapeBox(r.shape), lo = ceilingAt(p, b.x0 + 1, y) ?? 0, hi = ceilingAt(p, b.x1 - 1, y) ?? 0, mid = ceilingAt(p, x, y) ?? 0;
  return Math.abs(hi - lo) < 1 ? `Ceiling ${formatIn(mid)}` : `Ceiling ${formatIn(Math.min(lo, hi))} to ${formatIn(Math.max(lo, hi))}`;
};

/* ---------- Structure ---------- */

const WOOD = 'hsl(36, 46%, 93%)', TIMBER = 'hsl(29, 40%, 84%)', BLOCKS = 'hsl(0, 0%, 84%)', CONCRETE = 'hsl(40, 6%, 92%)';
const fillOf = (m: Member) => (m.kind === 'cmu' || m.kind === 'lintel' ? BLOCKS : m.kind === 'slab' || m.kind === 'footing' || m.kind === 'curb' ? CONCRETE : m.kind === 'header' || m.kind === 'post' || m.kind === 'beam' || m.kind === 'trimmer' ? TIMBER : WOOD);

/** Where a piece sits on the plan. */
function footOf(m: Member): [number, number][] {
  if (m.up) { const [x, y] = m.a, hx = m.s[0] / 2, hy = m.s[1] / 2; return [[x - hx, y - hy], [x + hx, y - hy], [x + hx, y + hy], [x - hx, y + hy]]; }
  const [ax, ay] = m.a, [bx, by] = m.b, len = Math.hypot(bx - ax, by - ay) || 1, nx = (-(by - ay) / len) * (m.s[0] / 2), ny = ((bx - ax) / len) * (m.s[0] / 2);
  return [[ax - nx, ay - ny], [bx - nx, by - ny], [bx + nx, by + ny], [ax + nx, ay + ny]];
}
const pts = (q: [number, number][]) => q.map((v) => v.join(',')).join(' ');

/** The same place and size on the sheet as the floor plan, with whatever goes on it. */
function StructPlan({ p, children }: { p: Project; children: ReactNode }) {
  const b = bounds(p), k = Math.min(1, (AREA.x1 - AREA.x0 - 120) / (b.x1 - b.x0), (AREA.y1 - AREA.y0 - 120) / (b.y1 - b.y0));
  const ox = (AREA.x0 + AREA.x1) / 2 - ((b.x0 + b.x1) / 2) * k, oy = (AREA.y0 + AREA.y1) / 2 - ((b.y0 + b.y1) / 2) * k;
  return (
    <g transform={`translate(${ox} ${oy}) scale(${k})`} fontFamily="Helvetica, Arial, sans-serif">
      {children}
      <Dim a={b.x0} b={b.x1} at={b.y0 - 34} flat from={b.y0 - 4} />
      <Dim a={b.y0} b={b.y1} at={b.x0 - 34} flat={false} from={b.x0 - 4} />
      <g transform={`translate(${b.x0 - 10} ${b.y1 + 36}) rotate(${NORTH})`}><circle r={14} fill="none" stroke={INK} strokeWidth={0.8} /><path d="M 0 -12 L 6 8 L 0 3 L -6 8 Z" fill={INK} /><text y={-17} fontSize={10} fontWeight={700} textAnchor="middle" transform={`rotate(${-NORTH} 0 -21)`}>N</text></g>
    </g>
  );
}

/** Walls in outline only, so what is drawn over them reads. */
const WallLines = ({ p, faint }: { p: Project; faint?: boolean }) => <>{p.walls.map((w) => { const q = wallBox(w, p.walls); return <rect key={w.id} x={q.x0} y={q.y0} width={q.x1 - q.x0} height={q.y1 - q.y0} fill="none" stroke={faint ? FAINT : THIN} strokeWidth={0.5} />; })}</>;


/** Which rooms a wall stands between, along its whole length, to name it by. */
function wallName(p: Project, w: Wall) {
  const flat = isFlat(w), line = wallLine(w), [a, b] = flat ? [w.a[0], w.b[0]] : [w.a[1], w.b[1]], steps = Math.max(1, Math.round(Math.abs(b - a) / 12));
  const side = (s: number) => {
    const n = line + s * (w.t / 2 + 2), names: string[] = [];
    for (let i = 0; i <= steps; i++) {
      const c = a + ((b - a) * (i + 0.5)) / (steps + 1), r = roomAt(p.rooms, flat ? c : n, flat ? n : c), name = r && r.id !== OUTSIDE ? r.name : 'Outside';
      if (!names.includes(name)) names.push(name);
    }
    return names;
  };
  const [one, two] = [side(-1), side(1)], same = one.join() === two.join();
  return { text: same ? (one.join() === 'Outside' ? 'Outside' : `In the ${one.join(', ')}`) : `${one.join(', ')} to ${two.join(', ')}`, inside: one.length === 1 && one[0] === 'Outside' ? 1 : -1 };
}

function structureSheets(p: Project, lookup: Lookup): Sheet[] {
  const all = frame(p, skylights(p, lookup));
  const walls = p.walls.filter((w) => all.some((m) => m.wall === w.id)), number = new Map(walls.map((w, i) => [w.id, `${i + 1}`]));
  const scale = 0.125;
  const draw = (list: Member[], stroke = INK, dash?: string, fill?: (m: Member) => string) => list.map((m, i) => <polygon key={i} points={pts(footOf(m))} fill={fill ? fill(m) : fillOf(m)} stroke={stroke} strokeWidth={0.4} strokeDasharray={dash} />);
  const label = (m: Member, k = 0) => { const [x, y] = [(m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2], along = Math.abs(m.b[0] - m.a[0]) > Math.abs(m.b[1] - m.a[1]); return <text key={`${k}-${x}-${y}`} x={x} y={y} dy={along ? -m.s[0] / 2 - 3 : 3} fontSize={7} textAnchor="middle" fill={TAG} transform={along ? undefined : `rotate(-90 ${x} ${y})`}>{m.label}</text>; };
  const of = (...kinds: Member['kind'][]) => all.filter((m) => kinds.includes(m.kind));
  // One label for each run of the same joists, on the middle one.
  const runLabels = (list: Member[]) => { const groups = new Map<string, Member[]>(); for (const m of list) { const key = `${m.kind}|${m.label}|${Math.round(m.a[1])}|${Math.round(m.b[1])}|${Math.round(m.a[2])}`; groups.set(key, [...(groups.get(key) ?? []), m]); } return [...groups.values()].filter((g) => g.length > 2).map((g, i) => label(g[Math.floor(g.length / 2)], i)); };

  const sheets: Sheet[] = [
    { id: 'S-101', title: 'Foundation plan', scale, body: () => (
      <><StructPlan p={p}>
        {draw(of('slab'), THIN)}
        {draw(of('footing'), INK, '6 4', () => 'none')}
        {draw(of('curb'))}
        <WallLines p={p} />
      </StructPlan>
      <Notes x={AREA.x0} y={AREA.y1 - 210} title="How it is assumed to be built" notes={ASSUMED} width={120} />
      <g transform={`translate(${AREA.x1 - 220} ${AREA.y0 + 10})`} fontSize={9} fontFamily="Helvetica, Arial, sans-serif" fill={INK}>
        <text fontSize={11} fontWeight={700}>LEGEND</text>
        <rect y={12} width={24} height={12} fill={CONCRETE} stroke={THIN} strokeWidth={0.5} /><text x={32} y={22}>4 in. concrete slab</text>
        <rect y={32} width={24} height={12} fill="none" stroke={INK} strokeWidth={0.6} strokeDasharray="6 4" /><text x={32} y={42}>12 x 12 in. thickened edge, below</text>
        <rect y={52} width={24} height={12} fill="none" stroke={THIN} strokeWidth={0.5} /><text x={32} y={62}>Wall above</text>
      </g></>
    ) },
    { id: 'S-102', title: 'Wall framing plan', scale, body: () => (
      <><StructPlan p={p}>
        <WallLines p={p} faint />
        {draw(of('cmu'), THIN)}
        {draw(all.filter((m) => m.kind === 'sill-plate' || m.kind === 'curb'), THIN)}
        {draw(all.filter((m) => m.up && m.a[2] < 2 && m.kind !== 'cmu'))}
        {of('header').filter((m) => m.label).map((m, i) => label(m, i))}
        {walls.map((w) => { const q = wallBox(w, p.walls), flat = isFlat(w), { inside } = wallName(p, w), [x, y] = flat ? [(q.x0 + q.x1) / 2, wallLine(w) + inside * (w.t / 2 + 9)] : [wallLine(w) + inside * (w.t / 2 + 9), (q.y0 + q.y1) / 2]; return <Tag key={w.id} x={x} y={y} text={number.get(w.id)!} />; })}
      </StructPlan>
      <g transform={`translate(${AREA.x0} ${AREA.y1 - 60})`} fontSize={9} fontFamily="Helvetica, Arial, sans-serif" fill={INK}>
        <text fontSize={11} fontWeight={700}>LEGEND</text>
        <rect y={12} width={8} height={12} fill={WOOD} stroke={INK} strokeWidth={0.5} /><text x={16} y={22}>2x4 stud, 16 in. on center</text>
        <rect x={170} y={12} width={12} height={12} fill={TIMBER} stroke={INK} strokeWidth={0.5} /><text x={188} y={22}>4x4 post</text>
        <rect x={260} y={12} width={24} height={12} fill={BLOCKS} stroke={THIN} strokeWidth={0.5} /><text x={292} y={22}>8 in. concrete block</text>
        <text x={420} y={22} fill={TAG}>(2) 2x8</text><text x={466} y={22}>Header over an opening</text>
        <g transform="translate(610 18)"><Tag x={0} y={0} text="1" /><text x={14} y={4}>Wall, drawn on S-201 and after</text></g>
      </g></>
    ) },
    { id: 'S-103', title: 'Roof framing plan', scale, body: () => (
      <><StructPlan p={p}>
        <WallLines p={p} />
        {draw(of('ceiling-joist'), THIN, '3 2', () => 'none')}
        {draw(of('joist', 'rim', 'outlooker', 'trimmer', 'header'))}
        {runLabels(of('joist', 'ceiling-joist'))}
        {of('rim', 'header', 'trimmer').filter((m) => m.label).map((m, i) => label(m, 100 + i))}
        <line x1={p.roof.x} y1={bounds(p).y0 - 30} x2={p.roof.x} y2={bounds(p).y1 + 70} stroke={INK} strokeWidth={0.8} strokeDasharray="14 4 2 4" />
        <text x={p.roof.x + 4} y={bounds(p).y1 + 66} fontSize={8} fill={INK}>Low point of the roof</text>
      </StructPlan>
      <Notes x={AREA.x0} y={AREA.y1 - 80} title="Notes" width={140} notes={[
        `Roof joists ${JOIST.name} at ${JOIST.oc} in. on center, each one level. The roof falls ${(p.roof.left * 12).toFixed(2)} and ${(p.roof.right * 12).toFixed(2)} in. a foot toward the low point. No joist spans more than 16 ft between walls.`,
        'Dashed: 2x4 ceiling joists at 16 in. under the lowered ceilings, hung from the walls around them.',
      ]} /></>
    ) },
  ];

  // Each wall seen from inside the house, its pieces at their real size.
  const K = 1.5, GAP = 60, left = AREA.x0 + 10, width = AREA.x1 - left - 10;
  const views = walls.map((w) => {
    const mine = all.filter((m) => m.wall === w.id), flat = isFlat(w), { text, inside } = wallName(p, w), s = flat ? (inside < 0 ? -1 : 1) : inside < 0 ? 1 : -1;
    const along = (q: V3) => s * (flat ? q[0] : q[1]);
    const shapes = mine.map((m) => {
      if (m.up) { const c = along(m.a), half = (flat ? m.s[0] : m.s[1]) / 2; return { m, q: [[c - half, m.a[2]], [c + half, m.a[2]], [c + half, m.b[2]], [c - half, m.b[2]]] as [number, number][] }; }
      let [c0, c1] = [along(m.a), along(m.b)];
      if (Math.abs(c1 - c0) < 0.01) { c0 -= m.s[0] / 2; c1 += m.s[0] / 2; }
      return { m, q: [[c0, m.a[2]], [c1, m.b[2]], [c1, m.b[2] + m.s[1]], [c0, m.a[2] + m.s[1]]] as [number, number][] };
    });
    const cs = shapes.flatMap((v) => v.q.map((q) => q[0])), zs = shapes.flatMap((v) => v.q.map((q) => q[1]));
    return { w, text, shapes, u0: Math.min(...cs), len: Math.max(...cs) - Math.min(...cs), top: Math.max(...zs), bottom: Math.min(...zs) };
  });
  type View = (typeof views)[number];
  const pagesOf: View[][][] = [[[]]];
  let x = 0, y = 0, row = 0;
  for (const v of views) {
    const wv = Math.max(v.len * K, 150) + GAP, hv = (v.top - v.bottom) * K + 50;
    if (x + wv > width && x) { y += row; x = 0; row = 0; pagesOf[pagesOf.length - 1].push([]); }
    if (y + hv > AREA.y1 - AREA.y0 - 20) { y = 0; x = 0; row = 0; pagesOf.push([[]]); }
    const page = pagesOf[pagesOf.length - 1]; page[page.length - 1].push(v);
    x += wv; row = Math.max(row, hv);
  }
  pagesOf.forEach((page, i) => sheets.push({
    id: `S-${201 + i}`, title: pagesOf.length > 1 ? `Wall framing, ${i + 1} of ${pagesOf.length}` : 'Wall framing', scale: 0.1875,
    body: () => {
      let yy = AREA.y0 + 20;
      return <>{page.map((r, j) => {
        let xx = left; const rowTop = yy, rowH = Math.max(0, ...r.map((v) => (v.top - v.bottom) * K + 50)); yy += rowH;
        return <g key={j}>{r.map((v) => {
          const at = xx; xx += Math.max(v.len * K, 150) + GAP;
          const U = (c: number) => (c - v.u0) * K, V = (z: number) => (v.top - z) * K, len = v.len * K, ground = V(0);
          return (
            <g key={v.w.id} transform={`translate(${at} ${rowTop})`} fontFamily="Helvetica, Arial, sans-serif">
              {v.shapes.map(({ m, q }, k) => <polygon key={k} points={pts(q.map(([c, z]) => [U(c), V(z)]))} fill={fillOf(m)} stroke={m.kind === 'footing' ? THIN : INK} strokeWidth={0.35} strokeDasharray={m.kind === 'footing' ? '4 3' : undefined} />)}
              {v.shapes.filter(({ m }) => m.kind === 'header' && m.label).map(({ m, q }, k) => <text key={`h${k}`} x={U((q[0][0] + q[1][0]) / 2)} y={V(Math.max(q[2][1], q[3][1])) - 3} fontSize={7} textAnchor="middle" fill={TAG}>{m.label}</text>)}
              <line x1={-6} y1={ground} x2={len + 6} y2={ground} stroke={INK} strokeWidth={1} />
              <Dim a={0} b={len} at={V(v.bottom) + 14} flat from={V(v.bottom) + 2} per={K} />
              <g transform={`translate(0 ${V(v.bottom) + 34})`}><Tag x={6} y={-3} text={number.get(v.w.id)!} /><text x={18} y={0} fontSize={9.5} fontWeight={700} fill={INK}>{v.text.toUpperCase()}</text></g>
            </g>
          );
        })}</g>;
      })}</>;
    },
  }));
  return sheets;
}

/* ---------- The set ---------- */

function sheetsFor(p: Project, lookup: Lookup, tags: Map<string, string>): Sheet[] {
  const things = p.things.filter((t) => t.category !== WALL_AREA && t.category !== RAISED_BAR), floorThings = things.filter((t) => !CEILING(t) && !ELECTRIC.has(shapeOf(t))), fixtures = things.filter((t) => CEILING(t) || ELECTRIC.has(shapeOf(t)));
  const named = (o?: Option) => o?.name ?? 'As it is now';
  const rows = floorThings.map((t) => { const z = thingSize(t, lookup(t.optionId)); return [t.id, categoryDef(t.category).name, nameOf(t, lookup), `${formatIn(z.w)} × ${formatIn(z.d)} × ${formatIn(z.h)}`, p.rooms.find((r) => r.id === roomOf(p, t, lookup))?.name ?? 'Outside']; });
  const fixRows = fixtures.map((t) => { const z = thingSize(t, lookup(t.optionId)); return [t.id, categoryDef(t.category).name, nameOf(t, lookup), `${formatIn(z.w)} × ${formatIn(z.d)}`, `${formatIn(elevOf(p, t, z))} up`, p.rooms.find((r) => r.id === roomOf(p, t, lookup))?.name ?? 'Outside']; });
  const pages = <T,>(all: T[], per: number) => Array.from({ length: Math.max(1, Math.ceil(all.length / per)) }, (_, i) => all.slice(i * per, (i + 1) * per));
  const schedule = (title: string, cols: Col[], all: string[][], tagged: (c: Ctx, r: string[]) => string[]) => pages(all, ROWS * 2).map((page, i, list) => ({
    title: list.length > 1 ? `${title}, ${i + 1} of ${list.length}` : title,
    body: (c: Ctx) => { const half = Math.ceil(page.length / 2), w = cols.reduce((s, q) => s + q.w, 0); return <>{[page.slice(0, half), page.slice(half)].map((part, j) => part.length ? <Table key={j} x={AREA.x0 + j * (w + 30)} y={AREA.y0 + 30} title={j ? `${title}, continued` : title} cols={cols} rows={part.map((r) => tagged(c, r))} /> : null)}</>; },
  }));
  const list: Sheet[] = [
    { id: 'A-101', title: 'Floor plan', scale: 0.125, body: (c) => <PlanBase p={c.p} tags={c.tags} label={(r) => { const z = roomSize(c.p, r); return [z.text, sqFt(z.area)]; }} /> },
    { id: 'A-102', title: 'Furniture and fixture plan', scale: 0.125, body: (c) => <PlanBase p={c.p} label={() => []}>{floorThings.map((t) => <ThingPlan key={t.id} t={t} h={c.p} lookup={c.lookup} tag={c.tags.get(t.id)} />)}</PlanBase> },
    { id: 'A-103', title: 'Finish plan', scale: 0.125, body: (c) => (
      <PlanBase p={c.p} fill={(r) => { const o = c.lookup(r.cover.floor?.optionId); return o ? o.swatch.replace(/hsl\(([^)]+)\)/, (_, v: string) => `hsla(${v}, 0.35)`) : 'hsl(0, 0%, 97%)'; }}
        label={(r) => [`Floor ${codeOf(c.codes, 'F', r.cover.floor?.optionId, r.now.replace('-', ' ')) ?? ''}`, r.sky ? '' : `Ceiling ${codeOf(c.codes, 'C', r.cover.ceiling?.optionId, 'painted') ?? ''}`, `Walls ${[...new Set(facesOf(c.p, r.id).map((f) => codeOf(c.codes, 'W', coverOf(r, { kind: 'wall', room: r.id, face: f.id })?.optionId, 'painted')))].join(', ')}`]} />
    ) },
    { id: 'A-104', title: 'Reflected ceiling and electrical plan', scale: 0.125, body: (c) => (
      <><PlanBase p={c.p} label={(r) => [ceilingText(c.p, r)]}>{fixtures.map((t) => <Fixture key={t.id} t={t} lookup={c.lookup} tag={ELECTRIC.has(shapeOf(t)) ? undefined : c.tags.get(t.id)} />)}</PlanBase>
        <g transform={`translate(${AREA.x0} ${AREA.y1 - 70})`} fontSize={9} fontFamily="Helvetica, Arial, sans-serif" fill={INK}>
          <text fontSize={11} fontWeight={700}>LEGEND</text>
          <g transform="translate(10 18)"><circle r={7} fill="none" stroke={INK} /><line x1={-5} y1={-5} x2={5} y2={5} stroke={INK} /><line x1={5} y1={-5} x2={-5} y2={5} stroke={INK} /><text x={14} y={3}>Ceiling light</text></g>
          <g transform="translate(110 18)"><circle r={8} fill="none" stroke={INK} strokeDasharray="4 3" /><circle r={3} fill={INK} /><text x={14} y={3}>Ceiling fan</text></g>
          <g transform="translate(210 18)"><text y={4} fontWeight={700} fontSize={11}>S</text><text x={14} y={3}>Switch</text></g>
          <g transform="translate(290 18)"><circle r={4} fill="none" stroke={INK} /><line x1={-2} y1={-6} x2={-2} y2={6} stroke={INK} /><line x1={2} y1={-6} x2={2} y2={6} stroke={INK} /><text x={14} y={3}>Outlet</text></g>
          <g transform="translate(370 12)"><rect width={12} height={12} fill="none" stroke={INK} /><text x={18} y={9}>Skylight or vent</text></g>
        </g></>
    ) },
  ];
  list.push(...wallSizeSheets(p).map((s, i) => ({ ...s, id: `A-${105 + i}` })));
  // The last column takes what is left of half the sheet.
  const fit = (cols: Col[]) => { const used = cols.reduce((s, q) => s + q.w, 0), room = (AREA.x1 - AREA.x0 - 30) / 2; return cols.map((q) => (q.w ? q : { ...q, w: Math.max(60, room - used) })); };
  const doors = p.openings.map((o) => {
    const w = p.walls.find((x) => x.id === o.wall)!, paint = lookup(o.paintId), option = lookup(o.optionId), where = openingRooms(p, o).map((r) => p.rooms.find((x) => x.id === r)?.name ?? 'Outside').join(' to ');
    return [o.id, OPENING_NAMES[o.kind], `${formatIn(o.w)} × ${formatIn(Math.min(openingTop(o, w, p.roof, o.at), openingTop(o, w, p.roof, o.at + o.w)) - o.sill)}`, o.sill ? formatIn(o.sill) : '', openingCategory(o) ? named(option) : '', paint?.name ?? '', where];
  });
  const tagged = (c: Ctx, r: string[]) => [c.tags.get(r[0]) ?? '', ...r.slice(1)];
  const tables = [
    ...schedule('Finish schedule', fit([{ name: 'Code', w: 40 }, { name: 'Kind', w: 52 }, { name: 'Finish', w: 250 }, { name: 'Area', w: 64 }, { name: 'Where', w: 0 }]),
      [...finishCodes(p, lookup).values()].map((q) => [q.code, q.kind, q.name, q.area ? sqFt(q.area) : '', [...q.rooms].join(', ')]), (_, r) => r),
    ...schedule('Door and window schedule', fit([{ name: 'Tag', w: 34 }, { name: 'Type', w: 110 }, { name: 'Size', w: 110 }, { name: 'Sill', w: 52 }, { name: 'Product', w: 120 }, { name: 'Paint', w: 80 }, { name: 'Between', w: 0 }]), doors, tagged),
    ...schedule('Furniture schedule', fit([{ name: 'Tag', w: 32 }, { name: 'Kind', w: 86 }, { name: 'Product', w: 200 }, { name: 'W × D × H', w: 120 }, { name: 'Room', w: 0 }]), rows, tagged),
    ...schedule('Lighting and electrical schedule', fit([{ name: 'Tag', w: 32 }, { name: 'Kind', w: 90 }, { name: 'Product', w: 170 }, { name: 'Size', w: 80 }, { name: 'Height', w: 60 }, { name: 'Room', w: 0 }]), fixRows, tagged),
  ].map((s, i) => ({ ...s, id: `A-${501 + i}`, scale: null }));
  return [...list, ...roomSheets(p, lookup, tags), ...tables, ...structureSheets(p, lookup)];
}

/* ---------- Paper ---------- */

/** How a sheet sits on its paper: its size, margins and title block in units, `t` for the title block's writing and `k` for the drawing. */
interface Layout { w: number; h: number; m: number; left: number; block: number; t: number; k: number }
const TABLOID: Layout = { w: W, h: H, m: M, left: M, block: BLOCK, t: 1, k: 1 };
/** 36 x 24 in., with the wider margin on the left for binding and the drawings twice the size. */
const ARCH_D: Layout = { w: 36 * 96, h: 24 * 96, m: 48, left: 144, block: 420, t: 1.75, k: 2 };

type PaperId = 'letter' | 'tabloid' | 'archd';
const PAPERS: { id: PaperId; icon: IconName; label: string }[] = [
  { id: 'letter', icon: 'letter', label: 'Letter, 8.5 x 11 in.: the floor plan, and the kitchen for a kitchen designer' },
  { id: 'tabloid', icon: 'tabloid', label: '17 x 11 in.: every sheet' },
  { id: 'archd', icon: 'archD', label: 'ARCH D, 24 x 36 in.: every sheet, twice the size' },
];
const PAPER_KEY = 'window-dresser:paper';
const savedPaper = (): PaperId => { try { const v = localStorage.getItem(PAPER_KEY); return PAPERS.some((q) => q.id === v) ? (v as PaperId) : 'tabloid'; } catch { return 'tabloid'; } };

/** The border and title block every sheet shares. */
function Frame({ sheet, n, of, layout = TABLOID, aside, children }: { sheet: Sheet; n: number; of: number; layout?: Layout; aside?: ReactNode; children: ReactNode }) {
  const { w, h, m, left, block, t, k } = layout, x = w - m - block, X = x + 16 * t, top = (v: number) => m + v * t, bottom = (v: number) => h - m - v * t;
  // The drawing's own area on a 17 x 11 in. sheet, centred in the one on this paper.
  const dx = (left + 8 + x - 16) / 2 - (k * (AREA.x0 + AREA.x1)) / 2, dy = h / 2 - (k * (AREA.y0 + AREA.y1)) / 2;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${w} ${h}`} width={`${w / 96}in`} height={`${h / 96}in`} className="sheet" role="img" aria-label={`${sheet.id}, ${sheet.title}`} fontFamily="Helvetica, Arial, sans-serif">
      <rect width={w} height={h} fill="hsl(0, 0%, 100%)" />
      <rect x={left} y={m} width={w - left - m} height={h - m * 2} fill="none" stroke={INK} strokeWidth={2 * t} />
      <line x1={x} y1={m} x2={x} y2={h - m} stroke={INK} strokeWidth={1.4 * t} />
      <g fill={INK}>
        <text x={X} y={top(34)} fontSize={16 * t} fontWeight={700}>INTERIOR DESIGN</text>
        <text x={X} y={top(54)} fontSize={11 * t}>Remodel drawings</text>
        <line x1={x} y1={top(74)} x2={w - m} y2={top(74)} stroke={INK} strokeWidth={t} />
        <text x={X} y={top(100)} fontSize={9 * t} fill={THIN}>DATE</text><text x={X} y={top(116)} fontSize={12 * t}>{today()}</text>
        <text x={X} y={top(146)} fontSize={9 * t} fill={THIN}>SCALE</text><text x={X} y={top(162)} fontSize={12 * t}>{scaleText(sheet, k)}</text>
        <text x={X} y={top(192)} fontSize={9 * t} fill={THIN}>SIZES</text><text x={X} y={top(208)} fontSize={10 * t}>Check every size on site.</text><text x={X} y={top(222)} fontSize={10 * t}>Do not scale the drawing.</text>
        <line x1={x} y1={bottom(150)} x2={w - m} y2={bottom(150)} stroke={INK} strokeWidth={t} />
        <text x={X} y={bottom(120)} fontSize={9 * t} fill={THIN}>SHEET TITLE</text>
        <text x={X} y={bottom(100)} fontSize={Math.min(14, (block / t - 28) / (sheet.title.length * 0.7)) * t} fontWeight={700}>{sheet.title.toUpperCase()}</text>
        <text x={X} y={bottom(30)} fontSize={44 * t} fontWeight={700}>{sheet.id}</text>
        <text x={w - m - 16 * t} y={bottom(30)} fontSize={11 * t} textAnchor="end">{n} of {of}</text>
      </g>
      {aside && <g transform={`translate(${X} ${top(252)}) scale(${t})`}>{aside}</g>}
      <g transform={`translate(${dx} ${dy}) scale(${k})`}>{children}</g>
    </svg>
  );
}

/** Letter in units, on its side when the house is wider than it is deep. */
const letterOf = (p: Project) => { const b = bounds(p), wide = b.x1 - b.x0 >= b.y1 - b.y0; return { w: (wide ? 11 : 8.5) * 96, h: (wide ? 8.5 : 11) * 96, wide }; };

const UPRIGHT = { w: 8.5 * 96, h: 11 * 96 };

/** The floor plan alone on a Letter page, turned to suit the house: no border, title block or tags, just the rooms, their sizes and areas. */
function LetterPlan({ p }: { p: Project }) {
  const { w, h, wide } = letterOf(p), m = 48;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${w} ${h}`} width={`${w / 96}in`} height={`${h / 96}in`} className={`sheet${wide ? '' : ' portrait'}`} role="img" aria-label="Floor plan" fontFamily="Helvetica, Arial, sans-serif">
      <rect width={w} height={h} fill="hsl(0, 0%, 100%)" />
      <PlanBase p={p} area={{ x0: m, y0: m, x1: w - m, y1: h - m }} text label={(r) => { const z = roomSize(p, r); return [z.text, sqFt(z.area)]; }} />
    </svg>
  );
}

export default function Docs() {
  const project = useStore((s) => s.project), shared = useStore((s) => !!s.shared), [at, setAt] = useState(0), [paper, setPaper] = useState(savedPaper), [only, setOnly] = useState<string>(), box = useRef<HTMLDivElement>(null);
  const ctx = useMemo<Ctx>(() => { const lookup = makeLookup(project.catalog); return { p: project, lookup, tags: tagsFor(project), codes: finishCodes(project, lookup) }; }, [project]);
  const sheets = useMemo(() => sheetsFor(project, ctx.lookup, ctx.tags), [project, ctx]);
  // What prints on the paper chosen: the two pages made for Letter, or every sheet in its frame.
  const pages = useMemo(() => paper === 'letter'
    ? [{ id: 'Plan', title: 'Floor plan', room: undefined, draw: () => <LetterPlan p={project} /> }, { id: 'Kitchen', title: 'For a kitchen designer', room: undefined, draw: () => <KitchenPage p={project} /> }]
    : sheets.map((s, i) => ({ id: s.id, title: s.title, room: s.room, draw: () => <Frame sheet={s} n={i + 1} of={sheets.length} layout={paper === 'archd' ? ARCH_D : TABLOID} aside={s.aside?.(ctx)}>{s.body(ctx)}</Frame> })), [paper, sheets, project, ctx]);
  const page = pages[Math.min(at, pages.length - 1)], sheet = paper === 'letter' ? (page.id === 'Kitchen' ? UPRIGHT : letterOf(project)) : paper === 'archd' ? ARCH_D : TABLOID;
  const pick = (id: PaperId) => { setPaper(id); try { localStorage.setItem(PAPER_KEY, id); } catch { /* private mode */ } };
  const save = () => { const svg = box.current?.querySelector('svg'); if (svg) download(`${page.id} ${page.title}.svg`, `<?xml version="1.0" encoding="UTF-8"?>\n${svg.outerHTML}`, 'image/svg+xml'); };
  const dxf = (name: string, make: typeof houseDxf) => download(`${name}, in inches.dxf`, make(project, ctx.lookup), 'application/dxf');
  // One room's sheets on their own, for whoever is working on that room. Back to every sheet once the print window closes.
  const printRoom = (id: string) => { flushSync(() => setOnly(id)); print(); };
  useEffect(() => { const done = () => setOnly(undefined); addEventListener('afterprint', done); return () => removeEventListener('afterprint', done); }, []);
  const room = project.rooms.find((r) => r.id === page.room);
  return (
    <main className="docs">
      {/* The paper the browser's print window starts on. */}
      <style>{`@media print { @page { size: ${sheet.w / 96}in ${sheet.h / 96}in; margin: 0; } }`}</style>
      <nav className="docs-list" aria-label="Sheets">
        <div className="docs-actions">
          <div className="docs-paper" role="group" aria-label="Paper">{PAPERS.map((q) => <IconButton key={q.id} icon={q.icon} label={q.label} size={22} pressed={paper === q.id} onClick={() => pick(q.id)} />)}</div>
          <button className="btn primary" onClick={() => print()}><Icon name="sheet" size={18} /> Print or save as PDF</button>
          {room && <button className="btn" onClick={() => printRoom(room.id)}><Icon name="rooms" size={18} /> Print {room.name} only</button>}
          <button className="btn" onClick={save}><Icon name="import" size={18} /> This sheet as SVG</button>
          <button className="btn" title="The house as a 3D model, for 2020 Design, SketchUp, AutoCAD and other design programs. One unit is one inch." onClick={() => dxf('House in 3D', houseDxf)}><Icon name="house" size={18} /> 3D house as DXF</button>
          <button className="btn" title="The floor plan as lines, to trace walls over in a design program. One unit is one inch." onClick={() => dxf('Floor plan', planDxf)}><Icon name="plans" size={18} /> Floor plan as DXF</button>
          {!shared && <button className="btn" onClick={() => useStore.getState().open({ kind: 'measured' })}><Icon name="ruler" size={18} /> Measured</button>}
        </div>
        <ol>{pages.map((s, i) => <li key={s.id}><button aria-current={s === page ? 'page' : undefined} onClick={() => setAt(i)}><strong>{s.id}</strong><span>{s.title}</span></button></li>)}</ol>
      </nav>
      <div className="docs-view" ref={box}>{page.draw()}</div>
      {/* Every sheet, one to a page, for printing. The Letter pages don't all turn the same way, so only the one on screen prints. */}
      <div className="docs-print" aria-hidden="true">{pages.filter((s) => (paper === 'letter' ? s === page : !only || s.room === only)).map((s) => <Fragment key={s.id}>{s.draw()}</Fragment>)}</div>
    </main>
  );
}
