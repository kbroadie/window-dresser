import type { ReactNode } from 'react';
import { coverOf } from '../../model/apply';
import { RAISED_BAR, WALL_AREA } from '../../model/categories';
import { cellsArea, facesOf, floorCells, formatIn, isFlat, OUTSIDE, wallBox, wallLine } from '../../model/structure';
import { corners, mountOf, shapeOf, thingSize } from '../../model/things';
import { counterLines } from '../../model/counters';
import type { House, Lookup, Opening, Project, Room, Thing } from '../../model/types';

/** What every sheet of the drawings is made from: dimensions, tags, symbols, tables and notes. One unit is a 96th of an inch of paper. */

export const W = 1632, H = 1056, M = 40, BLOCK = 250, AREA = { x0: M + 8, y0: M + 8, x1: W - M - BLOCK - 16, y1: H - M - 8 };
export const INK = 'hsl(0, 0%, 12%)', THIN = 'hsl(0, 0%, 45%)', FAINT = 'hsl(0, 0%, 88%)', TAG = 'hsl(200, 60%, 30%)';
export const ELECTRIC = new Set(['switch', 'outlet']), CEILING = (t: Thing) => mountOf(t) === 'ceiling';
export const sqFt = (sqIn: number) => `${Math.round(sqIn / 144).toLocaleString()} sq ft`;

export interface Ctx { p: Project; lookup: Lookup; tags: Map<string, string>; codes: Codes }
/** Scale in inches of paper to a foot of house on a 17 x 11 in. sheet, or null for none; fit when shrunk to fit. */
export interface Sheet { id: string; title: string; scale: number | null; fit?: boolean; /** The one room it is about. */ room?: string; /** Goes in the title block, under the scale. */ aside?: (c: Ctx) => ReactNode; body: (c: Ctx) => ReactNode }
export const FRACTIONS: Record<string, string> = { '0.125': '1/8', '0.1875': '3/16', '0.25': '1/4', '0.375': '3/8', '0.5': '1/2', '0.75': '3/4', '1': '1', '1.5': '1 1/2', '2': '2' };
export const scaleText = (s: Sheet, k: number) => (s.scale === null ? 'None' : `${FRACTIONS[String(s.scale * k)] ?? (s.scale * k).toFixed(2)} in. = 1 ft.${s.fit ? ' (fit to sheet)' : ''}`);

/* ---------- Finish codes ---------- */

export interface Code { code: string; kind: string; name: string; rooms: Set<string>; area: number }
export type Codes = Map<string, Code>;

/** One code per finish in use, by kind: F for floors, W for walls, C for ceilings, B for base. */
export function finishCodes(p: Project, lookup: Lookup): Codes {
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
export const codeOf = (c: Codes, prefix: string, id: string | null | undefined, now: string) => c.get(`${prefix}:${id ?? `now-${now}`}`)?.code;

/** Numbers for doors and windows, and for what stands in the house, in the order they appear. */
export function tagsFor(p: Project): Map<string, string> {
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

export function bounds(p: Project) {
  const b = p.walls.map((w) => wallBox(w, p.walls));
  return { x0: Math.min(...b.map((q) => q.x0)), x1: Math.max(...b.map((q) => q.x1)), y0: Math.min(...b.map((q) => q.y0)), y1: Math.max(...b.map((q) => q.y1)) };
}

/** A dimension: a line with slashes at the ends and the length over it. */
export function Dim({ a, b, at, flat, from, per = 1, ts = 1 }: { a: number; b: number; at: number; flat: boolean; /** Where the extension lines start. */ from?: number; /** Drawing units to an inch. */ per?: number; /** How much bigger to write the size. */ ts?: number }) {
  const P = (u: number, v: number): [number, number] => (flat ? [u, v] : [v, u]), mid = P((a + b) / 2, at - 4 * ts), [x1, y1] = P(a, at), [x2, y2] = P(b, at);
  return (
    <g stroke={INK} strokeWidth={0.6} fill="none">
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      {[a, b].map((u) => { const [x, y] = P(u, at), [ex, ey] = P(u, from ?? at); return <g key={u}><line x1={ex} y1={ey} x2={x} y2={y} stroke={THIN} strokeWidth={0.4} /><line x1={x - 3} y1={y + 3} x2={x + 3} y2={y - 3} strokeWidth={1.2} /></g>; })}
      <text x={mid[0]} y={mid[1]} fontSize={9 * ts} textAnchor="middle" fill={INK} stroke="none" transform={flat ? undefined : `rotate(-90 ${mid[0]} ${mid[1]})`}>{formatIn(Math.abs(b - a) / per)}</text>
    </g>
  );
}

export function Tag({ x, y, text, round = true, s = 1 }: { x: number; y: number; text: string; round?: boolean; /** Drawing units to a unit of paper, for drawings that are scaled up. */ s?: number }) {
  const r = Math.max(6, text.length * 3 + 2);
  if (s !== 1) return <g transform={`translate(${x} ${y}) scale(${s})`}><Tag x={0} y={0} text={text} round={round} /></g>;
  return <g>{round ? <circle cx={x} cy={y} r={r} fill="hsl(0, 0%, 100%)" stroke={TAG} strokeWidth={0.8} /> : <rect x={x - r} y={y - 6} width={r * 2} height={12} fill="hsl(0, 0%, 100%)" stroke={TAG} strokeWidth={0.8} />}<text x={x} y={y + 3} fontSize={8} textAnchor="middle" fill={TAG}>{text}</text></g>;
}

/** A door, window or opening in plan: the wall cut away, then what fills it. */
export function OpeningPlan({ o, p, tag, s: u = 1 }: { o: Opening; p: Project; tag?: string; s?: number }) {
  const w = p.walls.find((x) => x.id === o.wall);
  if (!w) return null;
  const flat = isFlat(w), line = wallLine(w), t = w.t, P = (u: number, v: number): [number, number] => (flat ? [u, line + v] : [line + v, u]);
  const box = (u0: number, u1: number, v0: number, v1: number, fill: string, stroke = 'none', sw = 0.6) => { const [x0, y0] = P(u0, v0), [x1, y1] = P(u1, v1); return <rect key={`${u0} ${v0} ${u1} ${v1}`} x={Math.min(x0, x1)} y={Math.min(y0, y1)} width={Math.abs(x1 - x0)} height={Math.abs(y1 - y0)} fill={fill} stroke={stroke} strokeWidth={sw * u} />; };
  const a = o.at, b = o.at + o.w, parts: ReactNode[] = [box(a, b, -t / 2 - 0.2, t / 2 + 0.2, 'hsl(0, 0%, 100%)')];
  if (o.kind === 'door') for (const end of o.opens === 'pair' ? (['lo', 'hi'] as const) : [o.hinge ?? 'lo']) {
    // A pair of doors swings from both ends.
    const lw = o.opens === 'pair' ? o.w / 2 : o.w, lo = end !== 'hi', hinge = lo ? a : b, dir = lo ? 1 : -1, s = o.swing === '+' ? 1 : -1, face = s * t / 2;
    const [hx, hy] = P(hinge, face), [ox, oy] = P(hinge, face + s * lw), [cx, cy] = P(hinge + dir * lw, face), sweep = (dir * s > 0) === flat ? 1 : 0;
    parts.push(<line key={`l${end}`} x1={hx} y1={hy} x2={ox} y2={oy} stroke={INK} strokeWidth={1.2 * u} />, <path key={`a${end}`} d={`M ${cx} ${cy} A ${lw} ${lw} 0 0 ${sweep} ${ox} ${oy}`} fill="none" stroke={THIN} strokeWidth={0.5 * u} />);
  } else if (o.kind === 'window') {
    parts.push(box(a, b, -t / 2, t / 2, 'none', INK, 0.5), box(a, b, -0.8, 0.8, 'none', INK, 0.5));
  } else if (o.kind === 'slider' || o.kind === 'closet') {
    parts.push(box(a, (a + b) / 2 + 1, -1.6, 0, 'none', INK, 0.7), box((a + b) / 2 - 1, b, 0, 1.6, 'none', INK, 0.7));
  } else if (o.kind === 'garage') {
    const [x0, y0] = P(a, 0), [x1, y1] = P(b, 0);
    parts.push(<line key="g" x1={x0} y1={y0} x2={x1} y2={y1} stroke={INK} strokeWidth={0.6 * u} strokeDasharray={`${6 * u} ${4 * u}`} />);
  }
  if (tag) { const s = o.kind === 'window' ? -1 : o.swing === '+' ? -1 : 1, [x, y] = P((a + b) / 2, s * (t / 2 + 10 * u)); parts.push(<Tag key="t" x={x} y={y} text={tag} round={false} s={u} />); }
  return <g>{parts}</g>;
}

export function ThingPlan({ t, lookup, tag, h }: { t: Thing; lookup: Lookup; tag?: string; h?: House }) {
  const c = corners(t, lookup), [x, y] = [c.reduce((s, q) => s + q[0], 0) / 4, c.reduce((s, q) => s + q[1], 0) / 4];
  return <g><polygon points={c.map((q) => q.join(',')).join(' ')} fill="hsla(200, 30%, 90%, 0.6)" stroke={INK} strokeWidth={0.6} /><CounterEdge t={t} lookup={lookup} h={h} />{tag && <Tag x={x} y={y} text={tag} />}</g>;
}
/** Where a counter hangs past its cabinet. */
/** A counter's edge, where it isn't the cabinet's. Counters that run into each other are one surface, outlined once. */
export function CounterEdge({ t, lookup, s = 1, h }: { t: Thing; lookup: Lookup; s?: number; h?: House }) {
  const lines = counterLines(h ?? { things: [t] } as House, t, lookup);
  return lines.length ? <g>{lines.map(([a, b], i) => <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={INK} strokeWidth={0.6 * s} />)}</g> : null;
}

/** Ceiling lights, fans, switches and outlets by their usual symbols. */
export function Fixture({ t, lookup, tag }: { t: Thing; lookup: Lookup; tag?: string }) {
  const c = corners(t, lookup), x = c.reduce((s, q) => s + q[0], 0) / 4, y = c.reduce((s, q) => s + q[1], 0) / 4, shape = shapeOf(t), s = thingSize(t, lookup(t.optionId));
  if (shape === 'switch') return <text x={x} y={y + 4} fontSize={11} fontWeight={700} textAnchor="middle" fill={INK}>S</text>;
  if (shape === 'outlet') return <g><circle cx={x} cy={y} r={4} fill="none" stroke={INK} strokeWidth={0.7} /><line x1={x - 2} y1={y - 6} x2={x - 2} y2={y + 6} stroke={INK} strokeWidth={0.7} /><line x1={x + 2} y1={y - 6} x2={x + 2} y2={y + 6} stroke={INK} strokeWidth={0.7} /></g>;
  const r = Math.max(5, Math.min(s.w, s.d) / 2);
  return <g>{shape === 'fan' ? <><circle cx={x} cy={y} r={r} fill="none" stroke={INK} strokeWidth={0.6} strokeDasharray="4 3" /><circle cx={x} cy={y} r={4} fill={INK} /></> : shape === 'skylight' || shape === 'vent' ? <polygon points={c.map((q) => q.join(',')).join(' ')} fill="none" stroke={INK} strokeWidth={0.7} /> : <><circle cx={x} cy={y} r={Math.min(r, 9)} fill="none" stroke={INK} strokeWidth={0.8} /><line x1={x - 6} y1={y - 6} x2={x + 6} y2={y + 6} stroke={INK} strokeWidth={0.6} /><line x1={x + 6} y1={y - 6} x2={x - 6} y2={y + 6} stroke={INK} strokeWidth={0.6} /></>}{tag && <Tag x={x + r + 8} y={y - r - 4} text={tag} />}</g>;
}

/* ---------- Tables ---------- */

export type Col = { name: string; w: number };
export function Table({ x, y, title, cols, rows }: { x: number; y: number; title: string; cols: Col[]; rows: string[][] }) {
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
/** About how wide writing is at size 9. Spaces, fractions and the thin letters take half as much. */
const widthOf = (s: string) => [...s].reduce((n, c) => n + (/[ "'/.,:;()|ijlft-]/.test(c) ? 2.9 : /[A-Z×@%]/.test(c) ? 6.4 : 5), 0);
export const clip = (s: string, w: number) => { if (widthOf(s) <= w - 6) return s; let n = s.length; while (n > 1 && widthOf(s.slice(0, n)) + 9 > w - 6) n--; return `${s.slice(0, n).trimEnd()}…`; };
/** Rows that fit in one column of a sheet. */
export const ROWS = Math.floor((AREA.y1 - AREA.y0 - 60) / 16) - 1;

export const wrap = (text: string, n: number) => text.split(' ').reduce<string[]>((lines, word) => { const last = lines[lines.length - 1]; if (last !== undefined && (last + ' ' + word).length <= n) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word); return lines; }, []);
export function Notes({ x, y, title, notes, width = 64 }: { x: number; y: number; title: string; notes: string[]; width?: number }) {
  let line = 0;
  return (
    <g transform={`translate(${x} ${y})`} fontFamily="Helvetica, Arial, sans-serif" fontSize={9} fill={INK}>
      <text fontSize={11} fontWeight={700}>{title.toUpperCase()}</text>
      {notes.map((n, i) => { const lines = wrap(n, width), at = line; line += lines.length + 0.5; return <g key={i}>{lines.map((l, j) => <text key={j} x={j ? 14 : 0} y={18 + (at + j) * 12}>{j ? l : `${i + 1}.  ${l}`}</text>)}</g>; })}
    </g>
  );
}
