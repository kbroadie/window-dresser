import { categoryDef, IN_WALL, offWallOf, RAISED_BAR, WALL_AREA } from './categories';
import { ceilingAt, faces, isFlat, isWay, openingTop, roomAt, wallBox, wallLine, wallSolids, wallSpan, type Face, type Solid } from './structure';
import { alongOf, backFrom, boxCorners, corners, COUNTER, counterOf, elevOf, family, frontOf, hasCounter, into, middle, mountOf, overhangOf, reachOf, shapeOf, thingSize, thingSolid } from './things';
import type { House, Lookup, Opening, OpeningKind, Shape, Target, Thing, Wall } from './types';
import { DOOR_THICK, reachCorners, reachesOf } from './fronts';
import { outlineOf, surfaceOf } from './counters';
import { pieceById } from './pieces';

/** Where things go when you point somewhere. Everything is in inches, so any view can use it. */

/** Moving and placing go in steps this big. */
const SNAP = 6;
/** Something placed freely moves a whole inch at a time: its gap to the wall or the next thing, and its height on a wall, are whole inches. */
const STEP = 1;

/** A spot someone is pointing at. */
export interface Aim {
  x: number; y: number; z: number;
  /** The wall being pointed at, if it is one. */
  face?: Face;
  /** The thing being pointed at. */
  thing?: string;
}

/** A measured line, from a point to a point, each as x, y and height. */
export interface Measure { from: [number, number, number]; to: [number, number, number]; length: number }

export interface Spot { thing: Thing; /** Why it can't go there. */ problem?: string }

const LIKES_A_WALL = new Set<Shape>(['toilet', 'vanity', 'tub', 'cabinetBase', 'cabinetTall', 'fridge', 'range', 'dishwasher', 'washer', 'dryer', 'sofa', 'bed', 'nightstand', 'dresser', 'bookcase', 'desk']);
const HOSTS = new Set<Shape>(['vanity', 'cabinetBase', 'coffeeTable', 'diningTable', 'nightstand', 'dresser', 'desk', 'bookcase', 'ledge', 'washer', 'dryer', 'box']);
/** These are meant to be around, under or over other things. */
const NEVER_IN_THE_WAY = new Set<Shape>(['rug', 'surround', 'panel', 'curtain', 'tubDoor', 'trim', 'sink', 'faucet', 'switch', 'outlet', 'vent', 'ventHole']);
const ROUND = new Set<Shape>(['fan', 'ceilingFan', 'ceilingLight', 'heatLamp', 'plant', 'floorLamp', 'tableLamp']);

export const canTurn = (t: Thing) => !ROUND.has(shapeOf(t)) && mountOf(t) !== 'wall';
export const canFlip = (t: Thing) => ['tub', 'tubDoor', 'toilet', 'sofa'].includes(shapeOf(t));
export const nameOf = (t: Thing, lookup: Lookup) => lookup(t.optionId)?.name ?? t.name ?? (t.category === WALL_AREA || t.category === RAISED_BAR ? t.category : categoryDef(t.category).name);

const ROT: Record<string, number> = { 'y+': 0, 'x-': 90, 'y-': 180, 'x+': 270 };
/** Which way something faces with its back to this. */
export const rotFrom = (f: Face) => ROT[(isFlat(f.wall) ? 'y' : 'x') + f.side];

export const normRot = (d: number) => ((Math.round(d) % 360) + 360) % 360;

/** Doors and windows as shallow blocks, so things on the wall stay clear of them and nothing stands in a doorway. */
function openingSolids(h: House): (Solid & { way: boolean })[] {
  return h.openings.flatMap((o) => {
    const w = h.walls.find((x) => x.id === o.wall);
    if (!w) return [];
    const n = wallLine(w), deep = w.t / 2 + 2, top = Math.max(openingTop(o, w, h.roof, o.at), openingTop(o, w, h.roof, o.at + o.w));
    const box = isFlat(w) ? { x0: o.at, x1: o.at + o.w, y0: n - deep, y1: n + deep } : { x0: n - deep, x1: n + deep, y0: o.at, y1: o.at + o.w };
    return [{ id: o.id, kind: 'opening' as const, z0: o.sill, z1: top, ...box, way: isWay(o) }];
  });
}

/** Things that move together, or share a spot on purpose. */
function related(h: House, a: Thing, b: Thing): boolean {
  // Dishwashers go under a counter.
  if ([a, b].some((t) => shapeOf(t) === 'dishwasher') && [a, b].some((t) => shapeOf(t) === 'cabinetBase')) return true;
  const root = (t: Thing): string => { const p = t.on && h.things.find((x) => x.id === t.on); return p ? root(p) : t.id; };
  return root(a) === root(b);
}

/** What something could run into or line up with. */
function around(h: House, t: Thing, lookup: Lookup): Solid[] {
  const onWall = mountOf(t) === 'wall';
  return [
    ...wallSolids(h),
    ...openingSolids(h).filter((o) => onWall || o.way),
    ...h.things.filter((o) => o.id !== t.id && !related(h, t, o) && !NEVER_IN_THE_WAY.has(shapeOf(o))).map((o) => thingSolid(h, o, lookup)),
  ];
}

const meets = (a: [number, number], b: [number, number], by = 0.5) => a[0] < b[1] - by && a[1] > b[0] + by;

/** Nearest edges on either side along one axis. */
function between(me: Solid, others: Solid[], axis: 'x' | 'y'): [number, number] {
  const [a0, a1, b0, b1] = axis === 'x' ? ['x0', 'x1', 'y0', 'y1'] as const : ['y0', 'y1', 'x0', 'x1'] as const;
  const mid = (me[a0] + me[a1]) / 2;
  let lo = -Infinity, hi = Infinity;
  for (const o of others) {
    if (!meets([me.z0, me.z1], [o.z0, o.z1]) || !meets([me[b0], me[b1]], [o[b0], o[b1]])) continue;
    if ((o[a0] + o[a1]) / 2 < mid) lo = Math.max(lo, o[a1]);
    else hi = Math.min(hi, o[a0]);
  }
  return [lo, hi];
}

/** How far to nudge something so it sits flush, centered, or a whole number of steps from its neighbor. */
function settle(me: Solid, others: Solid[], axis: 'x' | 'y', centered = false): number {
  const [lo, hi] = between(me, others, axis), a = axis === 'x' ? me.x0 : me.y0, b = axis === 'x' ? me.x1 : me.y1;
  if (Math.abs(a - lo) <= 3 && Math.abs(a - lo) <= Math.abs(b - hi)) return lo - a;
  if (Math.abs(b - hi) <= 3) return hi - b;
  if (Number.isFinite(lo) && Number.isFinite(hi) && Math.abs((lo + hi - a - b) / 2) <= (centered ? 4 : 2)) return (lo + hi - a - b) / 2;
  if (Number.isFinite(lo) && (a - lo <= hi - b || !Number.isFinite(hi))) return lo + Math.round((a - lo) / STEP) * STEP - a;
  if (Number.isFinite(hi)) return hi - Math.round((hi - b) / STEP) * STEP - b;
  return 0;
}

/** Where the whole inches something moves in are counted from: the nearer wall or neighbor each way, or its own edge with nothing to count from. */
export function snapsFrom(h: House, t: Thing, lookup: Lookup): { x: number; y: number } {
  const me = thingSolid(h, t, lookup), others = around(h, t, lookup), from = (axis: 'x' | 'y', a: number, b: number) => { const [lo, hi] = between(me, others, axis), near = a - lo <= hi - b ? lo : hi; return Number.isFinite(near) ? near : a; };
  return { x: from('x', me.x0, me.x1), y: from('y', me.y0, me.y1) };
}

/** The wall something is hung on. */
export function hungOn(h: House, t: Thing): Target | undefined {
  const near = mountOf(t) === 'wall' ? nearFace(h, t.x, t.y, 1) : undefined;
  return near && { kind: 'wall', room: near.face.room, face: near.face.id };
}

/** The closest wall surface to a point, within a distance. */
function nearFace(h: House, x: number, y: number, within: number, roomId?: string): { face: Face; gap: number; c: number } | undefined {
  let best: { face: Face; gap: number; c: number } | undefined;
  for (const f of faces(h)) {
    if (roomId && f.room !== roomId) continue;
    const flat = isFlat(f.wall), c = flat ? x : y, gap = ((flat ? y : x) - f.at) * (f.side === '+' ? 1 : -1);
    if (gap < -1 || gap > within || (best && gap >= best.gap)) continue;
    if (f.strips.some((s) => c >= s.c0 - 1 && c <= s.c1 + 1)) best = { face: f, gap, c };
  }
  return best;
}

const onFace = (f: Face, c: number) => (isFlat(f.wall) ? { x: c, y: f.at } : { x: f.at, y: c });

/** Put something where someone is pointing. It keeps its size, turns its back to a wall it reaches, and lines up with what is near. */
export function placeAt(h: House, t: Thing, aim: Aim, lookup: Lookup, { snap = true, turned = false }: { snap?: boolean; /** Someone turned it by hand, so leave it that way. */ turned?: boolean } = {}): Spot {
  const size = thingSize(t, lookup(t.optionId)), mount = mountOf(t), others = around(h, t, lookup);
  const room = aim.face?.room ?? roomAt(h.rooms, aim.x, aim.y)?.id;
  const next: Thing = { ...t };
  delete next.on;
  const nudge = (axis: 'x' | 'y', centered?: boolean) => { if (snap) next[axis] += settle(thingSolid(h, next, lookup), others, axis, centered); };

  if (mount === 'wall') {
    const near = aim.face ? { face: aim.face, c: isFlat(aim.face.wall) ? aim.x : aim.y } : nearFace(h, aim.x, aim.y, 72, room);
    if (!near) return { thing: { ...next, x: aim.x, y: aim.y }, problem: 'Point at a wall' };
    Object.assign(next, onFace(near.face, near.c), { rot: rotFrom(near.face) });
    const base = categoryDef(t.category).elev ?? 0, tall = shapeOf(t) === 'surround' || shapeOf(t) === 'curtain';
    if (aim.face && !tall) {
      const want = aim.z - size.h / 2;
      next.elev = snap ? Math.round(want / STEP) * STEP : want;
    } else if (!aim.face) next.elev = t.elev ?? base;
    const top = ceilingAt(h, ...Object.values(onFace(near.face, near.c)).map((v, i) => v + (isFlat(near.face.wall) === (i === 1) ? (near.face.side === '+' ? 2 : -2) : 0)) as [number, number]) ?? near.face.wall.h ?? 120;
    next.elev = Math.max(0, Math.min(next.elev, Math.max(0, top - size.h)));
    nudge(isFlat(near.face.wall) ? 'x' : 'y', true);
    // Curtains hang in the middle of the window they are over.
    if (shapeOf(t) === 'curtain' && snap) {
      const flat = isFlat(near.face.wall), o = h.openings.filter((x) => x.wall === near.face.wall.id && (x.kind === 'window' || x.kind === 'slider') && !x.sloped && near.c > x.at - 12 && near.c < x.at + x.w + 12).sort((a, b) => Math.abs(a.at + a.w / 2 - near.c) - Math.abs(b.at + b.w / 2 - near.c))[0];
      if (o) next[flat ? 'x' : 'y'] = o.at + o.w / 2;
    }
    // Lights and mirrors belong to the vanity under them.
    const under = h.things.find((o) => o.id !== t.id && o.rot === next.rot && shapeOf(o) === 'vanity' && Math.hypot(o.x - next.x, o.y - next.y) < 20);
    if (under && ['mirror', 'sconce'].includes(shapeOf(t))) next.on = under.id;
    const tub = h.things.find((o) => shapeOf(o) === 'tub' && Math.hypot(middle(o, 30).x - next.x, middle(o, 30).y - next.y) < 44);
    if (tub && ['surround', 'trim'].includes(shapeOf(t))) { next.on = tub.id; if (shapeOf(t) === 'surround') Object.assign(next, { x: tub.x, y: tub.y, rot: tub.rot }); }
  } else if (mount === 'ceiling') {
    Object.assign(next, backFrom(aim, size.d, next.rot));
    if (!room) return { thing: next, problem: 'Needs a ceiling' };
    if (h.rooms.find((r) => r.id === room)?.sky) return { thing: next, problem: 'No ceiling here' };
    nudge('x', true); nudge('y', true);
  } else if (mount === 'top') {
    const host = aim.thing ? hostOf(h, aim.thing) : undefined;
    if (host) {
      const hs = thingSize(host, lookup(host.optionId)), hz = elevOf(h, host, hs), sits = shapeOf(t) === 'faucet';
      next.rot = host.rot;
      const m = middle(host, hs.d), a = alongOf(host.rot), f = { x: -a.y, y: a.x };
      // Along the counter in steps from its middle; a faucet stays at the back.
      const u0 = (aim.x - m.x) * a.x + (aim.y - m.y) * a.y, v0 = (aim.x - m.x) * f.x + (aim.y - m.y) * f.y;
      const step = (n: number) => (snap ? Math.round(n / STEP) * STEP : n), keep = (n: number, half: number) => Math.max(-half, Math.min(half, n));
      const u = keep(step(u0), Math.max(0, (hs.w - size.w) / 2));
      // A sink goes near the back, but one under the counter comes forward, to 2 in. behind the cabinet's front, to leave room behind it for the faucet.
      const under = shapeOf(t) === 'sink' && lookup(t.optionId)?.form === 'undermount';
      const v = sits ? -hs.d / 2 + size.d / 2 + 1.5 : under ? hs.d / 2 - size.d / 2 - 2 : shapeOf(t) === 'sink' ? -hs.d / 2 + size.d / 2 + 2 : keep(step(v0), Math.max(0, (hs.d - size.d) / 2));
      Object.assign(next, backFrom({ x: m.x + a.x * u + f.x * v, y: m.y + a.y * u + f.y * v }, size.d, host.rot), { elev: hz + hs.h, on: host.id });
      return { thing: next };
    }
    Object.assign(next, backFrom(aim, size.d, next.rot), { elev: 0 });
    if (shapeOf(t) !== 'tableLamp' && t.category !== 'Decor') return { thing: next, problem: 'Needs a counter or table' };
    nudge('x'); nudge('y');
  } else {
    const near = LIKES_A_WALL.has(shapeOf(t)) && !turned ? (aim.face ? { face: aim.face, c: isFlat(aim.face.wall) ? aim.x : aim.y } : nearFace(h, aim.x, aim.y, size.d / 2 + 12, room)) : undefined;
    const stuck = () => wallSolids(h).some((w) => into(corners(next, lookup), boxCorners(w)) > 1);
    next.elev = categoryDef(t.category).elev ?? 0;
    if (near && snap) {
      Object.assign(next, onFace(near.face, near.c), { rot: rotFrom(near.face) });
      // Clear of the corner first, then in line with the neighbors.
      if (stuck()) offWalls(h, next, aim, lookup);
      nudge(isFlat(near.face.wall) ? 'x' : 'y');
    }
    if (!near || !snap || stuck()) {
      Object.assign(next, backFrom(aim, size.d, t.rot), { rot: t.rot });
      offWalls(h, next, aim, lookup);
      nudge('x'); nudge('y');
    }
    // A range stands off the wall behind it.
    Object.assign(next, keptOff(h, [next])[0]);
  }
  const hit = blockedBy(h, next, lookup);
  return hit ? { thing: next, problem: hit } : { thing: next };
}

/** Whatever has its back to a wall closer than it should stand, like a range, moved out to where it should. */
export function keptOff(h: House, things: Thing[]): Thing[] {
  const all = faces(h);
  return things.map((t) => {
    const gap = offWallOf(t.category);
    if (!gap || mountOf(t) !== 'floor') return t;
    const f = all.find((x) => { const flat = isFlat(x.wall), c = flat ? t.x : t.y, d = ((flat ? t.y : t.x) - x.at) * (x.side === '+' ? 1 : -1); return rotFrom(x) === t.rot && d > -1 && d < gap - 0.01 && x.strips.some((s) => c >= s.c0 - 1 && c <= s.c1 + 1); });
    if (!f) return t;
    const flat = isFlat(f.wall), at = f.at + (f.side === '+' ? gap : -gap);
    return flat ? { ...t, y: at } : { ...t, x: at };
  });
}

/** Slide something back out of any wall it reaches into, to the side someone is pointing from. */
function offWalls(h: House, t: Thing, aim: Aim, lookup: Lookup) {
  const f = aim.face, n = f ? (f.side === '+' ? 4 : -4) : 0, ax = aim.x + (f && !isFlat(f.wall) ? n : 0), ay = aim.y + (f && isFlat(f.wall) ? n : 0), walls = wallSolids(h);
  for (let pass = 0; pass < 3; pass++) for (const w of walls) {
    const me = thingSolid(h, t, lookup);
    if (!meets([me.z0, me.z1], [w.z0, w.z1]) || into(corners(t, lookup), boxCorners(w)) < 0.3) continue;
    const dx = ax < (w.x0 + w.x1) / 2 ? w.x0 - me.x1 : w.x1 - me.x0, dy = ay < (w.y0 + w.y1) / 2 ? w.y0 - me.y1 : w.y1 - me.y0;
    const beside = ay > w.y0 && ay < w.y1, across = ax > w.x0 && ax < w.x1;
    if (across || (!beside && Math.abs(dy) < Math.abs(dx))) t.y += dy; else t.x += dx;
  }
}

/** The table or counter something would sit on, looking past whatever is already on it. */
function hostOf(h: House, id: string): Thing | undefined {
  const t = h.things.find((x) => x.id === id);
  return t && (HOSTS.has(shapeOf(t)) && mountOf(t) !== 'top' ? t : t.on ? hostOf(h, t.on) : undefined);
}

/** What a thing takes up: itself, and its counter where that hangs past it. */
function partsOf(h: House, t: Thing, lookup: Lookup): { c: [number, number][]; z: [number, number]; counter?: true }[] {
  const s = thingSize(t, lookup(t.optionId)), k = t.over && hasCounter(t) ? counterOf(t, s) : undefined;
  return [{ c: corners(t, lookup), z: reachOf(h, t, s) }, ...(k ? [{ c: corners(k, lookup), z: [k.elev, k.elev + k.size.h] as [number, number], counter: true as const }] : [])];
}
/** Counters that meet in a corner run over each other by what hangs past the front, up to this much. */
const MEET = 2;

/** What something runs into, in words, if anything. */
export function blockedBy(h: House, t: Thing, lookup: Lookup): string | undefined {
  const shape = shapeOf(t), mount = mountOf(t);
  if (shape === 'rug' || shape === 'surround' || shape === 'curtain' || mount === 'top' || shape === 'trim' || shape === 'tubDoor' || shape === 'ventHole') return undefined;
  const mine = partsOf(h, t, lookup), me = mine[0].c, s = thingSize(t, lookup(t.optionId)), [z0, z1] = reachOf(h, t, s);
  if (mount === 'floor') {
    if (wallSolids(h).some((w) => mine.some((m) => meets(m.z, [w.z0, w.z1]) && into(m.c, boxCorners(w)) > (m.counter ? Math.max(0, into(me, boxCorners(w))) + 0.3 : 1)))) return 'A wall is in the way';
    const way = openingSolids(h).find((o) => o.way && mine.some((m) => into(m.c, boxCorners(o)) > 2 && meets(m.z, [o.z0, o.z1])));
    if (way) return 'It would block a doorway';
  } else if (mount === 'wall') {
    const way = openingSolids(h).find((o) => (shape !== 'panel' || o.way) && into(me, boxCorners(o)) > (shape === 'panel' ? 0.2 : 0.8) && meets([z0, z1], [o.z0, o.z1], 1));
    if (way) return `It would cover a ${way.way ? 'doorway' : 'window'}`;
  }
  for (const o of h.things) {
    if (o.id === t.id || related(h, t, o) || NEVER_IN_THE_WAY.has(shapeOf(o))) continue;
    const corner = shape === 'cabinetBase' && shapeOf(o) === 'cabinetBase' && Math.abs(((((t.rot - o.rot) % 180) + 180) % 180) - 90) < 1, theirs = partsOf(h, o, lookup);
    if (mine.some((m) => theirs.some((q) => meets(m.z, q.z, 0.6) && into(m.c, q.c) > (corner && (m.counter || q.counter) ? MEET : 0.6)))) return `${nameOf(o, lookup)} is in the way`;
  }
  return undefined;
}

/** Things that have been left overlapping, or a toilet without its 15 in. on each side. A guide, not a code check. */
export function fitIssues(h: House, things: Thing[], lookup: Lookup): { id: string; text: string }[] {
  return things.flatMap((t) => {
    const hit = blockedBy(h, t, lookup);
    if (hit) return [{ id: t.id, text: `${nameOf(t, lookup)}: ${hit[0].toLowerCase()}${hit.slice(1)}.` }];
    const stuck = openingHits(h, t, lookup);
    if (stuck) return [{ id: t.id, text: `${nameOf(t, lookup)}: ${stuck}.` }];
    if (shapeOf(t) !== 'toilet') return [];
    const wide: Thing = { ...t, custom: true, size: { w: 30, d: 24, h: 28 } }, a = corners(wide, lookup);
    const tight = [...wallSolids(h), ...h.things.filter((o) => o.id !== t.id && ['vanity', 'tub', 'cabinetBase'].includes(shapeOf(o))).map((o) => thingSolid(h, o, lookup))]
      .reduce((most, s) => Math.max(most, s.z0 < 28 ? into(a, boxCorners(s)) : 0), 0);
    return tight > 0.6 ? [{ id: t.id, text: `${nameOf(t, lookup)}: ${Math.round(tight * 2) / 2} in. short of 15 in. of space beside its middle.` }] : [];
  });
}

/** What something takes up on the plan: its outline, or for a square corner cupboard, the two arms of its L, which leave the inside of the corner open. */
function outlinesOf(t: Thing, lookup: Lookup): [number, number][][] {
  if (pieceById(t.piece)?.form !== 'susanWall') return [corners(t, lookup)];
  const { w, d } = t.size, arm = Math.min(12, w - 6, d - 6), s = t.flip ? -1 : 1, a = alongOf(t.rot), f = frontOf(t.rot);
  const rect = (u0: number, u1: number, v0: number, v1: number): [number, number][] => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => [t.x + a.x * s * u + f.x * v, t.y + a.y * s * u + f.y * v]);
  return [rect(-w / 2, w / 2, 0, arm), rect(w / 2 - arm, w / 2, arm, d)];
}

/**
 * What a stock cabinet's drawers or doors would run into, opened all the way: an appliance, another thing, or a wall in front of it.
 * A drawer comes out as far as its box is deep, less 3 in., and a door swings through a square as wide as it is.
 */
export function openingHits(h: House, t: Thing, lookup: Lookup): string | undefined {
  const reaches = reachesOf(t);
  if (!reaches.length) return undefined;
  const others = h.things.filter((o) => o.id !== t.id && o.on !== t.id && t.on !== o.id && !IN_WALL.has(o.category) && mountOf(o) !== 'ceiling' && shapeOf(o) !== 'rug');
  for (const r of reaches) {
    const c = reachCorners(t, r), past = reachCorners(t, r, true);
    const o = others.find((x) => { const s = thingSolid(h, x, lookup); return meets([r.z0, r.z1], [s.z0, s.z1]) && outlinesOf(x, lookup).some((q) => into(past, q) > 0.3); });
    if (o) return `its ${r.what}s would hit the ${nameOf(o, lookup)}`;
    if (wallSolids(h).some((w) => meets([r.z0, r.z1], [w.z0, w.z1]) && into(c, boxCorners(w)) > 0.3)) return `its ${r.what}s would hit the wall`;
  }
  return undefined;
}

/** How far something is from its neighbors, for showing while it moves. */
export function measures(h: House, t: Thing, lookup: Lookup): Measure[] {
  const me = thingSolid(h, t, lookup), hung = mountOf(t) === 'wall';
  return gaps(me, around(h, t, lookup), mountOf(t) === 'floor' ? 2 : shapeOf(t) === 'skylight' ? me.z0 + 11 : (me.z0 + me.z1) / 2, t.rot % 90 === 0 && hung ? (t.rot % 180 === 0 ? 'y' : 'x') : undefined, hung);
}

/** Space to remember around something that stands in place, like an appliance: how far it is to the nearest wall or thing each way, where that is 3 in. or more. Closer than that, it is as good as touching. */
export const SPACE = 3;
export function spaceAround(h: House, t: Thing, lookup: Lookup): Measure[] {
  return measures(h, t, lookup).filter((m) => m.length >= SPACE);
}

/**
 * How wide, deep and tall something is, along the edges nearest you, and how high it is off the floor when it is off it.
 * A cabinet is its box, up to the underside of its counter, which is picked and measured on its own, and a stock one's doors stand on the front of that.
 */
export function sizesOf(h: House, t: Thing, lookup: Lookup, eye?: { x: number; y: number }): Measure[] {
  const z = thingSize(t, lookup(t.optionId)), whole = thingSolid(h, t, lookup), s = hasCounter(t) ? { ...whole, z1: whole.z1 - COUNTER } : whole;
  const near = (a: number, b: number, v?: number) => (v !== undefined && Math.abs(v - b) < Math.abs(v - a) ? b : a);
  const x = near(s.x0, s.x1, eye?.x), y = near(s.y1, s.y0, eye?.y);
  const out: Measure[] = [{ from: [s.x0, y, s.z1], to: [s.x1, y, s.z1], length: s.x1 - s.x0 }, { from: [x, s.y0, s.z1], to: [x, s.y1, s.z1], length: s.y1 - s.y0 }, { from: [x, y, s.z0], to: [x, y, s.z1], length: s.z1 - s.z0 }];
  const cx = (s.x0 + s.x1) / 2, cy = (s.y0 + s.y1) / 2;
  if (s.z0 > 0.4) out.push({ from: [cx, cy, 0], to: [cx, cy, s.z0], length: s.z0 });
  if (pieceById(t.piece) && (shapeOf(t) === 'cabinetBase' || shapeOf(t) === 'cabinetUpper')) {
    const m = middle(t, z.d), a = alongOf(t.rot), f = frontOf(t.rot), u = z.w / 2 - 1, at = { x: m.x - a.x * u + f.x * (z.d / 2), y: m.y - a.y * u + f.y * (z.d / 2) }, mid = (s.z0 + s.z1) / 2;
    out.push({ from: [at.x, at.y, mid], to: [at.x + f.x * DOOR_THICK, at.y + f.y * DOOR_THICK, mid], length: DOOR_THICK });
  }
  return out.filter((q) => q.length > 0.05);
}

/**
 * A counter, measured as the whole surface it makes with the counters it runs into: every edge of it, how thick it is,
 * and how far it hangs past the boxes of the cabinets under it, where it does.
 */
export function counterSizes(h: House, id: string, lookup: Lookup): Measure[] {
  const ids = surfaceOf(h, id, lookup), o = outlineOf(h, ids, lookup);
  if (!o) return [];
  const out: Measure[] = o.edges.map((e) => ({ from: [e.a[0], e.a[1], o.z], to: [e.b[0], e.b[1], o.z], length: Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) }));
  const c = o.edges[0].a;
  out.push({ from: [c[0], c[1], o.z - COUNTER], to: [c[0], c[1], o.z], length: COUNTER });
  for (const t of h.things.filter((x) => ids.includes(x.id))) {
    const z = thingSize(t, lookup(t.optionId)), m = middle(t, z.d), a = alongOf(t.rot), f = frontOf(t.rot), over = overhangOf(t);
    for (const [v, by, half] of [[{ x: -a.x, y: -a.y }, over.left, z.w / 2], [a, over.right, z.w / 2], [f, over.front, z.d / 2], [{ x: -f.x, y: -f.y }, over.back, z.d / 2]] as const) {
      if (by > 0.1) out.push({ from: [m.x + v.x * half, m.y + v.y * half, o.z], to: [m.x + v.x * (half + by), m.y + v.y * (half + by), o.z], length: by });
    }
  }
  return out.filter((q) => q.length > 0.05);
}

/** The same for a door or window in its wall, or for a whole wall. */
export function measuresIn(h: House, what: { opening: Opening } | { wall: string }): Measure[] {
  if ('wall' in what) {
    const w = h.walls.find((x) => x.id === what.wall);
    return w ? gaps({ ...wallBox(w, h.walls), id: w.id, kind: 'wall', z0: 0, z1: 80 }, wallSolids(h).filter((s) => s.id !== w.id), 2, isFlat(w) ? 'x' : 'y') : [];
  }
  const o = what.opening, w = h.walls.find((x) => x.id === o.wall);
  if (!w) return [];
  const b = wallBox(w, h.walls), flat = isFlat(w), box = (at: number, wide: number) => (flat ? { ...b, x0: at, x1: at + wide } : { ...b, y0: at, y1: at + wide }), [lo, hi] = wallSpan(w);
  const others: Solid[] = h.openings.filter((x) => x.wall === w.id && x.id !== o.id).map((x) => ({ ...box(x.at, x.w), id: x.id, kind: 'opening', z0: x.sill, z1: x.sill + x.h }));
  for (const x of h.walls) if (isFlat(x) !== flat && wallLine(x) > lo - 6 && wallLine(x) < hi + 6) { const s = wallBox(x, h.walls); if (s.x1 >= b.x0 - 1 && s.x0 <= b.x1 + 1 && s.y1 >= b.y0 - 1 && s.y0 <= b.y1 + 1) others.push({ ...(flat ? { ...s, y0: b.y0 - 1, y1: b.y1 + 1 } : { ...s, x0: b.x0 - 1, x1: b.x1 + 1 }), id: x.id, kind: 'wall', z0: 0, z1: 200 }); }
  return gaps({ ...box(o.at, o.w), id: o.id, kind: 'opening', z0: o.sill, z1: o.sill + o.h }, others, o.sill + o.h / 2, flat ? 'y' : 'x', o.sill > 0);
}

function gaps(me: Solid, others: Solid[], z: number, skip?: 'x' | 'y', drop = false): Measure[] {
  const out: Measure[] = [], cx = (me.x0 + me.x1) / 2, cy = (me.y0 + me.y1) / 2;
  for (const axis of ['x', 'y'] as const) {
    if (axis === skip) continue;
    const [lo, hi] = between(me, others, axis), a = axis === 'x' ? me.x0 : me.y0, b = axis === 'x' ? me.x1 : me.y1;
    const at = (v: number): [number, number, number] => (axis === 'x' ? [v, cy, z] : [cx, v, z]);
    if (a - lo > 0.4 && a - lo < 400) out.push({ from: at(lo), to: at(a), length: a - lo });
    if (hi - b > 0.4 && hi - b < 400) out.push({ from: at(b), to: at(hi), length: hi - b });
  }
  if (drop && me.z0 > 0.4) out.push({ from: [cx, cy, 0], to: [cx, cy, me.z0], length: me.z0 });
  return out;
}

/** The things after one of them has moved, with whatever sits on it brought along, and anything picked `with` it, kept where it was beside it. */
export function movedTo(things: Thing[], from: Thing, to: Thing, along: readonly string[] = []): Thing[] {
  const turn = normRot(to.rot - from.rot), k = (turn * Math.PI) / 180, cos = Math.cos(k), sin = Math.sin(k), up = to.elev - from.elev;
  const riders = new Set<string>();
  const ride = (id: string) => { for (const t of things) if (t.on === id && !riders.has(t.id)) { riders.add(t.id); ride(t.id); } };
  ride(from.id);
  for (const id of along) if (id !== from.id && !riders.has(id) && things.some((t) => t.id === id)) { riders.add(id); ride(id); }
  return things.map((t) => {
    if (t.id === from.id) return to;
    if (!riders.has(t.id)) return t;
    const dx = t.x - from.x, dy = t.y - from.y;
    return { ...t, x: to.x + dx * cos - dy * sin, y: to.y + dx * sin + dy * cos, rot: normRot(t.rot + turn), elev: t.elev + up };
  });
}

/** Turn on the spot. Skylights stay in line with the roof. */
export function turnThing(t: Thing, by: number, lookup: Lookup): Thing {
  if (shapeOf(t) === 'skylight') by = Math.sign(by) * 90;
  const d = thingSize(t, lookup(t.optionId)).d, c = middle(t, d), rot = normRot(t.rot + by);
  return { ...t, rot, ...backFrom(c, d, rot) };
}

/** Swap left and right, and the same for anything attached. */
export function flipThing(things: Thing[], id: string): Thing[] {
  const p = things.find((t) => t.id === id)!, a = alongOf(p.rot), kids = new Set(family({ things }, id).map((t) => t.id));
  return things.map((t) => {
    if (t.id !== id && !kids.has(t.id)) return t;
    const u = (t.x - p.x) * a.x + (t.y - p.y) * a.y, next = { ...t, x: t.x - 2 * u * a.x, y: t.y - 2 * u * a.y, flip: !t.flip };
    // Taps on an end wall go to the other end and turn around.
    if (normRot(t.rot - p.rot) % 180 !== 0) next.rot = normRot(t.rot + 180);
    if (!next.flip) delete (next as Thing).flip;
    return next;
  });
}

/* ---------- Doors, windows and walls ---------- */

export const OPENING_NAMES: Record<OpeningKind, string> = { door: 'Door', slider: 'Sliding glass door', closet: 'Closet door', window: 'Window', cased: 'Open doorway', garage: 'Garage door' };

export const OPENING_SIZE: Record<OpeningKind, Pick<Opening, 'w' | 'h' | 'sill'>> = {
  door: { w: 30, h: 80, sill: 0 }, slider: { w: 72, h: 80, sill: 0 }, closet: { w: 48, h: 80, sill: 0 }, window: { w: 48, h: 48, sill: 32 }, cased: { w: 36, h: 80, sill: 0 }, garage: { w: 108, h: 76, sill: 0 },
};

export function placeOpening(h: House, o: Opening, aim: Aim, snap = true): { opening: Opening; problem?: string } {
  const f = aim.face ?? nearFace(h, aim.x, aim.y, 60)?.face;
  if (!f) return { opening: o, problem: 'Point at a wall' };
  const flat = isFlat(f.wall), b = wallBox(f.wall, h.walls), [lo, hi] = flat ? [b.x0, b.x1] : [b.y0, b.y1], c = flat ? aim.x : aim.y;
  const mine = f.strips.filter((s) => c >= s.c0 - 0.1 && c <= s.c1 + 0.1);
  // Measure from the end of the stretch of wall being pointed at, between whatever walls run into it.
  let from = lo, to = hi;
  for (const s of wallSolids(h)) {
    if (s.id === f.wall.id) continue;
    const [p0, p1, q0, q1] = flat ? [s.y0, s.y1, s.x0, s.x1] : [s.x0, s.x1, s.y0, s.y1], n = f.at + (f.side === '+' ? 1 : -1);
    if (p0 > n || p1 < n) continue;
    if (q1 <= c) from = Math.max(from, q1); else if (q0 >= c) to = Math.min(to, q0);
  }
  let at = c - o.w / 2;
  if (snap) at = Math.abs(at - from) < 3 ? from : Math.abs(at + o.w - to) < 3 ? to - o.w : Math.abs(2 * at + o.w - from - to) < 6 ? (from + to - o.w) / 2 : from + Math.round((at - from) / SNAP) * SNAP;
  at = Math.max(from, Math.min(at, to - o.w));
  const next = { ...o, wall: f.wall.id, at };
  if (!mine.length || to - from < o.w) return { opening: next, problem: 'It is wider than the wall' };
  if (f.wall.h !== undefined && o.sill + o.h > f.wall.h) return { opening: next, problem: 'It is taller than the wall' };
  const clash = h.openings.find((x) => x.id !== o.id && x.wall === f.wall.id && x.at < at + o.w - 0.1 && x.at + x.w > at + 0.1 && x.sill < o.sill + o.h && (x.sloped ? 200 : x.sill + x.h) > o.sill);
  return clash ? { opening: next, problem: `A ${OPENING_NAMES[clash.kind].toLowerCase()} is in the way` } : { opening: next };
}

/** A new length of wall through a point, reaching to any wall close to its ends. */
export function placeWall(h: House, w: Wall, aim: Aim, flat: boolean, length: number): Wall {
  const round = (n: number) => Math.round(n / 3) * 3, line = round(flat ? aim.y : aim.x), mid = flat ? aim.x : aim.y;
  let lo = round(mid - length / 2), hi = lo + length;
  for (const o of h.walls) {
    if (isFlat(o) === flat || o.id === w.id) continue;
    const at = wallLine(o), [s0, s1] = wallSpan(o);
    if (line < s0 - 1 || line > s1 + 1) continue;
    if (Math.abs(at - lo) < 9) lo = at;
    if (Math.abs(at - hi) < 9) hi = at;
  }
  return { ...w, a: flat ? [lo, line] : [line, lo], b: flat ? [hi, line] : [line, hi] };
}

/** A wall and every wall that carries straight on from it. */
export function wallRun(h: House, id: string): Wall[] {
  const first = h.walls.find((w) => w.id === id);
  if (!first) return [];
  const run = [first], flat = isFlat(first), line = wallLine(first);
  for (let i = 0; i < run.length; i++) {
    const [lo, hi] = wallSpan(run[i]);
    for (const w of h.walls) {
      if (run.includes(w) || isFlat(w) !== flat || Math.abs(wallLine(w) - line) > 2) continue;
      const [a, b] = wallSpan(w);
      if (a <= hi + 3.5 && b >= lo - 3.5) run.push(w);
    }
  }
  return run;
}

/**
 * Slide a wall sideways, with everything that is part of it: walls that carry on from it, the rooms on both sides,
 * walls that run into it, and whatever stands against it.
 */
export function moveWall(h: House, id: string, by: number, lookup: Lookup): House {
  const run = wallRun(h, id);
  if (!run.length || !by) return h;
  const flat = isFlat(run[0]), k = flat ? 1 : 0, along = 1 - k, spans = run.map(wallSpan);
  const lo = Math.min(...spans.map((s) => s[0])), hi = Math.max(...spans.map((s) => s[1])), line = wallLine(run[0]), ids = new Set(run.map((w) => w.id));
  // Stop a foot short of the next wall.
  for (const w of h.walls) {
    if (ids.has(w.id) || isFlat(w) !== flat) continue;
    const [a, b] = wallSpan(w), gap = wallLine(w) - line;
    if (a >= hi - 4 || b <= lo + 4 || Math.abs(gap) < 1) continue;
    if (gap > 0 && by > 0) by = Math.min(by, Math.max(0, gap - 12));
    if (gap < 0 && by < 0) by = Math.max(by, Math.min(0, gap + 12));
  }
  if (!by) return h;
  const here = (p: [number, number]) => Math.abs(p[k] - line) <= 2 && p[along] >= lo - 3.5 && p[along] <= hi + 3.5;
  const push = (p: [number, number]): [number, number] => (k ? [p[0], p[1] + by] : [p[0] + by, p[1]]);
  const walls = h.walls.map((w) => {
    if (ids.has(w.id)) return { ...w, a: push(w.a), b: push(w.b) };
    if (isFlat(w) === flat) return w;
    const a = here(w.a) ? push(w.a) : w.a, b = here(w.b) ? push(w.b) : w.b;
    return a === w.a && b === w.b ? w : { ...w, a, b };
  });
  const rooms = h.rooms.map((r) => {
    if (!r.shape.some(here)) return r;
    return { ...r, shape: r.shape.map((p) => (here(p) ? push(p) : p)) };
  });
  const low = h.low.map((l) => {
    const n = { ...l }, [p0, p1, q0, q1] = k ? ['y0', 'y1', 'x0', 'x1'] as const : ['x0', 'x1', 'y0', 'y1'] as const;
    if (l[q0] > hi || l[q1] < lo) return l;
    if (Math.abs(l[p0] - line) <= 4) n[p0] += by;
    if (Math.abs(l[p1] - line) <= 4) n[p1] += by;
    return n;
  });
  const t = run[0].t / 2, roots = h.things.filter((x) => !x.on);
  let things = h.things;
  for (const r of roots) {
    // What stands off the wall, like a range, goes with it too.
    const s = thingSolid(h, r, lookup), [p0, p1, q0, q1] = k ? [s.y0, s.y1, s.x0, s.x1] : [s.x0, s.x1, s.y0, s.y1], off = offWallOf(r.category);
    if (q1 < lo || q0 > hi) continue;
    if (Math.abs(p0 - line - t - off) <= 1.5 || Math.abs(p1 - line + t + off) <= 1.5) things = movedTo(things, things.find((x) => x.id === r.id)!, { ...r, ...(k ? { y: r.y + by } : { x: r.x + by }) });
  }
  return { ...h, walls, rooms, low, things };
}

/** Take out a wall, with its doors and windows and whatever hangs on it. */
export function removeWall(h: House, id: string, lookup: Lookup): House {
  const w = h.walls.find((x) => x.id === id);
  if (!w) return h;
  const b = wallBox(w, h.walls), gone = new Set(h.things.filter((t) => {
    if (mountOf(t) !== 'wall') return false;
    const s = thingSolid(h, t, lookup);
    return s.x0 < b.x1 + 1.5 && s.x1 > b.x0 - 1.5 && s.y0 < b.y1 + 1.5 && s.y1 > b.y0 - 1.5;
  }).map((t) => t.id));
  return { ...h, walls: h.walls.filter((x) => x.id !== id), openings: h.openings.filter((o) => o.wall !== id), things: h.things.filter((t) => !gone.has(t.id)) };
}

/** Where a person can stand, as a circle that slides along whatever it touches. */
export function walkTo(solids: Solid[], from: [number, number], to: [number, number], r = 8): [number, number] {
  let [x, y] = to;
  for (let pass = 0; pass < 3; pass++) for (const s of solids) {
    const nx = Math.max(s.x0, Math.min(x, s.x1)), ny = Math.max(s.y0, Math.min(y, s.y1)), dx = x - nx, dy = y - ny, d = Math.hypot(dx, dy);
    if (d >= r) continue;
    if (d > 0.001) { x = nx + (dx / d) * r; y = ny + (dy / d) * r; continue; }
    const out = [[x - s.x0, -1, 0], [s.x1 - x, 1, 0], [y - s.y0, 0, -1], [s.y1 - y, 0, 1]].sort((a, b) => a[0] - b[0])[0];
    x += out[1] * (out[0] + r); y += out[2] * (out[0] + r);
  }
  return solids.some((s) => x > s.x0 && x < s.x1 && y > s.y0 && y < s.y1) ? from : [x, y];
}

/** Everything that stops you walking. */
export const walkSolids = (h: House, lookup: Lookup): Solid[] => [
  ...wallSolids(h).filter((s) => s.z0 < 60 && s.z1 > 9),
  ...openingSolids(h).filter((o) => !o.way && o.z0 < 60),
  ...h.things.filter((t) => mountOf(t) === 'floor' && shapeOf(t) !== 'rug').map((t) => thingSolid(h, t, lookup)).filter((s) => s.z0 < 60 && s.z1 - s.z0 > 1 && s.z1 > 9),
];


/**
 * The lengths of a room's walls along the floor, from corner to corner, and how high the ceiling is at each corner.
 * A doorway doesn't break a wall: its length runs on past it.
 */
export function roomMeasures(h: House, roomId: string): Measure[] {
  const seen = new Set<string>();
  return faces(h).filter((q) => q.room === roomId).flatMap((f) => measureFace(h, f, seen));
}

/** The same for one side of one wall: how long it is along the floor, and how high the ceiling is at its ends. */
/** Lower than this, a wall is a half wall: a counter's height or so, with nothing over it. */
const HALF_WALL = 60;
export function faceMeasures(h: House, roomId: string, faceId: string): Measure[] {
  const f = faces(h).find((q) => q.room === roomId && q.id === faceId);
  return f ? measureFace(h, f, new Set()) : [];
}

function measureFace(h: House, f: Face, seen: Set<string>): Measure[] {
  const out: Measure[] = [];
  {
    const flat = isFlat(f.wall), s = f.side === '+' ? 1 : -1, at = (c: number, n = 0): [number, number] => (flat ? [c, f.at + s * n] : [f.at + s * n, c]);
    const strips = [...f.strips].sort((a, b) => a.c0 - b.c0), runs: { c0: number; c1: number }[] = [];
    for (const st of strips) {
      const last = runs[runs.length - 1];
      if (last && st.c0 <= last.c1 + 0.01) last.c1 = Math.max(last.c1, st.c1);
      else runs.push({ c0: st.c0, c1: st.c1 });
    }
    for (const r of runs) {
      if (r.c1 - r.c0 < 1) continue;
      const [ax, ay] = at(r.c0, 1), [bx, by] = at(r.c1, 1);
      out.push({ from: [ax, ay, 0], to: [bx, by, 0], length: r.c1 - r.c0 });
      // The ceiling just inside the corner: a half wall's own top isn't the ceiling. A wall cut short of the ceiling and open above, though, is as tall as itself.
      const short = f.wall.h !== undefined && f.wall.h >= HALF_WALL, own = (c: number) => { const st = strips.find((q) => c >= q.c0 - 0.01 && c <= q.c1 + 0.01); return st && st.t0 + ((st.t1 - st.t0) * (c - st.c0)) / (st.c1 - st.c0 || 1); };
      for (const [c, inward] of [[r.c0, 1], [r.c1, -1]]) {
        const [x, y] = at(c), key = `${Math.round(x)},${Math.round(y)}`, top = (short ? own(c) : undefined) ?? ceilingAt(h, ...at(c + inward, 1)) ?? 0;
        if (seen.has(key) || !Number.isFinite(top) || top <= 0) continue;
        seen.add(key);
        out.push({ from: [x, y, 0], to: [x, y, top], length: top });
      }
    }
  }
  return out;
}

/** One end of a tape measure: where it is, and on what. */
export interface TapeEnd { x: number; y: number; z: number; on?: 'wall' | 'floor' | 'ceiling' | 'other'; face?: Face }

/**
 * A tape measure between two spots. Two walls that face each other are measured straight across from the first spot, a floor or ceiling and anything but a wall
 * straight up or down from it, and anything else from one spot to the other.
 */
export function tape(a: TapeEnd, b: TapeEnd): Measure {
  const from: [number, number, number] = [a.x, a.y, a.z];
  if (a.face && b.face && isFlat(a.face.wall) === isFlat(b.face.wall)) {
    const flat = isFlat(a.face.wall), across = flat ? b.y - a.y : b.x - a.x;
    return { from, to: flat ? [a.x, b.y, a.z] : [b.x, a.y, a.z], length: Math.abs(across) };
  }
  // A floor or ceiling and anything but a wall, such as the top of a table, is measured straight up or down.
  const level = (e: TapeEnd) => e.on === 'floor' || e.on === 'ceiling';
  if ((level(a) || level(b)) && a.on !== 'wall' && b.on !== 'wall' && Math.abs(b.z - a.z) > 0.5) return { from, to: [a.x, a.y, b.z], length: Math.abs(b.z - a.z) };
  return { from, to: [b.x, b.y, b.z], length: Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) };
}
