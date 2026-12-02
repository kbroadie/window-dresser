import { backSide, copies, footprint, objectSize, SIDE_ROT, wallLength, wallToRoom, wallX, type Lookup } from './geometry';
import { SIDES, type ObjectSlot, type Room, type Shape, type Side } from './types';

/** Moving, turning and flipping things. Works in inches, so any view can use it. */

type Rot = ObjectSlot['rot'];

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
export function dragInPlan(room: Room, id: string, lookup: Lookup, dx: number, dy: number): Room {
  const o = find(room, id);
  if (!o || o.locked) return room;
  const own = backSide(o);
  const nearest = (p: { x: number; y: number }, stay: number) =>
    [...SIDES].sort((a, b) => wallGap(room, p, a) - (a === own ? stay : 0) - (wallGap(room, p, b) - (b === own ? stay : 0)))[0];
  if (hangs(o)) {
    const p = { x: o.x + dx, y: o.y + dy };
    const side = nearest(p, 5);
    return hangOn(room, o, lookup, side, alongWall(room, p, side));
  }
  if (LIKES_A_WALL.has(o.shape) && !o.attachTo) {
    const c = center(o, lookup), d = objectSize(o, lookup(o.optionId)).d;
    const p = { x: c.x + dx, y: c.y + dy };
    const side = nearest(p, 0);
    if (wallGap(room, p, own) > d / 2 + 6 && wallGap(room, p, side) < d / 2 + 4) {
      const rot = SIDE_ROT[side], a = anchorAt(p, d, rot);
      return seat(room, o, lookup, a.x, a.y, rot);
    }
  }
  return moveOnFloor(room, id, lookup, dx, dy);
}

/** Slide along the wall, and up or down for things hung on it. */
export function moveOnWall(room: Room, id: string, lookup: Lookup, along: number, up: number): Room {
  const o = find(room, id);
  if (!o || o.locked) return room;
  const v = { 0: [1, 0], 90: [0, 1], 180: [-1, 0], 270: [0, -1] }[o.rot];
  const moved = moveOnFloor(room, id, lookup, v[0] * along, v[1] * along);
  if (o.mount !== 'wall' || !up) return moved;
  const h = objectSize(o, lookup(o.optionId)).h;
  const elev = Math.max(0, Math.min(Math.max(room.ceiling.low, room.ceiling.high) - h, o.elev + up));
  return { ...moved, slots: moved.slots.map((s) => (s.id === id && s.kind === 'object' ? { ...s, elev } : s)) };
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
