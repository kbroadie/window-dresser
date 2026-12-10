import { Fragment, useMemo, useRef, useState, type ReactNode } from 'react';
import { download, Icon, IconButton, type IconName } from '../../components/ui';
import { NORTH } from '../../data/house';
import { coverOf, openingCategory, openingRooms } from '../../model/apply';
import { makeLookup } from '../../model/budget';
import { categoryDef, RAISED_BAR, WALL_AREA } from '../../model/categories';
import { ASSUMED, frame, JOIST, type Member, type V3 } from '../../model/framing';
import { nameOf, OPENING_NAMES } from '../../model/place';
import { cellsArea, ceilingAt, facesOf, floorCells, formatIn, isFlat, middleOf, openingTop, OUTSIDE, roomAt, shapeBox, wallBox, wallLine, type Face } from '../../model/structure';
import { corners, elevOf, frontOf, mountOf, roomOf, shapeOf, skylights, thingSize } from '../../model/things';
import type { Lookup, Opening, Option, Project, Room, Thing, Wall } from '../../model/types';
import { today } from '../../io/schema';
import { useStore } from '../../store';
import { EDITING } from '../../config';

/**
 * Interior design drawings, the way a designer hands them over: plans, schedules and an elevation of every wall,
 * laid out on 17 x 11 in. sheets. One unit is a 96th of an inch of paper, so at 1/8 in. = 1 ft. an inch of house is one unit.
 * On ARCH D (36 x 24 in.) the same drawings go up twice the size, so every scale doubles, and on Letter the floor plan
 * prints alone, without the title block or the tags.
 */

const W = 1632, H = 1056, M = 40, BLOCK = 250, AREA = { x0: M + 8, y0: M + 8, x1: W - M - BLOCK - 16, y1: H - M - 8 };
const INK = 'hsl(0, 0%, 12%)', THIN = 'hsl(0, 0%, 45%)', FAINT = 'hsl(0, 0%, 88%)', TAG = 'hsl(200, 60%, 30%)';
const ELECTRIC = new Set(['switch', 'outlet']), CEILING = (t: Thing) => mountOf(t) === 'ceiling';
const sqFt = (sqIn: number) => `${Math.round(sqIn / 144).toLocaleString()} sq ft`;

interface Ctx { p: Project; lookup: Lookup; tags: Map<string, string>; codes: Codes }
/** Scale in inches of paper to a foot of house on a 17 x 11 in. sheet, or null for none; fit when shrunk to fit. */
interface Sheet { id: string; title: string; scale: number | null; fit?: boolean; body: (c: Ctx) => ReactNode }
const FRACTIONS: Record<string, string> = { '0.125': '1/8', '0.1875': '3/16', '0.25': '1/4', '0.375': '3/8', '0.5': '1/2', '0.75': '3/4', '1': '1' };
const scaleText = (s: Sheet, k: number) => (s.scale === null ? 'None' : `${FRACTIONS[String(s.scale * k)] ?? (s.scale * k).toFixed(2)} in. = 1 ft.${s.fit ? ' (fit to sheet)' : ''}`);

/* ---------- Finish codes ---------- */

interface Code { code: string; kind: string; name: string; rooms: Set<string>; area: number }
type Codes = Map<string, Code>;

/** One code per finish in use, by kind: F for floors, W for walls, C for ceilings, B for base. */
function finishCodes(p: Project, lookup: Lookup): Codes {
  const out: Codes = new Map(), next: Record<string, number> = {};
  const add = (prefix: string, kind: string, id: string | null | undefined, room: Room, area: number, now: string) => {
    const key = `${prefix}:${id ?? `now-${now}`}`;
    let c = out.get(key);
    if (!c) { next[prefix] = (next[prefix] ?? 0) + 1; c = { code: `${prefix}${next[prefix]}`, kind, name: id ? lookup(id)?.name ?? 'Unknown product' : `As it is now${now ? `, ${now}` : ''}`, rooms: new Set(), area: 0 }; out.set(key, c); }
    c.rooms.add(room.name); c.area += area;
  };
  for (const r of p.rooms) {
    if (!r.shape.length || r.id === OUTSIDE) continue;
    const cells = cellsArea(floorCells(p, r));
    add('F', 'Floor', r.cover.floor?.optionId, r, cells, r.now.replace('-', ' '));
    if (!r.sky) add('C', 'Ceiling', r.cover.ceiling?.optionId, r, cells, 'painted');
    for (const f of facesOf(p, r.id)) add('W', 'Wall', coverOf(r, { kind: 'wall', room: r.id, face: f.id })?.optionId, r, f.area, 'painted');
    if (r.trimId) add('B', 'Base', r.trimId, r, 0, '');
  }
  return out;
}
const codeOf = (c: Codes, prefix: string, id: string | null | undefined, now: string) => c.get(`${prefix}:${id ?? `now-${now}`}`)?.code;

/** Numbers for doors and windows, and for what stands in the house, in the order they appear. */
function tagsFor(p: Project): Map<string, string> {
  const m = new Map<string, string>();
  let d = 0, w = 0, f = 0, e = 0, l = 0;
  for (const o of p.openings) m.set(o.id, o.kind === 'window' || o.kind === 'slider' ? `W${++w}` : `D${++d}`);
  for (const t of p.things) {
    if (t.category === WALL_AREA || t.category === RAISED_BAR) continue;
    m.set(t.id, ELECTRIC.has(shapeOf(t)) ? `E${++e}` : CEILING(t) ? `L${++l}` : `${++f}`);
  }
  return m;
}

/* ---------- Pieces of a drawing ---------- */

function bounds(p: Project) {
  const b = p.walls.map((w) => wallBox(w, p.walls));
  return { x0: Math.min(...b.map((q) => q.x0)), x1: Math.max(...b.map((q) => q.x1)), y0: Math.min(...b.map((q) => q.y0)), y1: Math.max(...b.map((q) => q.y1)) };
}

/** A dimension: a line with slashes at the ends and the length over it. */
function Dim({ a, b, at, flat, from, per = 1, ts = 1 }: { a: number; b: number; at: number; flat: boolean; /** Where the extension lines start. */ from?: number; /** Drawing units to an inch. */ per?: number; /** How much bigger to write the size. */ ts?: number }) {
  const P = (u: number, v: number): [number, number] => (flat ? [u, v] : [v, u]), mid = P((a + b) / 2, at - 4 * ts), [x1, y1] = P(a, at), [x2, y2] = P(b, at);
  return (
    <g stroke={INK} strokeWidth={0.6} fill="none">
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      {[a, b].map((u) => { const [x, y] = P(u, at), [ex, ey] = P(u, from ?? at); return <g key={u}><line x1={ex} y1={ey} x2={x} y2={y} stroke={THIN} strokeWidth={0.4} /><line x1={x - 3} y1={y + 3} x2={x + 3} y2={y - 3} strokeWidth={1.2} /></g>; })}
      <text x={mid[0]} y={mid[1]} fontSize={9 * ts} textAnchor="middle" fill={INK} stroke="none" transform={flat ? undefined : `rotate(-90 ${mid[0]} ${mid[1]})`}>{formatIn(Math.abs(b - a) / per)}</text>
    </g>
  );
}

function Tag({ x, y, text, round = true }: { x: number; y: number; text: string; round?: boolean }) {
  const r = Math.max(6, text.length * 3 + 2);
  return <g>{round ? <circle cx={x} cy={y} r={r} fill="hsl(0, 0%, 100%)" stroke={TAG} strokeWidth={0.8} /> : <rect x={x - r} y={y - 6} width={r * 2} height={12} fill="hsl(0, 0%, 100%)" stroke={TAG} strokeWidth={0.8} />}<text x={x} y={y + 3} fontSize={8} textAnchor="middle" fill={TAG}>{text}</text></g>;
}

/** A door, window or opening in plan: the wall cut away, then what fills it. */
function OpeningPlan({ o, p, tag }: { o: Opening; p: Project; tag?: string }) {
  const w = p.walls.find((x) => x.id === o.wall);
  if (!w) return null;
  const flat = isFlat(w), line = wallLine(w), t = w.t, P = (u: number, v: number): [number, number] => (flat ? [u, line + v] : [line + v, u]);
  const box = (u0: number, u1: number, v0: number, v1: number, fill: string, stroke = 'none', sw = 0.6) => { const [x0, y0] = P(u0, v0), [x1, y1] = P(u1, v1); return <rect key={`${u0} ${v0} ${u1} ${v1}`} x={Math.min(x0, x1)} y={Math.min(y0, y1)} width={Math.abs(x1 - x0)} height={Math.abs(y1 - y0)} fill={fill} stroke={stroke} strokeWidth={sw} />; };
  const a = o.at, b = o.at + o.w, parts: ReactNode[] = [box(a, b, -t / 2 - 0.2, t / 2 + 0.2, 'hsl(0, 0%, 100%)')];
  if (o.kind === 'door') for (const end of o.opens === 'pair' ? (['lo', 'hi'] as const) : [o.hinge ?? 'lo']) {
    // A pair of doors swings from both ends.
    const lw = o.opens === 'pair' ? o.w / 2 : o.w, lo = end !== 'hi', hinge = lo ? a : b, dir = lo ? 1 : -1, s = o.swing === '+' ? 1 : -1, face = s * t / 2;
    const [hx, hy] = P(hinge, face), [ox, oy] = P(hinge, face + s * lw), [cx, cy] = P(hinge + dir * lw, face), sweep = (dir * s > 0) === flat ? 1 : 0;
    parts.push(<line key={`l${end}`} x1={hx} y1={hy} x2={ox} y2={oy} stroke={INK} strokeWidth={1.2} />, <path key={`a${end}`} d={`M ${cx} ${cy} A ${lw} ${lw} 0 0 ${sweep} ${ox} ${oy}`} fill="none" stroke={THIN} strokeWidth={0.5} />);
  } else if (o.kind === 'window') {
    parts.push(box(a, b, -t / 2, t / 2, 'none', INK, 0.5), box(a, b, -0.8, 0.8, 'none', INK, 0.5));
  } else if (o.kind === 'slider' || o.kind === 'closet') {
    parts.push(box(a, (a + b) / 2 + 1, -1.6, 0, 'none', INK, 0.7), box((a + b) / 2 - 1, b, 0, 1.6, 'none', INK, 0.7));
  } else if (o.kind === 'garage') {
    const [x0, y0] = P(a, 0), [x1, y1] = P(b, 0);
    parts.push(<line key="g" x1={x0} y1={y0} x2={x1} y2={y1} stroke={INK} strokeWidth={0.6} strokeDasharray="6 4" />);
  }
  if (tag) { const s = o.kind === 'window' ? -1 : o.swing === '+' ? -1 : 1, [x, y] = P((a + b) / 2, s * (t / 2 + 10)); parts.push(<Tag key="t" x={x} y={y} text={tag} round={false} />); }
  return <g>{parts}</g>;
}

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

function ThingPlan({ t, lookup, tag }: { t: Thing; lookup: Lookup; tag?: string }) {
  const c = corners(t, lookup), [x, y] = [c.reduce((s, q) => s + q[0], 0) / 4, c.reduce((s, q) => s + q[1], 0) / 4];
  return <g><polygon points={c.map((q) => q.join(',')).join(' ')} fill="hsla(200, 30%, 90%, 0.6)" stroke={INK} strokeWidth={0.6} />{tag && <Tag x={x} y={y} text={tag} />}</g>;
}

/** Ceiling lights, fans, switches and outlets by their usual symbols. */
function Fixture({ t, lookup, tag }: { t: Thing; lookup: Lookup; tag?: string }) {
  const c = corners(t, lookup), x = c.reduce((s, q) => s + q[0], 0) / 4, y = c.reduce((s, q) => s + q[1], 0) / 4, shape = shapeOf(t), s = thingSize(t, lookup(t.optionId));
  if (shape === 'switch') return <text x={x} y={y + 4} fontSize={11} fontWeight={700} textAnchor="middle" fill={INK}>S</text>;
  if (shape === 'outlet') return <g><circle cx={x} cy={y} r={4} fill="none" stroke={INK} strokeWidth={0.7} /><line x1={x - 2} y1={y - 6} x2={x - 2} y2={y + 6} stroke={INK} strokeWidth={0.7} /><line x1={x + 2} y1={y - 6} x2={x + 2} y2={y + 6} stroke={INK} strokeWidth={0.7} /></g>;
  const r = Math.max(5, Math.min(s.w, s.d) / 2);
  return <g>{shape === 'fan' ? <><circle cx={x} cy={y} r={r} fill="none" stroke={INK} strokeWidth={0.6} strokeDasharray="4 3" /><circle cx={x} cy={y} r={4} fill={INK} /></> : shape === 'skylight' || shape === 'vent' ? <polygon points={c.map((q) => q.join(',')).join(' ')} fill="none" stroke={INK} strokeWidth={0.7} /> : <><circle cx={x} cy={y} r={Math.min(r, 9)} fill="none" stroke={INK} strokeWidth={0.8} /><line x1={x - 6} y1={y - 6} x2={x + 6} y2={y + 6} stroke={INK} strokeWidth={0.6} /><line x1={x + 6} y1={y - 6} x2={x - 6} y2={y + 6} stroke={INK} strokeWidth={0.6} /></>}{tag && <Tag x={x + r + 8} y={y - r - 4} text={tag} />}</g>;
}

/* ---------- Tables ---------- */

type Col = { name: string; w: number };
function Table({ x, y, title, cols, rows }: { x: number; y: number; title: string; cols: Col[]; rows: string[][] }) {
  const rh = 16, width = cols.reduce((s, c) => s + c.w, 0);
  let cx = x;
  const starts = cols.map((c) => { const at = cx; cx += c.w; return at; });
  return (
    <g fontFamily="Helvetica, Arial, sans-serif" fontSize={9} fill={INK}>
      <text x={x} y={y - 8} fontSize={12} fontWeight={700}>{title.toUpperCase()}</text>
      <rect x={x} y={y} width={width} height={rh} fill={FAINT} />
      {cols.map((c, i) => <text key={c.name} x={starts[i] + 4} y={y + 11} fontWeight={700}>{c.name}</text>)}
      {rows.map((r, j) => <g key={j}>{j % 2 ? <rect x={x} y={y + rh * (j + 1)} width={width} height={rh} fill="hsl(0, 0%, 97%)" /> : null}{r.map((cell, i) => <text key={i} x={starts[i] + 4} y={y + rh * (j + 2) - 5}>{clip(cell, cols[i].w)}</text>)}</g>)}
      <rect x={x} y={y} width={width} height={rh * (rows.length + 1)} fill="none" stroke={INK} strokeWidth={0.6} />
    </g>
  );
}
const clip = (s: string, w: number) => { const n = Math.floor((w - 8) / 4.9); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
/** Rows that fit in one column of a sheet. */
const ROWS = Math.floor((AREA.y1 - AREA.y0 - 60) / 16) - 1;

/* ---------- Elevations ---------- */

interface Elev { face: Face; n: number; len: number; high: number }
function ElevationOf({ p, lookup, tags, codes, room, face, n, x, y, k }: Ctx & { room: Room; face: Face; n: number; x: number; y: number; k: number }) {
  const flat = isFlat(face.wall), s = flat ? (face.side === '-' ? -1 : 1) : face.side === '-' ? 1 : -1;
  const strips = face.strips.map((q) => ({ ...q, t0: q.h0 > 0 ? Math.min(q.t0, q.h0) : q.t0, t1: q.h1 > 0 ? Math.min(q.t1, q.h1) : q.t1 })).filter((q) => q.t0 > q.b0 + 1 || q.t1 > q.b1 + 1);
  const cs = strips.flatMap((q) => [q.c0, q.c1]), u0 = Math.min(...cs.map((c) => s * c)), top = Math.max(...strips.flatMap((q) => [q.t0, q.t1]));
  const U = (c: number) => (s * c - u0) * k, V = (z: number) => (top - z) * k;
  const into = flat ? { x: 0, y: face.side === '-' ? 1 : -1 } : { x: face.side === '-' ? 1 : -1, y: 0 };
  const opens = p.openings.filter((o) => o.wall === face.wall.id && o.at < Math.max(...cs) && o.at + o.w > Math.min(...cs));
  const things = p.things.filter((t) => {
    if (CEILING(t) || t.category === WALL_AREA) return false;
    const c = corners(t, lookup), f = frontOf(t.rot), across = (q: [number, number]) => (flat ? q[1] : q[0]) - face.at, along = (q: [number, number]) => (flat ? q[0] : q[1]);
    return Math.abs(across(c[0])) < 4 && Math.abs(across(c[1])) < 4 && f.x * into.x + f.y * into.y < -0.5 && along(c[0]) > Math.min(...cs) - 1 && along(c[1]) < Math.max(...cs) + 1 && roomOf(p, t, lookup) === room.id;
  });
  const len = (Math.max(...cs.map((c) => s * c)) - u0) * k, cover = coverOf(room, { kind: 'wall', room: room.id, face: face.id })?.optionId, code = codeOf(codes, 'W', cover, 'painted');
  return (
    <g transform={`translate(${x} ${y})`} fontFamily="Helvetica, Arial, sans-serif">
      {strips.map((q, i) => <polygon key={i} points={[[U(q.c0), V(q.b0)], [U(q.c1), V(q.b1)], [U(q.c1), V(q.t1)], [U(q.c0), V(q.t0)]].map((v) => v.join(',')).join(' ')} fill="hsl(0, 0%, 100%)" stroke={INK} strokeWidth={1} />)}
      {opens.map((o) => {
        const a = U(o.at), b = U(o.at + o.w), t0 = V(openingTop(o, face.wall, p.roof, o.at)), t1 = V(openingTop(o, face.wall, p.roof, o.at + o.w)), bot = V(o.sill), l = Math.min(a, b), r = Math.max(a, b);
        return <g key={o.id}><polygon points={`${a},${bot} ${b},${bot} ${b},${t1} ${a},${t0}`} fill={o.kind === 'window' || o.kind === 'slider' ? 'hsl(200, 40%, 94%)' : 'hsl(0, 0%, 96%)'} stroke={INK} strokeWidth={0.7} />{tags.get(o.id) && <Tag x={(l + r) / 2} y={bot - 12} text={tags.get(o.id)!} round={false} />}</g>;
      })}
      {things.map((t) => {
        const c = corners(t, lookup), a = U(flat ? c[0][0] : c[0][1]), b = U(flat ? c[1][0] : c[1][1]), z = thingSize(t, lookup(t.optionId)), e = elevOf(p, t, z);
        return <g key={t.id}><rect x={Math.min(a, b)} y={V(e + z.h)} width={Math.abs(b - a)} height={z.h * k} fill="hsla(200, 30%, 90%, 0.7)" stroke={INK} strokeWidth={0.6} />{tags.get(t.id) && <Tag x={(a + b) / 2} y={V(e + z.h / 2)} text={tags.get(t.id)!} />}</g>;
      })}
      <line x1={-6} y1={V(0)} x2={len + 6} y2={V(0)} stroke={INK} strokeWidth={1.4} />
      <Dim a={0} b={len} at={V(0) + 18} flat from={V(0) + 2} per={k} />
      <Dim a={V(top)} b={V(0)} at={len + 16} flat={false} from={len + 2} per={k} />
      <text x={0} y={V(0) + 40} fontSize={11} fontWeight={700} fill={INK}>{`${n}  ${room.name.toUpperCase()}, WALL ${n}`}</text>
      <text x={0} y={V(0) + 52} fontSize={8.5} fill={INK}>{`${code ? `${code}: ` : ''}${cover ? lookup(cover)?.name ?? '' : 'As it is now, painted'} · ${sqFt(face.area)}`}</text>
    </g>
  );
}

/** A small plan of the room with each wall numbered where it is drawn. */
function KeyPlan({ room, faces, x, y, size }: { room: Room; faces: Face[]; x: number; y: number; size: number }) {
  const b = shapeBox(room.shape), k = size / Math.max(b.x1 - b.x0, b.y1 - b.y0);
  return (
    <g transform={`translate(${x} ${y}) scale(${k}) translate(${-b.x0} ${-b.y0})`} fontFamily="Helvetica, Arial, sans-serif">
      <polygon points={room.shape.map((q) => q.join(',')).join(' ')} fill="hsl(0, 0%, 97%)" stroke={INK} strokeWidth={2 / k} />
      {faces.map((f, i) => {
        const cs = f.strips.flatMap((q) => [q.c0, q.c1]), mid = (Math.min(...cs) + Math.max(...cs)) / 2, flat = isFlat(f.wall), into = (f.side === '-' ? -1 : 1) * 14 / k;
        const [cx, cy] = flat ? [mid, f.at + into] : [f.at + into, mid];
        return <g key={f.id}><circle cx={cx} cy={cy} r={8 / k} fill="hsl(0, 0%, 100%)" stroke={TAG} strokeWidth={1 / k} /><text x={cx} y={cy + 3.5 / k} fontSize={10 / k} textAnchor="middle" fill={TAG}>{i + 1}</text></g>;
      })}
      <text x={b.x0} y={b.y0 - 10 / k} fontSize={11 / k} fontWeight={700}>KEY PLAN</text>
    </g>
  );
}

/** Lay out a room's walls in rows, as big as they fit up to 1/4 in. = 1 ft. */
function elevationSheets(p: Project): Sheet[] {
  const out: Sheet[] = [];
  let n = 201;
  for (const room of p.rooms) {
    if (!room.shape.length || room.id === OUTSIDE || room.sky) continue;
    const faces = facesOf(p, room.id).filter((f) => f.area > 144 * 2);
    if (!faces.length) continue;
    const els: Elev[] = faces.map((face, i) => { const cs = face.strips.flatMap((q) => [q.c0, q.c1]); return { face, n: i + 1, len: Math.max(...cs) - Math.min(...cs), high: Math.max(...face.strips.flatMap((q) => [q.h0 > 0 ? Math.min(q.t0, q.h0) : q.t0, q.h1 > 0 ? Math.min(q.t1, q.h1) : q.t1])) }; });
    const left = AREA.x0 + 150, width = AREA.x1 - left, gap = 70;
    /** The biggest scale where every wall fits, laid in rows. */
    const fits = (k: number) => { let x = 0, y = 0, row = 0; for (const e of els) { const w = Math.max(e.len * k, 170) + gap; if (x + w > width && x) { y += row + gap + 30; x = 0; row = 0; } x += w; row = Math.max(row, e.high * k); } return y + row + 60 <= AREA.y1 - AREA.y0; };
    let k = 2;
    while (k > 0.5 && !fits(k)) k -= 0.1;
    out.push({
      id: `A-${n++}`, title: `${room.name} elevations`, scale: k >= 2 ? 0.25 : (k / 2) * 0.25, fit: k < 2,
      body: (c) => {
        let x = 0, y = 0, row = 0;
        const placed = els.map((e) => { const w = Math.max(e.len * k, 170) + gap; if (x + w > width && x) { y += row + gap + 30; x = 0; row = 0; } const at = { e, x: left + x, y: AREA.y0 + 20 + y }; x += w; row = Math.max(row, e.high * k); return at; });
        return <>{placed.map(({ e, x, y }) => <ElevationOf key={e.face.id} {...c} room={room} face={e.face} n={e.n} x={x} y={y} k={k} />)}<KeyPlan room={room} faces={faces} x={AREA.x0} y={AREA.y0 + 30} size={120} /></>;
      },
    });
  }
  return out;
}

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

const wrap = (text: string, n: number) => text.split(' ').reduce<string[]>((lines, word) => { const last = lines[lines.length - 1]; if (last !== undefined && (last + ' ' + word).length <= n) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word); return lines; }, []);
function Notes({ x, y, title, notes, width = 64 }: { x: number; y: number; title: string; notes: string[]; width?: number }) {
  let line = 0;
  return (
    <g transform={`translate(${x} ${y})`} fontFamily="Helvetica, Arial, sans-serif" fontSize={9} fill={INK}>
      <text fontSize={11} fontWeight={700}>{title.toUpperCase()}</text>
      {notes.map((n, i) => { const lines = wrap(n, width), at = line; line += lines.length + 0.5; return <g key={i}>{lines.map((l, j) => <text key={j} x={j ? 14 : 0} y={18 + (at + j) * 12}>{j ? l : `${i + 1}.  ${l}`}</text>)}</g>; })}
    </g>
  );
}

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

function sheetsFor(p: Project, lookup: Lookup): Sheet[] {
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
    { id: 'A-102', title: 'Furniture and fixture plan', scale: 0.125, body: (c) => <PlanBase p={c.p} label={() => []}>{floorThings.map((t) => <ThingPlan key={t.id} t={t} lookup={c.lookup} tag={c.tags.get(t.id)} />)}</PlanBase> },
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
  return [...list, ...elevationSheets(p), ...tables, ...structureSheets(p, lookup)];
}

/* ---------- Paper ---------- */

/** How a sheet sits on its paper: its size, margins and title block in units, `t` for the title block's writing and `k` for the drawing. */
interface Layout { w: number; h: number; m: number; left: number; block: number; t: number; k: number }
const TABLOID: Layout = { w: W, h: H, m: M, left: M, block: BLOCK, t: 1, k: 1 };
/** 36 x 24 in., with the wider margin on the left for binding and the drawings twice the size. */
const ARCH_D: Layout = { w: 36 * 96, h: 24 * 96, m: 48, left: 144, block: 420, t: 1.75, k: 2 };

type PaperId = 'letter' | 'tabloid' | 'archd';
const PAPERS: { id: PaperId; icon: IconName; label: string }[] = [
  { id: 'letter', icon: 'letter', label: 'Letter, 8.5 x 11 in.: the floor plan alone, with its sizes and areas' },
  { id: 'tabloid', icon: 'tabloid', label: '17 x 11 in.: every sheet' },
  { id: 'archd', icon: 'archD', label: 'ARCH D, 24 x 36 in.: every sheet, twice the size' },
];
const PAPER_KEY = 'window-dresser:paper';
const savedPaper = (): PaperId => { try { const v = localStorage.getItem(PAPER_KEY); return PAPERS.some((q) => q.id === v) ? (v as PaperId) : 'tabloid'; } catch { return 'tabloid'; } };

/** The border and title block every sheet shares. */
function Frame({ sheet, n, of, layout = TABLOID, children }: { sheet: Sheet; n: number; of: number; layout?: Layout; children: ReactNode }) {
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
        <text x={X} y={bottom(100)} fontSize={14 * t} fontWeight={700}>{clip(sheet.title.toUpperCase(), block / t + 20)}</text>
        <text x={X} y={bottom(30)} fontSize={44 * t} fontWeight={700}>{sheet.id}</text>
        <text x={w - m - 16 * t} y={bottom(30)} fontSize={11 * t} textAnchor="end">{n} of {of}</text>
      </g>
      <g transform={`translate(${dx} ${dy}) scale(${k})`}>{children}</g>
    </svg>
  );
}

/** Letter in units, on its side when the house is wider than it is deep. */
const letterOf = (p: Project) => { const b = bounds(p), wide = b.x1 - b.x0 >= b.y1 - b.y0; return { w: (wide ? 11 : 8.5) * 96, h: (wide ? 8.5 : 11) * 96, wide }; };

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
  const project = useStore((s) => s.project), shared = useStore((s) => !!s.shared), [at, setAt] = useState(0), [paper, setPaper] = useState(savedPaper), box = useRef<HTMLDivElement>(null);
  const ctx = useMemo<Ctx>(() => { const lookup = makeLookup(project.catalog); return { p: project, lookup, tags: tagsFor(project), codes: finishCodes(project, lookup) }; }, [project]);
  const sheets = useMemo(() => sheetsFor(project, ctx.lookup), [project, ctx]);
  // What prints on the paper chosen: the floor plan alone on Letter, or every sheet in its frame.
  const pages = useMemo(() => paper === 'letter'
    ? [{ id: 'Plan', title: 'Floor plan', draw: () => <LetterPlan p={project} /> }]
    : sheets.map((s, i) => ({ id: s.id, title: s.title, draw: () => <Frame sheet={s} n={i + 1} of={sheets.length} layout={paper === 'archd' ? ARCH_D : TABLOID}>{s.body(ctx)}</Frame> })), [paper, sheets, project, ctx]);
  const page = pages[Math.min(at, pages.length - 1)], sheet = paper === 'letter' ? letterOf(project) : paper === 'archd' ? ARCH_D : TABLOID;
  const pick = (id: PaperId) => { setPaper(id); try { localStorage.setItem(PAPER_KEY, id); } catch { /* private mode */ } };
  const save = () => { const svg = box.current?.querySelector('svg'); if (svg) download(`${page.id} ${page.title}.svg`, `<?xml version="1.0" encoding="UTF-8"?>\n${svg.outerHTML}`, 'image/svg+xml'); };
  return (
    <main className="docs">
      {/* The paper the browser's print window starts on. */}
      <style>{`@media print { @page { size: ${sheet.w / 96}in ${sheet.h / 96}in; margin: 0; } }`}</style>
      <nav className="docs-list" aria-label="Sheets">
        <div className="docs-actions">
          <div className="docs-paper" role="group" aria-label="Paper">{PAPERS.map((q) => <IconButton key={q.id} icon={q.icon} label={q.label} size={22} pressed={paper === q.id} onClick={() => pick(q.id)} />)}</div>
          <button className="btn primary" onClick={() => print()}><Icon name="sheet" size={18} /> Print or save as PDF</button>
          <button className="btn" onClick={save}><Icon name="import" size={18} /> This sheet as SVG</button>
          {EDITING && !shared && <button className="btn" onClick={() => useStore.getState().open({ kind: 'measured' })}><Icon name="ruler" size={18} /> Measured</button>}
        </div>
        <ol>{pages.map((s, i) => <li key={s.id}><button aria-current={s === page ? 'page' : undefined} onClick={() => setAt(i)}><strong>{s.id}</strong><span>{s.title}</span></button></li>)}</ol>
      </nav>
      <div className="docs-view" ref={box}>{page.draw()}</div>
      {/* Every sheet, one to a page, for printing. */}
      <div className="docs-print" aria-hidden="true">{pages.map((s) => <Fragment key={s.id}>{s.draw()}</Fragment>)}</div>
    </main>
  );
}
