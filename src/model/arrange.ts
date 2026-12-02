import { backSide, copies, footprint, isDrawn, objectElev, objectSize, SIDE_ROT, wallLength, wallToRoom, wallTop, wallX, type Lookup } from './geometry';
import { SIDES, type ObjectSlot, type Opening, type Room, type Shape, type Side, type ZoneSlot } from './types';

/** Moving, turning and flipping things. Works in inches, so any view can use it. */

type Rot = ObjectSlot['rot'];

/** Dragging moves in steps this big, in inches. */
export const SNAP = 6;

/** On the wall itself, unlike a faucet or sink, which sits in a counter. */
export const hangs = (o: ObjectSlot) => o.mount === 'wall' && o.shape !== 'faucet' && o.shape !== 'sink';

const LIKES_A_WALL = new Set<Shape>(['toilet', 'vanity', 'tub', 'cabinetBase', 'fridge', 'range', 'dishwasher', 'washer', 'dryer']);
const ROUND = new Set<Shape>(['fan', 'ceilingFan', 'ceilingLight']);
const LOPSIDED = new Set<Shape>(['tub', 'tubDoor', 'toilet']);

export const canTurn = (o: ObjectSlot) => !ROUND.has(o.shape);

const find = (room: Room, id: string) => room.slots.find((s): s is ObjectSlot => s.id === id && s.kind === 'object');
const familyOf = (room: Room, id: string) => room.slots.filter((s): s is ObjectSlot => s.kind === 'object' && s.attachTo === id);
const replace = (room: Room, changed: Map<string, ObjectSlot>): Room => ({ ...room, slots: room.slots.map((s) => changed.get(s.id) ?? s) });

/** Distance along the back wall, left to right, that a point sits from an object's middle. */
const alongOf = (rot: Rot, dx: number, dy: number) => ({ 0: dx, 90: dy, 180: -dx, 270: -dy })[rot];

export const canFlip = (room: Room, o: ObjectSlot) =>
  LOPSIDED.has(o.shape) || familyOf(room, o.id).some((c) => Math.abs(alongOf(o.rot, c.x - o.x, c.y - o.y)) > 0.5);

/** Things on a wall never drift off it. */
const pinned = (room: Room, o: ObjectSlot): ObjectSlot =>
  hangs(o) ? { ...o, ...{ 0: { y: 0 }, 90: { x: room.w }, 180: { y: room.d }, 270: { x: 0 } }[o.rot] } : o;

/** Top-down box around every copy. */
export function bounds(o: ObjectSlot, lookup: Lookup) {
  const size = objectSize(o, lookup(o.optionId));
  const boxes = copies(o).map((a) => footprint(o, size, a));
  return {
    x0: Math.min(...boxes.map((b) => b.x)), y0: Math.min(...boxes.map((b) => b.y)),
    x1: Math.max(...boxes.map((b) => b.x + b.w)), y1: Math.max(...boxes.map((b) => b.y + b.h)),
  };
}

function center(o: ObjectSlot, lookup: Lookup) {
  const f = footprint(o, { w: 0, d: objectSize(o, lookup(o.optionId)).d });
  return { x: f.x + f.w / 2, y: f.y + f.h / 2 };
}

/** Middle of the back edge, for an object centered on a point. */
function anchorAt(c: { x: number; y: number }, d: number, rot: Rot) {
  return { 0: { x: c.x, y: c.y - d / 2 }, 90: { x: c.x + d / 2, y: c.y }, 180: { x: c.x, y: c.y + d / 2 }, 270: { x: c.x - d / 2, y: c.y } }[rot];
}

/** Put an object somewhere, inside the walls, bringing attached pieces along. Its back grabs a wall that is close. */
function seat(room: Room, o: ObjectSlot, lookup: Lookup, x: number, y: number, rot: Rot): Room {
  const at = { ...o, x, y, rot };
  const b = bounds(at, lookup);
  const fit = (lo: number, hi: number, max: number) => (hi - lo > max ? 0 : Math.max(-lo, Math.min(max - hi, 0)));
  at.x += fit(b.x0, b.x1, room.w);
  at.y += fit(b.y0, b.y1, room.d);
  if (o.mount === 'floor') {
    const side = backSide(at);
    const away = wallGap(room, at, side) - wallGap(room, o, side);
    // Pulling it straight off the wall is deliberate, even by an inch.
    const pulled = rot === o.rot && away > 0 && away > Math.abs(alongWall(room, at, side) - alongWall(room, o, side));
    if (!pulled && Math.abs(wallGap(room, at, side)) < 4) Object.assign(at, { N: { y: 0 }, E: { x: room.w }, S: { y: room.d }, W: { x: 0 } }[side]);
  }
  const changed = new Map([[o.id, pinned(room, at)]]);
  const turns = ((rot - o.rot + 360) % 360) / 90;
  for (const c of familyOf(room, o.id)) {
    let dx = c.x - o.x, dy = c.y - o.y;
    // A quarter turn clockwise on screen takes (x, y) to (-y, x).
    for (let i = 0; i < turns; i++) [dx, dy] = [-dy, dx];
    changed.set(c.id, pinned(room, { ...c, x: at.x + dx, y: at.y + dy, rot: ((c.rot + turns * 90) % 360) as Rot }));
  }
  return replace(room, changed);
}

/** Hang something on a wall, so many inches from its left end. Changing walls lets go of whatever it was attached to. */
function hangOn(room: Room, o: ObjectSlot, lookup: Lookup, side: Side, along: number): Room {
  const p = wallToRoom(room, side, along);
  const free = { ...o };
  if (side !== backSide(o)) delete free.attachTo;
  return seat(replace(room, new Map([[o.id, free]])), free, lookup, p.x, p.y, SIDE_ROT[side]);
}

const wallGap = (room: Room, p: { x: number; y: number }, s: Side) => ({ N: p.y, E: room.w - p.x, S: room.d - p.y, W: p.x })[s];
const alongWall = (room: Room, p: { x: number; y: number }, s: Side) => ({ N: p.x, E: p.y, S: room.w - p.x, W: room.d - p.y })[s];

/** Slide without turning. */
export function moveOnFloor(room: Room, id: string, lookup: Lookup, dx: number, dy: number): Room {
  const o = find(room, id);
  return !o || o.locked ? room : seat(room, o, lookup, o.x + dx, o.y + dy, o.rot);
}

/** Drag seen from above. Things on walls go to the nearest wall; fixtures turn their back to a wall they reach. */
export function dragInPlan(room: Room, id: string, lookup: Lookup, dx: number, dy: number, snap = 0): Room {
  const o = find(room, id);
  if (!o || o.locked) return room;
  if (snap) { dx = steady(dx); dy = steady(dy); }
  const moved = freeDrag(room, o, lookup, dx, dy);
  if (!snap) return moved;
  const turned = find(moved, id)!.rot !== o.rot;
  return snapObject(moved, id, lookup, snap, turned || dx !== 0, turned || dy !== 0);
}

function freeDrag(room: Room, o: ObjectSlot, lookup: Lookup, dx: number, dy: number): Room {
  const own = backSide(o);
  if (hangs(o)) {
    const p = { x: o.x + dx, y: o.y + dy };
    const side = nearestWall(room, p, own, 5);
    return hangOn(room, o, lookup, side, alongWall(room, p, side));
  }
  if (LIKES_A_WALL.has(o.shape) && !o.attachTo) {
    const c = center(o, lookup), d = objectSize(o, lookup(o.optionId)).d;
    const p = { x: c.x + dx, y: c.y + dy };
    const side = nearestWall(room, p, own, 0);
    if (wallGap(room, p, own) > d / 2 + 6 && wallGap(room, p, side) < d / 2 + 4) {
      const rot = SIDE_ROT[side], a = anchorAt(p, d, rot);
      return seat(room, o, lookup, a.x, a.y, rot);
    }
  }
  return moveOnFloor(room, o.id, lookup, dx, dy);
}

/** The wall a point is closest to. Its own wall wins by a little, so it doesn't jump in corners. */
const nearestWall = (room: Room, p: { x: number; y: number }, own: Side, stay: number) =>
  [...SIDES].sort((a, b) => wallGap(room, p, a) - (a === own ? stay : 0) - (wallGap(room, p, b) - (b === own ? stay : 0)))[0];

/** A hand drifts a little sideways. Don't let that nudge things out of line. */
const steady = (n: number) => (Math.abs(n) < 3 ? 0 : n);

/** Slide along the wall, and up or down for things hung on it. */
export function moveOnWall(room: Room, id: string, lookup: Lookup, along: number, up: number, snap = 0): Room {
  const o = find(room, id);
  if (!o || o.locked) return room;
  if (snap) { along = steady(along); up = steady(up); }
  const v = { 0: [1, 0], 90: [0, 1], 180: [-1, 0], 270: [0, -1] }[o.rot];
  let moved = along ? moveOnFloor(room, id, lookup, v[0] * along, v[1] * along) : room;
  if (snap && along) moved = snapObject(moved, id, lookup, snap, v[0] !== 0, v[1] !== 0);
  if (o.mount !== 'wall' || !up) return moved;
  const h = objectSize(o, lookup(o.optionId)).h;
  const to = snap ? Math.round((o.elev + up) / snap) * snap : o.elev + up;
  const elev = Math.max(0, Math.min(Math.max(room.ceiling.low, room.ceiling.high) - h, to));
  return { ...moved, slots: moved.slots.map((s) => (s.id === id && s.kind === 'object' ? { ...s, elev } : s)) };
}

/* ---------- Doors and windows ---------- */

const withOpening = (room: Room, next: Opening): Room => ({ ...room, openings: room.openings.map((o) => (o.id === next.id ? next : o)) });

/** Put one end of something at a distance along a wall, on the steps or against whatever is close. */
function settle(room: Room, lookup: Lookup, self: string, side: Side, x: number, w: number, z: [number, number], snap: number): number {
  const L = wallLength(room, side);
  const inside = (n: number) => Math.max(0, Math.min(L - w, n));
  if (!snap) return inside(x);
  const near = wallBoxes(room, side, lookup).filter((b) => b.id !== self && b.z0 < z[1] && b.z1 > z[0]);
  return inside(pickStep(x, w, L, snap, near.map((b) => [b.a0, b.a1])));
}

/** A door or window seen from above goes to the nearest wall. */
export function dragOpening(room: Room, id: string, lookup: Lookup, dx: number, dy: number, snap = 0): Room {
  const o = room.openings.find((x) => x.id === id);
  if (!o) return room;
  const c = wallToRoom(room, o.wall, o.x + o.w / 2);
  const p = { x: c.x + dx, y: c.y + dy };
  const wall = nearestWall(room, p, o.wall, 8);
  const x = settle(room, lookup, id, wall, alongWall(room, p, wall) - o.w / 2, o.w, [o.sill, o.sill + o.h], snap);
  return withOpening(room, { ...o, wall, x });
}

/** Facing the wall: along it, and up or down for windows. */
export function slideOpening(room: Room, id: string, lookup: Lookup, along: number, up: number, snap = 0): Room {
  const o = room.openings.find((x) => x.id === id);
  if (!o) return room;
  if (snap) { along = steady(along); up = steady(up); }
  const top = Math.max(room.ceiling.low, room.ceiling.high);
  const to = o.sill + up;
  const sill = o.kind !== 'window' || !up ? o.sill : Math.max(0, Math.min(top - o.h, snap ? Math.round(to / snap) * snap : to));
  return withOpening(room, { ...o, sill, x: along ? settle(room, lookup, id, o.wall, o.x + along, o.w, [sill, sill + o.h], snap) : o.x });
}

/** Cut a new door or window into this wall, or the next one round with a gap it fits. */
export function addOpening(room: Room, id: string, kind: Opening['kind'], wall: Side, lookup: Lookup): Room {
  const size = { door: { w: 30, h: 80, sill: 0 }, window: { w: 36, h: 36, sill: 44 }, cased: { w: 36, h: 80, sill: 0 } }[kind];
  const place = (side: Side, x: number): Room => ({ ...room, openings: [...room.openings, { id, kind, wall: side, x, ...size, w: Math.min(size.w, wallLength(room, side)) }] });
  const around: Side[] = ['N', 'E', 'S', 'W'], first = around.indexOf(wall), walls = [...around.slice(first), ...around.slice(0, first)];
  const openingIds = new Set(room.openings.map((o) => o.id));
  // A wall with nothing in the way if there is one, or else just clear of the other doors and windows.
  for (const all of [true, false]) {
    for (const side of walls) {
      const taken = wallBoxes(room, side, lookup).filter((b) => all || openingIds.has(b.id));
      for (let x = SNAP; x + size.w <= wallLength(room, side); x += SNAP) {
        if (taken.every((b) => b.a1 <= x || b.a0 >= x + size.w || b.z1 <= size.sill || b.z0 >= size.sill + size.h)) return place(side, x);
      }
    }
  }
  return place(wall, 0);
}

/** Move one rectangle of a wall area, such as accent paper or a tub surround. */
export function slideZone(room: Room, id: string, index: number, lookup: Lookup, along: number, up: number, snap = 0): Room {
  const z = room.slots.find((s): s is ZoneSlot => s.id === id && s.kind === 'zone'), r = z?.rects[index];
  if (!z || !r) return room;
  if (snap) { along = steady(along); up = steady(up); }
  const L = wallLength(room, r.wall), H = Math.max(room.ceiling.low, room.ceiling.high);
  let x = r.x + along, y = r.y + up;
  if (snap && along) {
    const openingIds = new Set(room.openings.map((o) => o.id));
    // Line up with what it goes around: the ends of the tub, the edge of a door.
    const ends = wallBoxes(room, r.wall, lookup).filter((b) => b.z0 === 0 || openingIds.has(b.id)).flatMap((b) => [b.a0, b.a1, b.a0 - r.w, b.a1 - r.w]);
    const close = ends.filter((v) => Math.abs(v - x) <= 2).sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0];
    x = close ?? pickStep(x, r.w, L, snap, []);
  }
  if (snap && up) y = H - (y + r.h) < 3 ? H - r.h : Math.round(y / snap) * snap;
  const next = { ...r, x: Math.max(0, Math.min(Math.max(0, L - r.w), x)), y: Math.max(0, Math.min(Math.max(0, H - r.h), y)) };
  return { ...room, slots: room.slots.map((s) => (s === z ? { ...z, rects: z.rects.map((q, i) => (i === index ? next : q)) } : s)) };
}

/* ---------- Snapping ---------- */

/** Where the low end should go: against a wall or neighbor that's close, otherwise on the nearest step. */
function pickStep(lo: number, size: number, max: number, snap: number, others: [number, number][]): number {
  const flush = [0, max - size, ...others.flatMap(([a, b]) => [a - size, b])];
  const best = flush.sort((a, b) => Math.abs(a - lo) - Math.abs(b - lo))[0];
  const step = Math.round(lo / snap) * snap;
  return Math.abs(best - lo) <= 2.5 ? best : step;
}

function snapObject(room: Room, id: string, lookup: Lookup, snap: number, onX: boolean, onY: boolean): Room {
  const o = find(room, id)!;
  const b = bounds(o, lookup);
  const upright = o.rot % 180 === 0;
  let dx = 0, dy = 0;
  const parent = o.attachTo ? find(room, o.attachTo) : undefined;
  if (parent && parent.rot === o.rot) {
    // Centered on what it belongs to, or a whole number of steps to one side.
    const off = alongOf(o.rot, o.x - parent.x, o.y - parent.y);
    const fix = Math.round(off / snap) * snap - off;
    const v = { 0: [1, 0], 90: [0, 1], 180: [-1, 0], 270: [0, -1] }[o.rot];
    dx = v[0] * fix; dy = v[1] * fix;
  } else if (o.mount === 'ceiling') {
    const mid = (v: number, max: number) => (Math.abs(v - max / 2) <= 2.5 ? max / 2 : Math.round(v / snap) * snap) - v;
    dx = mid((b.x0 + b.x1) / 2, room.w); dy = mid((b.y0 + b.y1) / 2, room.d);
  } else {
    const mine = box3(room, o, lookup);
    const near = solids(room, lookup).filter((n) => !sameFamily(room, o, n.id) && n.z0 < mine.z1 && n.z1 > mine.z0);
    if (!hangs(o) || upright) dx = pickStep(b.x0, b.x1 - b.x0, room.w, snap, near.filter((n) => n.only !== 'y' && n.y0 < b.y1 - 0.5 && n.y1 > b.y0 + 0.5).map((n) => [n.x0, n.x1])) - b.x0;
    if (!hangs(o) || !upright) dy = pickStep(b.y0, b.y1 - b.y0, room.d, snap, near.filter((n) => n.only !== 'x' && n.x0 < b.x1 - 0.5 && n.x1 > b.x0 + 0.5).map((n) => [n.y0, n.y1])) - b.y0;
  }
  if (!onX) dx = 0;
  if (!onY) dy = 0;
  if (!dx && !dy) return room;
  const changed = new Map([o, ...familyOf(room, id)].map((s) => [s.id, pinned(room, { ...s, x: s.x + dx, y: s.y + dy })]));
  return replace(room, changed);
}

/* ---------- Distances ---------- */

interface Solid { id: string; x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; /** A door or window: only in the way along its own wall. */ only?: 'x' | 'y' }

function box3(room: Room, o: ObjectSlot, lookup: Lookup): Solid {
  const size = objectSize(o, lookup(o.optionId)), z0 = objectElev(room, o, size);
  return { id: o.id, ...bounds(o, lookup), z0, z1: z0 + size.h };
}

/** Doors and windows count as a few inches deep, so things against the wall are measured to them. */
function openingBox(room: Room, o: Opening): Solid {
  const a = wallToRoom(room, o.wall, o.x), b = wallToRoom(room, o.wall, o.x + o.w);
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
  const deep = { N: { y1: 3 }, S: { y0: room.d - 3 }, W: { x1: 3 }, E: { x0: room.w - 3 } }[o.wall];
  return { id: o.id, x0, x1, y0, y1, ...deep, z0: o.sill, z1: o.sill + o.h, only: o.wall === 'N' || o.wall === 'S' ? 'x' : 'y' };
}

const solids = (room: Room, lookup: Lookup): Solid[] => [
  ...room.slots.filter((s): s is ObjectSlot => s.kind === 'object' && isDrawn(s, lookup(s.optionId))).map((s) => box3(room, s, lookup)),
  ...room.openings.map((o) => openingBox(room, o)),
];

/** Things that move together, or sit in the same spot on purpose. */
function sameFamily(room: Room, o: ObjectSlot, other: string): boolean {
  if (other === o.id) return true;
  const n = find(room, other);
  return !!n && (n.attachTo === o.id || o.attachTo === n.id || (!!o.attachTo && n.attachTo === o.attachTo));
}

interface WallBox { id: string; a0: number; a1: number; z0: number; z1: number }

/** What stands against or hangs on a wall, in inches from its left end. */
function wallBoxes(room: Room, side: Side, lookup: Lookup): WallBox[] {
  return [
    ...room.slots.filter((s): s is ObjectSlot => s.kind === 'object' && s.mount !== 'ceiling' && backSide(s) === side && isDrawn(s, lookup(s.optionId))).flatMap((s) => {
      const size = objectSize(s, lookup(s.optionId)), z0 = objectElev(room, s, size);
      return copies(s).map((c) => ({ id: s.id, a0: wallX(room, s) + c - size.w / 2, a1: wallX(room, s) + c + size.w / 2, z0, z1: z0 + size.h }));
    }),
    ...room.openings.filter((o) => o.wall === side).map((o) => ({ id: o.id, a0: o.x, a1: o.x + o.w, z0: o.sill, z1: o.sill + o.h })),
  ];
}

/** A measured line. In a plan, y goes down from the top wall; facing a wall, y goes up from the floor. */
export interface Distance { x1: number; y1: number; x2: number; y2: number; length: number }

interface Span { lo: number; hi: number; from: number; to: number }

/** Nearest thing on each side along one axis, or the end of the room. */
function sideways(me: Span, others: Span[], max: number) {
  const beside = others.filter((n) => n.from < me.to - 0.25 && n.to > me.from + 0.25);
  const before = beside.filter((n) => n.hi <= me.lo + 0.05).sort((a, b) => b.hi - a.hi)[0];
  const after = beside.filter((n) => n.lo >= me.hi - 0.05).sort((a, b) => a.lo - b.lo)[0];
  // Draw the line where both really face each other.
  const at = (n?: Span) => (n ? (Math.max(n.from, me.from) + Math.min(n.to, me.to)) / 2 : (me.from + me.to) / 2);
  return [
    { from: before?.hi ?? 0, to: me.lo, at: at(before) },
    { from: me.hi, to: after?.lo ?? max, at: at(after) },
  ].filter((d) => d.to - d.from > 0.2);
}

/** From above: how far something is from its neighbors, or from the wall where there are none. */
export function planDistances(room: Room, id: string, lookup: Lookup): Distance[] {
  const o = find(room, id), opening = room.openings.find((x) => x.id === id);
  const me = o ? box3(room, o, lookup) : opening && openingBox(room, opening);
  if (!me) return [];
  const others = solids(room, lookup).filter((n) => n.id !== id && !(o && sameFamily(room, o, n.id)) && n.z0 < me.z1 - 0.25 && n.z1 > me.z0 + 0.25);
  const across = sideways({ lo: me.x0, hi: me.x1, from: me.y0, to: me.y1 }, others.filter((n) => n.only !== 'y').map((n) => ({ lo: n.x0, hi: n.x1, from: n.y0, to: n.y1 })), room.w)
    .map((d) => ({ x1: d.from, x2: d.to, y1: d.at, y2: d.at, length: d.to - d.from }));
  const down = sideways({ lo: me.y0, hi: me.y1, from: me.x0, to: me.x1 }, others.filter((n) => n.only !== 'x').map((n) => ({ lo: n.y0, hi: n.y1, from: n.x0, to: n.x1 })), room.d)
    .map((d) => ({ y1: d.from, y2: d.to, x1: d.at, x2: d.at, length: d.to - d.from }));
  if (!opening) return [...across, ...down];
  // Drawn a little way into the room, so the numbers don't sit on the wall.
  if (opening.wall === 'N' || opening.wall === 'S') { const y = opening.wall === 'N' ? 8 : room.d - 4; return across.map((l) => ({ ...l, y1: y, y2: y })); }
  const x = opening.wall === 'W' ? 4 : room.w - Math.max(14, room.w * 0.1);
  return down.map((l) => ({ ...l, x1: x, x2: x }));
}

/** Facing a wall: how far something is from what is beside, above and below it. */
export function wallDistances(room: Room, side: Side, id: string, lookup: Lookup): Distance[] {
  const boxes = wallBoxes(room, side, lookup);
  const mine = boxes.filter((b) => b.id === id);
  const z = room.slots.find((s): s is ZoneSlot => s.id === id && s.kind === 'zone')?.rects.find((r) => r.wall === side);
  if (!mine.length && !z) return [];
  const me = z
    ? { a0: z.x, a1: z.x + z.w, z0: z.y, z1: z.y + z.h }
    : { a0: Math.min(...mine.map((b) => b.a0)), a1: Math.max(...mine.map((b) => b.a1)), z0: mine[0].z0, z1: mine[0].z1 };
  const o = find(room, id);
  const others = z ? boxes.filter((b) => room.openings.some((q) => q.id === b.id)) : boxes.filter((b) => b.id !== id);
  const across = sideways({ lo: me.a0, hi: me.a1, from: me.z0, to: me.z1 }, others.map((n) => ({ lo: n.a0, hi: n.a1, from: n.z0, to: n.z1 })), wallLength(room, side))
    .map((d) => ({ x1: d.from, x2: d.to, y1: d.at, y2: d.at, length: d.to - d.from }));
  if (o?.mount === 'floor') return across;
  const top = wallTop(room, side, (me.a0 + me.a1) / 2);
  const tall = sideways({ lo: me.z0, hi: me.z1, from: me.a0, to: me.a1 }, others.map((n) => ({ lo: n.z0, hi: n.z1, from: n.a0, to: n.a1 })), top)
    .map((d) => ({ y1: d.from, y2: d.to, x1: d.at, x2: d.at, length: d.to - d.from }));
  return [...across, ...tall];
}

/** Turn on the spot. Things on a wall go to the wall on that side of the room instead. */
export function turnTo(room: Room, id: string, lookup: Lookup, rot: Rot): Room {
  const o = find(room, id);
  if (!o || o.locked || o.rot === rot) return room;
  if (hangs(o)) {
    const side = SIDES.find((s) => SIDE_ROT[s] === rot)!;
    return hangOn(room, o, lookup, side, Math.round((wallX(room, o) / wallLength(room, backSide(o))) * wallLength(room, side) * 2) / 2);
  }
  const a = anchorAt(center(o, lookup), objectSize(o, lookup(o.optionId)).d, rot);
  return seat(room, o, lookup, a.x, a.y, rot);
}

export function turnBy(room: Room, id: string, lookup: Lookup, quarters: 1 | -1): Room {
  const o = find(room, id);
  return o ? turnTo(room, id, lookup, ((o.rot + quarters * 90 + 360) % 360) as Rot) : room;
}

/** Swap left and right, such as which end of the tub has the drain. Attached pieces change ends too. */
export function flipObject(room: Room, id: string): Room {
  const o = find(room, id);
  if (!o || o.locked) return room;
  const swap = (s: ObjectSlot): ObjectSlot => { const n = { ...s, flip: true }; if (s.flip) delete (n as ObjectSlot).flip; return n; };
  const changed = new Map([[id, swap(o)]]);
  const v = { 0: [1, 0], 90: [0, 1], 180: [-1, 0], 270: [0, -1] }[o.rot];
  for (const c of familyOf(room, id)) {
    const a = alongOf(o.rot, c.x - o.x, c.y - o.y);
    changed.set(c.id, { ...swap(c), x: c.x - 2 * a * v[0], y: c.y - 2 * a * v[1] });
  }
  return replace(room, changed);
}
