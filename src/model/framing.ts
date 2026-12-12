import { ROOFS } from '../data/house';
import { isFlat, isWay, roofAt, wallLine, wallSpan, type Box } from './structure';
import type { House, Opening, Wall } from './types';

/**
 * How the house is built, worked out from the plan the usual way for a house of its time. None of it has been opened up and checked.
 * Concrete slab on the ground, thicker under the outside walls. 2x4 stud walls at 16 in. with two top plates, plaster inside and stucco outside.
 * The pipes between the baths run in a wall of two rows of studs. The front window wall is posts and a beam, and the block walls are block.
 * 2x10 roof joists at 24 in. run front to back, each one level, resting on the long walls, whose tops follow the butterfly slope.
 * x and y are the plan, z is up from the floor, all in inches.
 */

export type Kind = 'slab' | 'footing' | 'curb' | 'plate' | 'sill-plate' | 'stud' | 'king' | 'jack' | 'cripple' | 'header' | 'sill' | 'blocking'
  | 'post' | 'beam' | 'cmu' | 'lintel' | 'joist' | 'rim' | 'outlooker' | 'ceiling-joist' | 'trimmer';

export type V3 = [number, number, number];

/** A piece of the structure. Upright ones go from a to b and are s[0] along x and s[1] along y. The rest run from a to b along their bottom middle, s[0] across and s[1] deep. */
export interface Member { kind: Kind; a: V3; b: V3; s: [number, number]; up?: boolean; wall?: string; label?: string }

export const STUD = { w: 1.5, d: 3.5, oc: 16 };
export const JOIST = { w: 1.5, d: 9.25, oc: 24, name: '2x10' };
/** Plaster under the roof joists. */
export const CEILING = 0.75;
const PLATE = 1.5, POST = 3.5, BEAM = 7.25, CMU_TOP = 82, SLAB = 4, FOOTING = { w: 12, d: 12 };

/** What every guess rests on, for the drawings. */
export const ASSUMED = [
  'Built the usual way for a house of its time. Nothing here has been opened up and checked.',
  'Floor: 4 in. concrete slab on the ground, 12 x 12 in. thicker edge under the outside walls.',
  'Walls: 2x4 studs at 16 in. on center, a treated plate on the slab and two plates on top. Plaster inside, stucco outside.',
  'Between the baths: two rows of 2x4 studs with room for the pipes, which is why that wall is 10.75 in.',
  'Openings: two studs each side (one full height, one under the header) and a header sized by its width.',
  'Front window wall: 4x4 posts between the windows and a 4x8 beam on top, on a low concrete curb.',
  'Block walls: 8 in. concrete block. The front block stops at 82 in., with posts and a beam above it.',
  `Roof: ${JOIST.name} joists at ${JOIST.oc} in. on center running front to back, each level, on the long walls, whose top plates follow the roof. They reach out over the back eave and the porch. Ladders form the end overhangs.`,
  'Lowered ceilings over the hall and closets: 2x4 joists at 16 in.',
  'Garage and laundry roof: 2x6 joists at 24 in. The ceilings drawn there leave too little room for a roof, so one of the two is off.',
];

const span = (w: Wall): [number, number] => { const [a, b] = wallSpan(w); return [Math.min(a, b), Math.max(a, b)]; };
/** Block was measured at 7.25 in. Anything else near that, like the walls between the baths and between the closets, is studs. */
const block = (w: Wall) => Math.abs(w.t - 7.25) < 0.1;
const posts = (w: Wall) => w.t < 5;
/** How deep a header has to be for an opening this wide. */
export const headerDepth = (width: number) => (width <= 38 ? 5.5 : width <= 62 ? 7.25 : width <= 86 ? 9.25 : 11.25);
const lumber = (d: number) => ({ 3.5: '2x4', 5.5: '2x6', 7.25: '2x8', 9.25: '2x10', 11.25: '2x12' })[d] ?? `${d} in.`;

/** Where a wall's framing starts and stops. At a corner the wall running along x carries on to the outside and the other stops against it; a wall that runs into the side of another stops at its face. */
export function wallEnds(w: Wall, all: Wall[]): [number, number] {
  const flat = isFlat(w), line = wallLine(w), [lo, hi] = span(w);
  const end = (at: number, dir: -1 | 1) => {
    const o = all.filter((q) => q !== w && isFlat(q) !== flat && Math.abs(wallLine(q) - at) <= 1 && line >= span(q)[0] - 1 && line <= span(q)[1] + 1).sort((p, q) => q.t - p.t)[0];
    if (!o) return at;
    const [a, b] = span(o), corner = Math.abs(a - line) <= 1 || Math.abs(b - line) <= 1;
    return wallLine(o) + (corner && flat ? dir : -dir) * (o.t / 2);
  };
  return [end(lo, -1), end(hi, 1)];
}

/** Where the framing of a wall stops at the top. */
export function wallTop(h: House, w: Wall, c: number) { return w.h ?? roofAt(h.roof, isFlat(w) ? c : wallLine(w)) + CEILING; }

/** Rows of studs across the wall, from its middle. */
const rows = (w: Wall) => (w.t >= 9 ? [-(w.t / 2 - 2.5), w.t / 2 - 2.5] : [0]);

export function frame(h: House, holes: Box[] = []): Member[] {
  const out: Member[] = [];
  for (const w of h.walls) out.push(...frameWall(h, w));
  out.push(...frameRoof(h, holes), ...frameLow(h), ...frameSlab(h));
  return out;
}

/* ---------- Walls ---------- */

function frameWall(h: House, w: Wall): Member[] {
  const flat = isFlat(w), line = wallLine(w), [lo, hi] = wallEnds(w, h.walls), out: Member[] = [];
  const top = (c: number) => wallTop(h, w, c);
  /** Along the wall and across it to the plan. */
  const P = (c: number, n: number, z: number): V3 => (flat ? [c, line + n, z] : [line + n, c, z]);
  const run = (kind: Kind, c0: number, c1: number, z0: number | ((c: number) => number), deep: number, n = 0, across = STUD.d, label?: string) => {
    if (c1 - c0 < 0.25) return;
    const z = typeof z0 === 'number' ? () => z0 : z0;
    // Under the low point of the roof a raked piece bends, so it is two pieces.
    const cuts = typeof z0 === 'number' || !flat || w.h !== undefined || !(c0 < h.roof.x && c1 > h.roof.x) ? [c0, c1] : [c0, h.roof.x, c1];
    for (let i = 0; i + 1 < cuts.length; i++) out.push({ kind, a: P(cuts[i], n, z(cuts[i])), b: P(cuts[i + 1], n, z(cuts[i + 1])), s: [across, deep], wall: w.id, ...(label ? { label } : {}) });
  };
  const upright = (kind: Kind, c: number, z0: number, z1: number, n = 0, along = STUD.w, across = STUD.d) => {
    if (z1 - z0 < 0.25) return;
    out.push({ kind, a: P(c, n, z0), b: P(c, n, z1), s: flat ? [along, across] : [across, along], up: true, wall: w.id });
  };
  const own = h.openings.filter((o) => o.wall === w.id).sort((a, b) => a.at - b.at);

  if (block(w)) {
    const cmuTop = w.h ?? CMU_TOP, solid = own.filter((o) => !o.sloped);
    let from = lo;
    for (const o of solid) {
      run('cmu', from, o.at, 0, cmuTop, 0, w.t);
      if (o.sill > 0) run('cmu', o.at, o.at + o.w, 0, o.sill, 0, w.t);
      const head = o.sill + o.h;
      if (head < cmuTop) { run('lintel', o.at - 8, o.at + o.w + 8, head, Math.min(8, cmuTop - head), 0, w.t, '8 in. block lintel'); run('cmu', o.at, o.at + o.w, head + 8, Math.max(0, cmuTop - head - 8), 0, w.t); }
      from = o.at + o.w;
    }
    run('cmu', from, hi, 0, cmuTop, 0, w.t);
    // Above the block, the window framing carries on to the roof, set back to the inside.
    if (w.h === undefined) postWall(h, w, lo, hi, cmuTop, own.filter((o) => o.sloped), out, P, w.t / 2 - 3 - 4.25 / 2);
    return out;
  }
  if (posts(w)) { postWall(h, w, lo, hi, 0, own, out, P, 0); return out; }

  const tall = (w.h ?? 99) >= 60, ways = own.filter((o) => isWay(o)), framed = own.filter((o) => !o.sloped);
  /** The rough opening, a little bigger than the door or window, for its frame and shims. */
  const rough = (o: Opening) => ({ e0: o.at - 1, e1: o.at + o.w + 1, head: o.sill + o.h + (o.kind === 'cased' ? 0.75 : 1), sill: o.sill > 0 ? o.sill - 1 : 0 });
  for (const n of rows(w)) {
    // A treated plate on the slab, cut out at doorways.
    let from = lo;
    for (const o of ways) { const r = rough(o); run('sill-plate', from, r.e0, 0, PLATE, n); from = Math.max(from, r.e1); }
    run('sill-plate', from, hi, 0, PLATE, n);
    run('plate', lo, hi, (c) => top(c) - PLATE * (tall ? 2 : 1), PLATE, n);
    if (tall) run('plate', lo, hi, (c) => top(c) - PLATE, PLATE, n);
    const plates = PLATE * (tall ? 3 : 2), studTop = (c: number) => top(c) - plates + PLATE;

    // Studs on 16 in. centers from the start, and one at the end.
    const layout: number[] = [lo + STUD.w / 2];
    for (let c = lo + STUD.oc; c < hi - STUD.w; c += STUD.oc) layout.push(c);
    layout.push(hi - STUD.w / 2);
    // Backing where another wall runs into this one, so its plaster has something to hold onto.
    const backing: number[] = [];
    for (const o of h.walls) {
      if (o === w || isFlat(o) === flat || (o.h !== undefined && o.h < 60 && tall)) continue;
      const [a, b] = span(o), near = Math.min(Math.abs(a - line), Math.abs(b - line)), at = wallLine(o);
      if (near > w.t / 2 + 1 || at <= lo + 3 || at >= hi - 3) continue;
      const half = o.t >= 9 ? o.t / 2 - 1 : STUD.d / 2;
      backing.push(at - half - STUD.w / 2, at + half + STUD.w / 2);
    }
    const holes = framed.map(rough);
    const clear = (c: number) => !holes.some((r) => c > r.e0 - STUD.w * 2 - 0.5 && c < r.e1 + STUD.w * 2 + 0.5);
    const placed: number[] = [];
    // The 16 in. layout first, then backing where it doesn't land on a stud already.
    const ends = [layout[0], layout[layout.length - 1]];
    for (const c of [...ends, ...layout, ...backing]) {
      if ((!ends.includes(c) && !clear(c)) || c < lo || c > hi || placed.some((q) => Math.abs(q - c) < STUD.w)) continue;
      placed.push(c);
      upright(backing.includes(c) ? 'blocking' : 'stud', c, PLATE, studTop(c), n);
    }
    for (const r of holes) {
      const width = r.e1 - r.e0, deep = headerDepth(width), plateBottom = Math.min(studTop(r.e0), studTop(r.e1));
      const headTop = Math.min(r.head + deep, plateBottom), headDeep = headTop - r.head;
      for (const [c, s] of [[r.e0, -1], [r.e1, 1]] as const) {
        // Right at a corner, the stud at the end of the wall is the full-height one.
        const jack = c + s * STUD.w / 2, king = c + s * STUD.w * 1.5, fits = (q: number) => q > lo + STUD.w * 1.5 - 0.01 && q < hi - STUD.w * 1.5 + 0.01;
        if (jack > lo && jack < hi) upright('jack', Math.min(hi - STUD.w / 2, Math.max(lo + STUD.w / 2, jack)), PLATE, r.head, n);
        if (fits(king)) upright('king', king, PLATE, studTop(king), n);
      }
      if (headDeep > 0.25) run('header', r.e0 - STUD.w, r.e1 + STUD.w, r.head, headDeep, n, STUD.d, `(2) ${lumber(deep)}`);
      // Short studs above the header and under the window, on the same 16 in. layout.
      for (const c of layout.filter((q) => q > r.e0 + 1 && q < r.e1 - 1)) {
        upright('cripple', c, headTop, studTop(c), n);
        if (r.sill > 0) upright('cripple', c, PLATE, r.sill - PLATE * 2, n);
      }
      if (r.sill > 0) run('sill', r.e0, r.e1, r.sill - PLATE * 2, PLATE * 2, n, STUD.d, '(2) 2x4');
    }
  }
  return out;
}

/** Posts between the windows and a beam over them, for the glass along the front. */
function postWall(h: House, w: Wall, lo: number, hi: number, base: number, own: Opening[], out: Member[], P: (c: number, n: number, z: number) => V3, n: number) {
  const flat = isFlat(w), top = (c: number) => wallTop(h, w, c), beamBottom = (c: number) => top(c) - BEAM;
  // Windows stacked one over another count as one bay.
  const bays: [number, number][] = [];
  for (const o of [...own].sort((a, b) => a.at - b.at)) {
    const last = bays[bays.length - 1];
    if (last && o.at < last[1] - 0.5) last[1] = Math.max(last[1], o.at + o.w); else bays.push([o.at, o.at + o.w]);
  }
  const at: number[] = [lo + POST / 2];
  for (let i = 0; i + 1 < bays.length; i++) at.push((bays[i][1] + bays[i + 1][0]) / 2);
  at.push(hi - POST / 2);
  const kept = at.filter((c, i) => !at.slice(0, i).some((q) => Math.abs(q - c) < POST));
  const sill = base ? base + PLATE : 0;
  if (base) out.push({ kind: 'sill-plate', a: P(lo, n, base), b: P(hi, n, base), s: [POST, PLATE], wall: w.id });
  for (const c of kept) out.push({ kind: 'post', a: P(c, n, sill), b: P(c, n, beamBottom(c)), s: [POST, POST], up: true, wall: w.id, label: '4x4' });
  const cuts = flat && lo < h.roof.x && hi > h.roof.x ? [lo, h.roof.x, hi] : [lo, hi];
  for (let i = 0; i + 1 < cuts.length; i++) out.push({ kind: 'beam', a: P(cuts[i], n, beamBottom(cuts[i])), b: P(cuts[i + 1], n, beamBottom(cuts[i + 1])), s: [POST, BEAM], wall: w.id, label: '4x8' });
  if (base) return;
  // Rails between the posts where the glass changes, and a low concrete curb under the windows.
  const glass = own.filter((o) => o.kind === 'window' && !o.sloped), door = own.filter((o) => o.kind !== 'window');
  for (let i = 0; i + 1 < kept.length; i++) {
    const c0 = kept[i] + POST / 2, c1 = kept[i + 1] - POST / 2, m = (c0 + c1) / 2, here = glass.filter((o) => o.at < m && o.at + o.w > m).sort((a, b) => a.sill - b.sill);
    if (c1 - c0 < 1 || door.some((o) => o.at < m && o.at + o.w > m)) continue;
    if (here.length && here[0].sill > 0) out.push({ kind: 'curb', a: P(c0, n, 0), b: P(c1, n, 0), s: [w.t, here[0].sill], wall: w.id });
    for (let j = 0; j < here.length; j++) {
      const z0 = here[j].sill + here[j].h, z1 = here[j + 1]?.sill ?? (own.some((o) => o.sloped && o.at < m && o.at + o.w > m) ? Math.min(...own.filter((o) => o.sloped).map((o) => o.sill)) : beamBottom(m));
      if (z1 - z0 > 0.25) out.push({ kind: 'header', a: P(c0, n, z0), b: P(c1, n, z0), s: [POST, z1 - z0], wall: w.id });
    }
  }
}

/* ---------- Roof and ceilings ---------- */

/** Where a roof joist rests, from back to front: across the long walls under it, and all along a wall it sits right on top of. */
export function bearings(h: House, x: number): [number, number][] {
  const out: [number, number][] = [];
  for (const w of h.walls) {
    if (w.h !== undefined) continue;
    const [lo, hi] = wallEnds(w, h.walls), line = wallLine(w);
    if (isFlat(w) && lo <= x && hi >= x) out.push([line - w.t / 2, line + w.t / 2]);
    else if (!isFlat(w) && Math.abs(line - x) <= w.t / 2) out.push([lo, hi]);
  }
  out.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const b of out) { const last = merged[merged.length - 1]; if (last && b[0] <= last[1]) last[1] = Math.max(last[1], b[1]); else merged.push([...b]); }
  return merged;
}

/** The x of every roof joist. */
export function joistLines(): number[] {
  const out: number[] = [];
  for (let x = 0.75; x < 554; x += JOIST.oc) out.push(x);
  out.push(553.25);
  return out;
}

function frameRoof(h: House, holes: Box[]): Member[] {
  const out: Member[] = [], R = ROOFS.house, P = ROOFS.porch, z = (x: number) => roofAt(h.roof, x) + CEILING;
  const lines = joistLines(), trimmers = holes.flatMap((b) => [b.x0 - JOIST.w / 2, b.x1 + JOIST.w / 2]);
  const joist = (kind: Kind, x: number, y0: number, y1: number, label = `${JOIST.name} @ ${JOIST.oc} in.`) => { if (y1 - y0 > 0.25) out.push({ kind, a: [x, y0, z(x)], b: [x, y1, z(x)], s: [JOIST.w, JOIST.d], label }); };
  for (const x of [...lines, ...trimmers].sort((a, b) => a - b)) {
    const y1 = x >= P.x0 && x <= P.x1 ? P.y1 : R.y1, trim = trimmers.includes(x);
    // A skylight cuts the joists it lands on. Headers carry them to the doubled joists either side.
    const cut = trim ? [] : holes.filter((b) => x > b.x0 && x < b.x1).sort((a, b) => a.y0 - b.y0);
    let from = R.y0;
    for (const b of cut) { joist('joist', x, from, b.y0 - JOIST.w); from = b.y1 + JOIST.w; }
    joist(trim ? 'trimmer' : 'joist', x, from, y1, trim ? `(2) ${JOIST.name}` : undefined);
  }
  for (const b of holes) for (const y of [b.y0 - JOIST.w / 2, b.y1 + JOIST.w / 2]) {
    const x0 = b.x0 - JOIST.w, x1 = b.x1 + JOIST.w;
    out.push({ kind: 'header', a: [x0, y, z(x0)], b: [x1, y, z(x1)], s: [JOIST.w * 2, JOIST.d], label: `(2) ${JOIST.name}` });
  }
  // Rim boards along the front and back edges, which bend at the low point.
  const rim = (y: number, x0: number, x1: number) => { for (const [a, b] of x0 < h.roof.x && x1 > h.roof.x ? [[x0, h.roof.x], [h.roof.x, x1]] : [[x0, x1]]) out.push({ kind: 'rim', a: [a, y, z(a)], b: [b, y, z(b)], s: [JOIST.w, JOIST.d], label: `${JOIST.name} rim` }); };
  rim(R.y0 + JOIST.w / 2, R.x0, R.x1); rim(R.y1 - JOIST.w / 2, R.x0, P.x0); rim(P.y1 - JOIST.w / 2, P.x0, R.x1);
  // Ladders: short pieces out over each end wall carry the boards at the ends of the roof.
  for (const [edge, inner] of [[R.x0 + JOIST.w / 2, lines[1]], [R.x1 - JOIST.w / 2, lines[lines.length - 2]]] as const) {
    out.push({ kind: 'rim', a: [edge, R.y0, z(edge)], b: [edge, edge > 300 ? P.y1 : R.y1, z(edge)], s: [JOIST.w, JOIST.d], label: `${JOIST.name} barge` });
    for (let y = R.y0 + JOIST.oc; y < (edge > 300 ? P.y1 : R.y1); y += JOIST.oc) out.push({ kind: 'outlooker', a: [inner, y, z(inner)], b: [edge, y, z(edge)], s: [JOIST.w, JOIST.d] });
  }
  // The garage and laundry roof is flat, on the tops of their walls.
  for (const g of ROOFS.garage) {
    const zz = ROOFS.garageTop - 0.5 - 5.5;
    for (let x = g.x0 + 0.75; x < g.x1; x += 24) out.push({ kind: 'joist', a: [x, g.y0, zz], b: [x, g.y1, zz], s: [1.5, 5.5], label: '2x6 @ 24 in.' });
  }
  return out;
}

/** Joists for the lowered ceilings, across the short way. */
function frameLow(h: House): Member[] {
  const out: Member[] = [];
  for (const l of h.low) {
    if (l.id === 'laundry' || l.id === 'garage') continue;
    const z = l.h + 0.5, alongY = l.x1 - l.x0 > l.y1 - l.y0;
    if (alongY) for (let x = l.x0 + 0.75; x < l.x1; x += 16) out.push({ kind: 'ceiling-joist', a: [x, l.y0, z], b: [x, l.y1, z], s: [1.5, 3.5], label: '2x4 @ 16 in.' });
    else for (let y = l.y0 + 0.75; y < l.y1; y += 16) out.push({ kind: 'ceiling-joist', a: [l.x0, y, z], b: [l.x1, y, z], s: [1.5, 3.5], label: '2x4 @ 16 in.' });
  }
  return out;
}

/* ---------- Slab ---------- */

const OUTER = new Set(['back', 'end', 'patio-side', 'front-stucco', 'front', 'front-block', 'patio-front', 'yard-1', 'garage-1', 'garage-2', 'garage-3', 'garage-4']);

function frameSlab(h: House): Member[] {
  const out: Member[] = [];
  const slab = (x0: number, x1: number, y0: number, y1: number) => out.push({ kind: 'slab', a: [x0, (y0 + y1) / 2, -SLAB], b: [x1, (y0 + y1) / 2, -SLAB], s: [y1 - y0, SLAB] });
  slab(0, 566, 0, 352); slab(566, 712.375, 30.25, 352); slab(712.375, 949.5, 30.25, 350.75);
  for (const w of h.walls) {
    if (!OUTER.has(w.id)) continue;
    const flat = isFlat(w), line = wallLine(w), [lo, hi] = span(w), half = FOOTING.w / 2;
    out.push({ kind: 'footing', a: flat ? [lo - half, line, -FOOTING.d] : [line, lo - half, -FOOTING.d], b: flat ? [hi + half, line, -FOOTING.d] : [line, hi + half, -FOOTING.d], s: [FOOTING.w, FOOTING.d - SLAB], wall: w.id });
  }
  return out;
}

/** The clear span of each roof joist between the walls it rests on, longest first, for checking the joist size. */
export function joistSpans(h: House): { x: number; span: number }[] {
  return joistLines().map((x) => {
    const b = bearings(h, x);
    let most = 0;
    for (let i = 0; i + 1 < b.length; i++) most = Math.max(most, b[i + 1][0] - b[i][1]);
    return { x, span: most };
  }).sort((a, b) => b.span - a.span);
}
