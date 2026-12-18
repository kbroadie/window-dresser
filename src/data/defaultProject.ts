import { openingRooms } from '../model/apply';
import { IN_WALL, offWallOf, VENT_HOLE } from '../model/categories';
import { makeLookup } from '../model/lookup';
import { blockedBy, placeAt, rotFrom } from '../model/place';
import { faces, isFlat, onHouseFloor } from '../model/structure';
import { alongOf, corners, COUNTER_FRONT, frontOf, into, middle, mountOf } from '../model/things';
import { carry, houseAt, thingsIn } from '../io/carry';
import type { House, HouseKind, Opening, Option, Project, Thing, Wall } from '../model/types';
import { defaultHouse, PLAN, thing } from './house';
import { PHOTO_TILES, sampleId } from './samples';
import seed from './seed.json';

/** Products picked out for the house. */
export const SEED_OPTIONS = seed as unknown as Option[];

/** The white cabinet with drawers from the entry, kept to place again when decorating. */
export const ENTRY_CABINET: Option = {
  id: 'mine-entry-cabinet', category: 'Cabinets', name: 'White entry cabinet with drawers', swatch: 'hsl(45, 16%, 95%)',
  sizeIn: { w: 63, h: 36 }, depthIn: 22, notes: 'Stood against the north wall of the entry, to place again.',
};

/** Every product to start with: the ones picked out, the entry cabinet, and the tile panels from your photos. */
export const startingCatalog = (): Option[] => structuredClone([...SEED_OPTIONS, ENTRY_CABINET, ...PHOTO_TILES]);

/** The slab under the carpet and tile, patched and sealed. */
export const SLAB = sampleId('Floor', 'Sealed concrete slab');
/** White oak boards, the floor the stripped house starts with now, over the slab. */
export const OAK_FLOOR = sampleId('Floor', 'White oak engineered hardwood, 7.5 x 72 in.');
/** The planned cabinets: white oak shaker doors with no knobs or handles, under white quartz. */
export const SHAKER = sampleId('Cabinets', 'White oak shaker cabinets, no handles'), WHITE_TOP = sampleId('Countertop', 'White quartz, no veins');
/** The white quartz the counters had through plan 32, with a faint vein to it. */
const VEINED_TOP = sampleId('Countertop', 'White quartz');
/** The fridge that may stay, in stainless steel, and in the white it is now. */
export const STEEL_FRIDGE = sampleId('Refrigerator', 'Frigidaire top freezer fridge, stainless steel');
const WHITE_FRIDGE = sampleId('Refrigerator', 'Frigidaire top freezer fridge, white, here now');
/** A hood insert in a white oak shaker cover, like the cabinets, which plan 33 had, and the stainless hood under a cupboard after. */
export const HOOD_COVER = sampleId('Range hood', 'White oak shaker hood cover over a stainless insert'), UNDER_HOOD = sampleId('Range hood', 'Stainless under-cabinet hood');
export const SHAKER_UPPER = sampleId('Cupboards', 'White oak shaker cupboards, no handles'), SHAKER_TALL = sampleId('Tall cabinet', 'White oak shaker tall cabinets, no handles');
/** Through this plan the stripped house was bare slab, and its cabinets were plain, with a plain sink cabinet. */
const PLAIN = 28;
/** Through this plan the sink cabinet's counter stopped at its end, and there were no cupboards. */
const SHORT_TOP = 29;
/** Through this plan the kitchen had three cupboards around the range, the right one over the A/C grille, and no corner cabinet, fridge or coffee nook. */
const GRID = 30;
/** Through this plan the blind corner cabinet stood in the corner, and counters hung 1 1/2 in. past the cabinets. */
const PULLED = 31;
/** Through this plan there was a cupboard over the range and no hood, the counters had a faint vein, and the fridge was white. */
const HOODED = 32;
/** Through this plan the counter hung over the corner, with fillers right of the range, a 24 in. corner cupboard, and the hood in a wood cover. */
const SPACED = 33;
/** Through this plan the counters hung 1 1/4 in. past the boxes in front. */
const FRONTED = 34;
/** Through this plan the fridge's wall had no end panel. */
const FRIDGED = 35, FRAMED = 36;

/** Through this plan the stripped house had its half walls cut down this low, to carry a counter. Now they are as tall as they are, in both houses. */
const CUT = 21, CUT_TO = 34.5;
/** The half walls as the stripped house had them then: the long one as thick as the wall it carries on from, and the one at its end reaching the middle of it. */
const pony = (w: Wall, beside?: Wall): Wall => {
  if (w.id !== 'bar' && w.id !== 'bar-end') return w;
  const low = { ...w, h: CUT_TO };
  if (!beside) return low;
  const x = beside.a[0];
  return w.id === 'bar' ? { ...low, a: [x, w.a[1]], b: [x, w.b[1]], t: beside.t } : { ...low, b: [x, w.b[1]] };
};
/** Through this plan the stripped house had no air vents, switches or outlets. */
const UNWIRED = 23;
const besideBar = (walls: Wall[]) => walls.find((w) => w.id === 'kitchen-family');
export const PLANNED_RANGE = 'planned-range';
/** The Samsung slide-in gas range, with its controls on the front, centered under the hole for the hood's duct and standing off that wall as a range does. */
const rangeUnder = (h: House): Thing[] => {
  const hole = h.things.find((t) => t.id === 'hood-hole');
  if (!hole) return [];
  const f = frontOf(hole.rot), gap = offWallOf('Range');
  return [thing('Range', hole.x + f.x * gap, hole.y + f.y * gap, hole.rot, { id: PLANNED_RANGE, optionId: sampleId('Range', 'Samsung slide-in gas range, stainless'), size: { w: 29.9375, d: 26.4375, h: 36.25 } })];
};
/** How far along the wall something has its back to it is, counted left to right as you face it. */
const alongIs = (t: { x: number; y: number; rot: number }) => { const a = alongOf(t.rot); return t.x * a.x + t.y * a.y; };
/** The spot on the same wall as something, at a distance along it counted the same way. */
const alongTo = (t: { x: number; y: number; rot: number }, u: number) => { const a = alongOf(t.rot), by = u - alongIs(t); return { x: snap(t.x + a.x * by), y: snap(t.y + a.y * by) }; };
/** Rid of what is left over from working it out, below a millionth of an inch. */
const snap = (v: number) => Math.round(v * 2 ** 20) / 2 ** 20;
/** Where the nearest wall across the way is, along the wall something has its back to, to its left (-1) or right (1) as you face it. */
function wallBeside(h: House, t: { x: number; y: number; rot: number }, side: -1 | 1): number | undefined {
  const a = alongOf(t.rot), f = frontOf(t.rot), across = Math.abs(a.x) > 0.5, k = across ? a.x : a.y, here = alongIs(t), probe = across ? t.y + f.y : t.x + f.x;
  return faces(h).filter((q) => isFlat(q.wall) !== across && (q.side === '+' ? 1 : -1) * k * side < 0 && q.strips.some((s) => probe > s.c0 && probe < s.c1))
    .map((q) => q.at * k).filter((u) => (u - here) * side > 0).sort((m, n) => Math.abs(m - here) - Math.abs(n - here))[0];
}

export const PLANNED_SPICE = 'planned-spice';
/** A 9 in. pull-out cabinet to the left of the range, as you face it, against the wall there and with its back to the hood's wall. */
const spiceBeside = (h: House): Thing[] => {
  const hole = h.things.find((t) => t.id === 'hood-hole'), left = hole && wallBeside(h, hole, -1);
  if (!hole || left === undefined) return [];
  return [thing('Cabinets', ...xy(alongTo(hole, left + 4.5)), hole.rot, { id: PLANNED_SPICE, piece: 'base-spice', size: { w: 9, d: 24, h: 36 }, custom: true })];
};
const xy = (p: { x: number; y: number }) => [p.x, p.y] as const;
const xyOf = (p: { x: number; y: number }) => ({ x: p.x, y: p.y });

export const PLANNED_UPPER = 'planned-upper';
/**
 * The first cupboards over the range, through plan 30, kept to tell whether a house saved then still has them as they came: 30 in. wide and 21 tall over it,
 * and 36 in. tall beside it, 18 in. wide or as much of that as there was to the next wall, all with their tops at 90 in., over the A/C grille.
 */
const firstUppers = (h: House): Thing[] => {
  const hole = h.things.find((t) => t.id === 'hood-hole');
  if (!hole) return [];
  const here = alongIs(hole), half = 15, side = 18, low = 54, top = low + 36, left = wallBeside(h, hole, -1) ?? -Infinity, right = wallBeside(h, hole, 1) ?? Infinity;
  const lw = Math.min(side, here - half - left), rw = Math.min(side, right - here - half), cup = (id: string, u: number, w: number, height: number, piece: string) =>
    thing('Cupboards', ...xy(alongTo(hole, u)), hole.rot, { id: `${PLANNED_UPPER}-${id}`, piece, size: { w, d: 12, h: height }, custom: true, elev: top - height });
  return [
    ...(lw >= 9 ? [cup('left', here - half - lw / 2, lw, 36, 'wall')] : []),
    cup('hood', here, half * 2, 21, 'wall-short'),
    ...(rw >= 9 ? [cup('right', here + half + rw / 2, rw, 36, 'wall')] : []),
  ];
};
/** Whether a planned thing is still where and as it was planned. */
const same = (t: Thing, w?: Thing) => !!w && t.x === w.x && t.y === w.y && t.rot === w.rot && t.elev === w.elev && t.optionId === w.optionId && t.piece === w.piece && (['w', 'd', 'h'] as const).every((k) => t.size[k] === w.size[k]);
/** A house saved with the first cupboards, as they came, loses them for the ones on the grid. */
const ungridded = (h: House): House => {
  const was = firstUppers(h).map(styled), mine = h.things.filter((t) => was.some((w) => w.id === t.id));
  return mine.length && mine.every((t) => same(t, was.find((w) => w.id === t.id))) ? { ...h, things: h.things.filter((t) => !mine.includes(t)) } : h;
};

/**
 * The kitchen's cabinets line up on one grid. Every box is a whole number of 3 in. steps wide and tall; only the fillers that take up what the walls leave over are not.
 * Across it, the same lines everywhere: the counter at 36 in., the cupboards' bottoms 18 in. over it at 54 and their tops at 84, under the A/C grille over the corner,
 * which starts at 85, and the short cupboards over the range and the fridge between 69 and 84. Up and down, each cupboard's sides are over the sides of the cabinet under it.
 */
const LINE = { under: 54, short: 69, top: 84 };
const down3 = (n: number) => Math.floor(n / 3 + 1e-6) * 3;
const cupboard = (on: Thing, u: number, id: string, piece: string, size: { w: number; d: number; h: number }, elev: number, more: Partial<Thing> = {}): Thing =>
  thing('Cupboards', ...xy(alongTo(on, u)), on.rot, { id, piece, size, custom: true, elev, ...more });
const cabinet = (on: Thing, u: number, id: string, piece: string, w: number, more: Partial<Thing> = {}): Thing =>
  thing('Cabinets', ...xy(alongTo(on, u)), on.rot, { id, piece, size: { w, d: 24, h: 36 }, custom: true, ...more });

export const PLANNED_CORNER = 'planned-corner';
/**
 * The corner between the range and the sink, as it is planned at a plan, the latest unless one is given.
 *
 * On the floor: a blind corner cabinet along the sink's wall, against the sink cabinet, with its blind end toward the corner, and a spacer from the range to it.
 * Its door and drawer have to clear the front of the range, which stands out past the cabinets, so it is the widest one sold in 3 in. steps whose door starts an inch past that,
 * pulled out of the corner as far as that takes, with a spacer behind it to the wall to hold up its counter, which hangs past it only in front. Behind its door, trays swing out of the blind end.
 *
 * On the wall, 30 in. tall from 54 to 84: 9 in. cupboards on both sides of the range, and over the range a 30 by 15 in. one, on the line of the one over the fridge,
 * with the stainless hood under it. The 9 in. one on the right hinges on its right, so its door swings clear of the hood, which stands out past it.
 * Then the corner: a square L, 12 in. deep along each wall, as long as fits in 3 in. steps on the range's wall and 24 in. on the sink's, its two doors folding into the corner
 * over a lazy Susan, with a spacer between it and the 9 in. cupboard so both doors open. On the sink's wall past it, a cupboard as wide as fits up to the sink cabinet.
 *
 * What it was before, to tell a house saved then: through plan 31 the blind cabinet stood in the corner, its door and drawer ran into the range, and the corner cupboard
 * had its door across the corner; through 33 the counter hung over the corner past the blind cabinet, fillers stood right of the range, the corner cupboard was 24 in. each way
 * with a filler and a 15 in. cupboard past it, and through 32 there was the 30 by 15 cupboard over the range, which plan 33 took away for a hood in a wood cover.
 */
const cornerRun = (h: House, plan = PLAN): Thing[] => {
  const hole = h.things.find((t) => t.id === 'hood-hole'), sink = h.things.find((t) => t.id === `${PLANNED_SINK}-cabinet`) ?? sinkBeside(h)[0];
  if (!hole || !sink) return [];
  const here = alongIs(hole), left = wallBeside(h, hole, -1), right = wallBeside(h, hole, 1), corner = wallBeside(h, sink, -1);
  if (left === undefined || right === undefined || corner === undefined) return [];
  const clear = plan > PULLED, spaced = plan > SPACED;
  const slot = 15, deep = 24, end = alongIs(sink) - sink.size.w / 2, range = h.things.find((t) => t.id === PLANNED_RANGE) ?? rangeUnder(h)[0], f = range && frontOf(range.rot);
  const stands = clear && range && f ? alongIs({ x: range.x + f.x * range.size.d, y: range.y + f.y * range.size.d, rot: sink.rot }) + 1 : -Infinity, doorFrom = Math.max(corner + deep, stands);
  const blind = Math.min(48, down3(end - doorFrom + deep)), start = clear ? snap(end - blind) : corner, out = snap(start - corner), door = start + deep, open = blind - deep, gap = snap(door - (corner + deep));
  const fill = right - deep - (here + slot), pull = here - slot - left;
  if (blind < 33 || fill < 0) return [];
  const up = { d: 12, h: 30 }, range30 = cupboard(hole, here, `${PLANNED_UPPER}-range`, 'wall-short', { w: slot * 2, d: 12, h: LINE.top - LINE.short }, LINE.short);
  const lower = [
    cabinet(sink, start + blind / 2, PLANNED_CORNER, 'base-blind', blind, { corner: true, flip: true, ...(out > 0.25 && !spaced ? { over: { left: out, right: 0, front: frontAt(plan), back: 0 } } : {}) }),
    ...(fill > 0.25 ? [cabinet(hole, here + slot + fill / 2, `${PLANNED_CORNER}-filler`, spaced ? 'base-spacer' : 'base', fill)] : []),
    ...(spaced && out > 0.25 ? [cabinet(sink, corner + out / 2, `${PLANNED_CORNER}-spacer`, 'base-spacer', out)] : []),
    ...(pull >= 9 ? [cupboard(hole, left + pull / 2, `${PLANNED_UPPER}-pullout`, 'wall', { ...up, w: pull }, LINE.under)] : []),
  ];
  if (spaced) {
    // The 9 in. right of the range, then the L as long as fits, and a spacer for what is left between them.
    const side = 9, from = here + slot + side, arm = Math.min(24, down3(right - from)), between = snap(right - arm - from), beside = down3(end - (corner + deep));
    return [
      ...lower, range30,
      cupboard(hole, here + slot + side / 2, `${PLANNED_UPPER}-right`, 'wall', { ...up, w: side }, LINE.under, { flip: true }),
      ...(between > 0.25 ? [cupboard(hole, from + between / 2, `${PLANNED_UPPER}-spacer`, 'wall-spacer', { ...up, w: between }, LINE.under)] : []),
      cupboard(hole, right - arm / 2, `${PLANNED_UPPER}-corner`, 'wall-susan', { w: arm, d: deep, h: up.h }, LINE.under, { corner: true }),
      ...(beside >= 9 ? [cupboard(sink, end - beside / 2, `${PLANNED_UPPER}-beside`, 'wall', { ...up, w: beside }, LINE.under)] : []),
    ];
  }
  return [
    ...lower,
    ...(plan > HOODED ? [] : [range30]),
    ...(fill > 0.25 ? [cupboard(hole, here + slot + fill / 2, `${PLANNED_UPPER}-filler`, 'wall', { ...up, w: fill }, LINE.under)] : []),
    cupboard(hole, right - deep / 2, `${PLANNED_UPPER}-corner`, clear ? 'wall-susan' : 'wall-diagonal', { w: deep, d: deep, h: up.h }, LINE.under, { corner: true }),
    ...(gap > 0.25 ? [cupboard(sink, corner + deep + gap / 2, `${PLANNED_UPPER}-gap`, 'wall', { ...up, w: gap }, LINE.under)] : []),
    ...(open >= 9 ? [cupboard(sink, door + open / 2, `${PLANNED_UPPER}-beside`, 'wall', { ...up, w: open }, LINE.under)] : []),
  ];
};
/** A saved house whose planned corner, and hood, are all as they were planned at one plan gets them as planned at another. */
const replanned = (h: House, from: number, to: number, hood = false, make: (h: House, plan: number) => Thing[] = cornerRun, move = (q: House): House => q): House => {
  const was = [...make(h, from), ...(hood ? hoodOver(h, from) : [])].map(styled);
  const mine = h.things.filter((t) => was.some((w) => w.id === t.id));
  if (!was.length || mine.length !== was.length || !mine.every((t) => same(t, was.find((w) => w.id === t.id)))) return h;
  // What else moves for them moves first, so they are laid out around it where it will be.
  const moved = move(h), now = [...make(moved, to), ...(hood ? hoodOver(moved, to) : [])].map(styled);
  const all = { ...moved, things: [...moved.things.filter((t) => !was.some((w) => w.id === t.id)), ...now] }, lookup = makeLookup([]);
  return now.some((t) => blockedBy(all, t, lookup)) ? h : all;
};
/** A house saved with the blind corner cabinet in the corner, as it came, gets it pulled clear of the range, and the cupboards over it to match. */
const recornered = (h: House): House => replanned(h, PULLED, HOODED);
/**
 * A house saved with the counter hanging over the corner, fillers right of the range and a 24 in. corner cupboard gets spacers, the 9 in. cupboard and the L that fits,
 * and the stainless hood under a cupboard in place of the one in a wood cover, or of the cupboard that was over the range before that.
 */
const respaced = (h: House): House => {
  const fromHooded = replanned(h, HOODED, PLAN);
  return fromHooded === h ? replanned(h, SPACED, PLAN, true) : fromHooded;
};
/**
 * Through plan 34 the counters hung 1 1/4 in. past the front of the boxes, and 1 1/2 after. Through plan 31 the sink's alone hung 1 1/2.
 * A house saved before gets 1 1/2 on the planned cabinets whose counters hang the 1 1/4 they were planned with.
 */
const WAS_FRONT = 1.25;
const frontAt = (plan: number) => (plan > PULLED && plan <= FRONTED ? WAS_FRONT : COUNTER_FRONT);
const fronted = (h: House): House => ({ ...h, things: h.things.map((t) => (t.id.startsWith('planned-') && t.over?.front === WAS_FRONT ? { ...t, over: { ...t.over, front: COUNTER_FRONT } } : t)) });

/** The Frigidaire top-freezer fridge, which may stay, where it stands now, on the living room's wall, in stainless steel. Through plan 32 it was white, as it is now. */
const keptFridge = (h: House, plan = PLAN): Thing[] => {
  const was = h.things.find((t) => t.id === 'fridge') ?? defaultHouse().things.find((t) => t.id === 'fridge');
  if (!was) return [];
  const kept = { ...was, optionId: plan > HOODED ? STEEL_FRIDGE : was.optionId }, at = fridgeWall(h, kept, plan);
  // After plan 35, centered in its frame, between the end panel and the wall.
  return [at.framed && at.nook && at.other !== undefined ? { ...kept, ...xyOf(alongTo(kept, at.mid)) } : kept];
};

export const PLANNED_HOOD = 'planned-hood';
/**
 * The range hood, as wide as the range under it: a stainless one 20 in. deep, to reach over the front burners, under the 30 by 15 in. cupboard over the range,
 * its bottom 6 in. under that cupboard's, which puts it 26 3/4 in. over the cooktop, between the 24 and 30 a hood should be. Its duct goes up through the cupboard and back through the hole in the wall.
 * In plan 33 it was an insert in a white oak cover, 21 in. deep, as high as it could be, a whole inch number at most 30 in. over the cooktop, up to the cupboards' line.
 */
export const HOOD = { least: 24, most: 30, tall: 6, d: 20 };
const hoodOver = (h: House, plan = PLAN): Thing[] => {
  const hole = h.things.find((t) => t.id === 'hood-hole'), range = h.things.find((t) => t.id === PLANNED_RANGE) ?? rangeUnder(h)[0];
  if (!hole || !range) return [];
  const w = range.size.w > 30 ? 36 : 30, cooktop = range.elev + range.size.h;
  if (plan <= SPACED) { const bottom = Math.floor(cooktop + HOOD.most); return [{ id: PLANNED_HOOD, category: 'Range hood', optionId: HOOD_COVER, x: hole.x, y: hole.y, rot: hole.rot, elev: bottom, size: { w, d: 21, h: LINE.top - bottom }, custom: true }]; }
  const bottom = LINE.short - HOOD.tall;
  if (bottom - cooktop < HOOD.least || bottom - cooktop > HOOD.most) return [];
  return [{ id: PLANNED_HOOD, category: 'Range hood', optionId: UNDER_HOOD, x: hole.x, y: hole.y, rot: hole.rot, elev: bottom, size: { w, d: HOOD.d, h: HOOD.tall } }];
};
/** And its counters become white quartz with no veins, and the fridge, as it is now or white, stainless steel, unless they were changed. */
const plainer = (h: House): House => ({ ...h, things: h.things.map((t) => (t.id.startsWith('planned-') && t.topId === VEINED_TOP ? { ...t, topId: WHITE_TOP } : t.id === 'fridge' && (t.optionId === null || t.optionId === WHITE_FRIDGE) ? { ...t, optionId: STEEL_FRIDGE } : t)) });
export const PLANNED_COFFEE = 'planned-coffee';
/**
 * The fridge's wall, as one built-in unit between the two walls that end it, as it is planned at a plan, the latest unless one is given.
 * To the left of the fridge, as you face it, against the entry's wall, a coffee nook: a three-drawer cabinet 27 in. deep, as wide in 3 in. steps as fits,
 * with the counter, an open backsplash for the coffee maker, and over it a cupboard on the same lines as the rest. The fridge stands at the furnace closet's wall, and the cupboard over it is 27 in. deep.
 * Between the nook and the fridge, a 3/4 in. end panel of the cabinets' wood from the floor to the cupboards' tops, as deep as the nook's counter, which closes off the counter's end
 * and the side of the cupboard over the fridge, so the fridge stands in a frame of the panel and the wall past it, centered in it. Over the fridge, a 24 in. deep cupboard
 * as wide as the fridge, centered over it, on the line of the one over the range and as tall as clears the fridge. Every cupboard door beside the panel or a wall
 * has a spacer between, so it opens all the way: those over the fridge fill the frame, and the nook's cupboard is 3 in. narrower than its cabinet, with 1 1/2 in. on each side.
 * Through plan 36 the nook was on the fridge's right, where the pantry was, 24 in. deep, the fridge stood at the entry's wall, and the cupboard over it was 24 in. deep.
 * Through plan 35 there was no panel, the fridge stood where it does now, the cupboard over it was centered on it with gaps on both sides, and the nook's cupboard was as wide as its cabinet.
 */
export const PANEL = { thick: 0.75 }, NOOK_SIDES = 1.5, NOOK_DEEP = 27, OVER_FRIDGE = 27;
/**
 * Where the fridge's wall is: which way the nook is from the fridge along it, how deep, its width and the wall it is against,
 * the panel's face toward the fridge, the wall past the fridge, and the middle of the frame between them.
 */
const fridgeWall = (h: House, fridge: Thing, plan: number) => {
  const framed = plan > FRIDGED, s: -1 | 1 = plan > FRAMED ? -1 : 1, deep = plan > FRAMED ? NOOK_DEEP : 24, panel = framed ? PANEL.thick : 0;
  const here = alongIs(fridge), wall = wallBeside(h, fridge, s), other = wallBeside(h, fridge, s > 0 ? -1 : 1);
  // Through plan 36 the nook took what was left between the fridge and the wall. After, the fridge comes to it, so it takes what the whole wall leaves.
  const room = wall === undefined ? 0 : s < 0 && other !== undefined ? Math.abs(wall - other) - fridge.size.w - panel : s * (wall - here) - fridge.size.w / 2 - panel;
  const w = Math.min(36, down3(room)), nook = w >= 12, from = nook ? wall! - s * (w + panel) : here + (s * fridge.size.w) / 2;
  return { framed, s, deep, panel, wall, other, w, nook, from, mid: framed && other !== undefined ? snap((from + other) / 2) : here };
};
const coffeeNook = (h: House, plan = PLAN): Thing[] => {
  const fridge = h.things.find((t) => t.category === 'Refrigerator') ?? keptFridge(h, plan)[0];
  if (!fridge) return [];
  const { framed, s, deep, panel, wall, other, w, nook, from, mid } = fridgeWall(h, fridge, plan), over = down3(LINE.top - fridge.size.h - 1), up = framed ? w - 2 * NOOK_SIDES : w;
  const cup = framed ? mid : alongIs(fridge), gap = other === undefined ? 0 : snap(s * (cup - other) - fridge.size.w / 2), at = wall! - (s * w) / 2;
  const fridgeUp = (u: number, id: string, piece: string, wide: number) => cupboard(fridge, u, id, piece, { w: wide, d: deep === NOOK_DEEP ? OVER_FRIDGE : 24, h: over }, LINE.top - over);
  return [
    ...(nook ? [
      cabinet(fridge, at, PLANNED_COFFEE, 'base-drawers', w, { size: { w, d: deep, h: 36 } }),
      cupboard(fridge, at, `${PLANNED_COFFEE}-upper`, 'wall', { w: up, d: 12, h: 30 }, LINE.under),
      ...(framed ? [
        ...[wall! - (s * NOOK_SIDES) / 2, wall! - s * (w - NOOK_SIDES / 2)].map((u, i) => cupboard(fridge, u, `${PLANNED_COFFEE}-spacer-${i + 1}`, 'wall-spacer', { w: NOOK_SIDES, d: 12, h: 30 }, LINE.under)),
        thing('Tall cabinet', ...xy(alongTo(fridge, wall! - s * (w + panel / 2))), fridge.rot, { id: `${PLANNED_COFFEE}-panel`, piece: 'tall-panel', size: { w: panel, d: deep + COUNTER_FRONT, h: LINE.top }, custom: true }),
      ] : []),
    ] : []),
    ...(over >= 12 ? [fridgeUp(cup, `${PLANNED_UPPER}-fridge`, 'wall-fridge', fridge.size.w)] : []),
    ...(framed && over >= 12 && gap > 0.25 && gap <= 9 ? [
      fridgeUp(cup - s * (fridge.size.w / 2 + gap / 2), `${PLANNED_UPPER}-fridge-spacer-1`, 'wall-spacer', gap),
      fridgeUp(from - (s * gap) / 2, `${PLANNED_UPPER}-fridge-spacer-2`, 'wall-spacer', gap),
    ] : []),
  ];
};
/** A house saved with the fridge's wall as it was through plan 35 gets the panel, the spacers and the fridge centered in its frame, unless that wall or the fridge were changed. */
const framedFridge = (h: House): House => {
  const fridge = h.things.find((t) => t.id === 'fridge'), was = fridge && keptFridge(h, FRIDGED)[0];
  if (!fridge || !was || fridge.x !== was.x || fridge.y !== was.y || fridge.rot !== was.rot) return h;
  const now = replanned(h, FRIDGED, FRAMED, false, coffeeNook);
  return now === h ? h : { ...now, things: now.things.map((t) => (t.id === 'fridge' ? { ...t, ...xyOf(alongTo(t, fridgeWall(now, t, FRAMED).mid)) } : t)) };
};
/** A house saved with the nook on the fridge's right, as it was in plan 36, gets the fridge and the nook swapped and the nook deeper, unless that wall or the fridge were changed. */
const swappedFridge = (h: House): House => {
  const fridge = h.things.find((t) => t.id === 'fridge'), was = fridge && keptFridge(h, FRAMED)[0];
  if (!fridge || !was || fridge.x !== was.x || fridge.y !== was.y || fridge.rot !== was.rot) return h;
  return replanned(h, FRAMED, PLAN, false, coffeeNook, (q) => ({ ...q, things: q.things.map((t) => (t.id === 'fridge' ? { ...t, ...xyOf(alongTo(t, fridgeWall(q, t, PLAN).mid)) } : t)) }));
};
/** The Maytag dishwasher that is staying, where it stands now, under the counter on the family room's wall. With the counter gone, it stands on its own. */
const keptDishwasher = (h: House): Thing[] => {
  const was = h.things.find((t) => t.id === 'dishwasher') ?? defaultHouse().things.find((t) => t.id === 'dishwasher');
  if (!was) return [];
  const { on: _on, ...t } = was;
  return [t];
};

export const PLANNED_SINK = 'planned-sink';
/**
 * A 36 in. sink cabinet to the left of the dishwasher, as you face it, along the same wall. On it, a stainless single-bowl undermount sink,
 * 30 1/2 by 16 1/2 and 9 1/2 deep inside, too wide outside for a 33 in. cabinet, and a stainless gooseneck faucet with one handle on the right.
 */
const sinkBeside = (h: House, front = COUNTER_FRONT): Thing[] => {
  const dw = h.things.find((t) => t.category === 'Dishwasher') ?? keptDishwasher(h)[0];
  if (!dw) return [];
  const w = 36, a = alongOf(dw.rot), by = dw.size.w / 2 + w / 2, lookup = makeLookup([]);
  // Its counter runs on over the dishwasher, to the wall past it if that is right there.
  const edge = alongIs(dw) - dw.size.w / 2, past = wallBeside(h, dw, 1), over = past !== undefined && past - edge <= dw.size.w + 1 ? past - edge : dw.size.w;
  const cabinet = thing('Cabinets', dw.x - a.x * by, dw.y - a.y * by, dw.rot, { id: `${PLANNED_SINK}-cabinet`, piece: 'base-sink', size: { w, d: 24, h: 36 }, custom: true, over: { left: 0, right: over, front, back: 0 } });
  const on = { ...h, things: [...h.things, cabinet] }, m = middle(cabinet, 24), aim = { x: m.x, y: m.y, z: 36, thing: cabinet.id };
  const sink = placeAt(on, thing('Kitchen sink', m.x, m.y, dw.rot, { id: PLANNED_SINK, optionId: sampleId('Kitchen sink', 'Stainless single-bowl undermount sink'), size: { w: 32.5, d: 18.5, h: 9.5 } }), aim, lookup).thing;
  const faucet = placeAt(on, thing('Kitchen faucet', m.x, m.y, dw.rot, { id: `${PLANNED_SINK}-faucet`, optionId: sampleId('Kitchen faucet', 'Stainless gooseneck faucet, single handle on the right'), size: { w: 10, d: 10, h: 16 } }), aim, lookup).thing;
  return [cabinet, sink, faucet];
};

/** What the stripped house has gained for its kitchen, each after the plan it came in, and how to tell a house already has one of its own. */
// One that was later taken out again has the plan it went with: it is only ever in a house saved in between.
// What it makes is as it was planned at the plan given, the latest unless one is.
const ADDED: { after: number; until?: number; make: (h: House, plan?: number) => Thing[]; has: (h: House) => boolean }[] = [
  { after: 24, make: rangeUnder, has: (h) => h.things.some((t) => t.category === 'Range') },
  { after: 25, make: spiceBeside, has: (h) => h.things.some((t) => t.id === PLANNED_SPICE) },
  { after: 26, make: keptDishwasher, has: (h) => h.things.some((t) => t.category === 'Dishwasher') },
  { after: 27, make: (h, plan = PLAN) => sinkBeside(h, frontAt(plan)), has: (h) => h.things.some((t) => t.category === 'Kitchen sink') },
  { after: SHORT_TOP, until: GRID, make: firstUppers, has: (h) => h.things.some((t) => t.category === 'Cupboards') },
  { after: GRID, make: (h, plan = PLAN) => keptFridge(h, plan), has: (h) => h.things.some((t) => t.category === 'Refrigerator') },
  { after: GRID, make: (h, plan = PLAN) => cornerRun(h, plan), has: (h) => h.things.some((t) => t.id === PLANNED_CORNER) },
  { after: GRID, make: (h, plan = PLAN) => coffeeNook(h, plan), has: (h) => h.things.some((t) => t.id === PLANNED_COFFEE) },
  { after: HOODED, make: (h, plan = PLAN) => hoodOver(h, plan), has: (h) => h.things.some((t) => t.category === 'Range hood') },
];
const planned = (h: House, plan: number): Thing[] => ADDED.filter((a) => plan > a.after && plan <= (a.until ?? Infinity)).flatMap((a) => a.make(h, plan)).map((t) => (plan > PLAIN ? styled(t) : t)).map((t) => (plan > SHORT_TOP ? t : shortTop(t))).map((t) => (plan > HOODED || t.topId !== WHITE_TOP ? t : { ...t, topId: VEINED_TOP }));
/** A planned cabinet or cupboard in shaker white oak, the cabinets under a white counter, and the sink cabinet with tilt-out trays. */
const styled = (t: Thing): Thing => !t.id.startsWith('planned-') ? t
  : t.category === 'Cabinets' ? { ...t, optionId: SHAKER, topId: WHITE_TOP, ...(t.piece === 'base-sink' ? { piece: 'base-sink-tilt' } : {}) }
  : t.category === 'Cupboards' ? { ...t, optionId: SHAKER_UPPER } : t.category === 'Tall cabinet' ? { ...t, optionId: SHAKER_TALL } : t;
const shortTop = (t: Thing): Thing => { if (t.id !== `${PLANNED_SINK}-cabinet`) return t; const { over: _over, ...rest } = t; return rest; };
/** A stripped house saved before the sink's counter ran over the dishwasher gets it, as long as nothing is in the way and nobody has changed that counter. */
const longTop = (h: House): House => {
  const now = sinkBeside(h)[0], t = h.things.find((x) => x.id === now?.id);
  if (!now || !t || t.over || t.x !== now.x || t.y !== now.y || t.rot !== now.rot) return h;
  const long = { ...t, over: now.over }, all = { ...h, things: h.things.map((x) => (x.id === t.id ? long : x)) };
  return blockedBy(all, long, makeLookup([])) ? h : all;
};
/** A stripped house saved before its floors and cabinets were picked gets them: white oak where the bare slab was, and the planned cabinets as nobody has changed them. */
const restyled = (h: House): House => ({
  ...h,
  rooms: h.rooms.map((r) => (r.cover.floor?.optionId === SLAB && onHouseFloor(r) ? { ...r, cover: { ...r.cover, floor: { ...r.cover.floor, optionId: OAK_FLOOR } } } : r)),
  things: h.things.map((t) => (t.optionId === null && !t.topId ? styled(t) : t)),
});

/**
 * The house stripped down to its slab and walls, for whoever designs what comes next. Both tubs are staying, and so is a 30 in. slide-in range under the hood's duct, with a 9 in. pull-out cabinet to its left, the dishwasher, where it stands now, and a sink cabinet with its sink and faucet to the dishwasher's left.
 * Every other fixture, cabinet, appliance and light is out, the carpet and tile are up and the doors inside are off, leaving their openings.
 * The walls, with their air vents, switches, outlets and the hole for the range hood's duct, the windows, skylight, outside doors, ceilings and roof stay.
 * White oak boards go down over the slab everywhere but the patio and laundry, which keep their bare concrete. The new cabinets are white oak shaker with no knobs
 * or handles, under white quartz, and the sink cabinet's false fronts tilt out to trays. The drawings say which wall each of the old appliances stood on.
 */
export const strip = (h: House, plan = PLAN): House => ({
  ...h,
  walls: plan > CUT ? h.walls : h.walls.map((w) => pony(w, besideBar(h.walls))),
  openings: h.openings.map((o): Opening => ((o.kind === 'door' || o.kind === 'closet') && insideDoor(h, o) ? { id: o.id, wall: o.wall, kind: 'cased', at: o.at, w: o.w, h: o.h, sill: o.sill } : o)),
  rooms: h.rooms.map((r) => (onHouseFloor(r) ? { ...r, cover: { floor: { optionId: plan > PLAIN ? OAK_FLOOR : SLAB } } } : r)),
  things: [
    ...h.things.filter((t) => t.category === 'Skylight' || t.category === 'Tub' || (plan > UNWIRED ? IN_WALL.has(t.category) : t.category === VENT_HOLE)),
    ...planned(h, plan),
  ],
});
const insideDoor = (h: House, o: Opening) => openingRooms(h, o).every((id) => { const r = h.rooms.find((x) => x.id === id); return !!r && onHouseFloor(r); });

/** A stripped house saved before its half wall was as thick as the wall it carries on from. Whatever stood against the old one moves out with it. */
function squared(h: House, plan: number): House {
  const measured = houseAt(plan).walls, like = (a: Wall, b?: Wall) => !!b && a.t === b.t && [0, 1].every((i) => a.a[i] === b.a[i] && a.b[i] === b.b[i]), bar = h.walls.find((w) => w.id === 'bar');
  if (!bar || !like(bar, measured.find((w) => w.id === 'bar'))) return h;
  const walls = h.walls.map((w) => (w.h === CUT_TO && like(w, measured.find((m) => m.id === w.id)) ? pony(w, besideBar(h.walls)) : w));
  return { ...h, walls, things: thingsIn(h.things, { ...h, things: [] }, { ...h, walls, things: [] }) };
}

/** Either house, saved when the plan was this old, onto the latest measurements. */
export function upToDate(h: House, plan: number): House {
  const now = carried(h, plan);
  if (!bare(now)) return now;
  const ready = plan <= GRID ? ungridded(now) : now;
  const added = ADDED.filter((a) => plan <= a.after && a.until === undefined).reduce(withAdded, ready), done = plan <= PLAIN ? restyled(added) : added;
  const long = plan <= SHORT_TOP ? longTop(done) : done, pulled = plan <= PULLED ? recornered(long) : long;
  const plain = plan <= HOODED ? plainer(pulled) : pulled;
  const spaced = plan <= SPACED ? respaced(plain) : plain;
  const front = plan <= FRONTED ? fronted(spaced) : spaced;
  const framed = plan <= FRIDGED ? framedFridge(front) : front;
  return plan <= FRAMED ? swappedFridge(framed) : framed;
}
function carried(h: House, plan: number): House {
  // A stripped one had its half walls cut down, and after that, none of the house's vents, switches and outlets.
  if (plan > CUT ? plan > UNWIRED || !unwired(h) : h.walls.find((w) => w.id === 'bar')?.h !== CUT_TO) return carry(h, plan);
  const now = wired(carry(plan > CUT ? h : squared(h, plan), plan, strip), h);
  return plan < CUT ? withTubs(now) : now;
}

/** A stripped house saved before it gained something gets it, unless it has its own already or something stands there. */
function withAdded(h: House, a: (typeof ADDED)[number]): House {
  if (a.has(h)) return h;
  // Only what isn't there already: bringing an older stripped house up to date can bring some of it, like a cabinet without what sits on it.
  // What is new comes as it is planned now, finishes and all.
  const add = a.make(h).filter((t) => !h.things.some((o) => o.id === t.id)).map(styled), all = { ...h, things: [...h.things, ...add] }, lookup = makeLookup([]);
  // Nothing goes under a cabinet someone put there, even what usually would, like a dishwasher.
  const taken = (t: Thing) => mountOf(t) === 'floor' && h.things.some((o) => mountOf(o) === 'floor' && into(corners(t, lookup), corners(o, lookup)) > 0.5);
  return add.length && !add.some((t) => blockedBy(all, t, lookup) || taken(t)) ? all : h;
}
/** True for a stripped house: it has none of what the house as it is now has and the stripped one doesn't. */
const bare = (h: House) => {
  const kept = new Set(strip(defaultHouse()).things.map((t) => t.id)), gone = new Set(defaultHouse().things.filter((t) => !kept.has(t.id)).map((t) => t.id));
  return !h.things.some((t) => gone.has(t.id));
};
const unwired = (h: House) => { const ids = new Set(defaultHouse().things.filter((t) => t.category !== VENT_HOLE && IN_WALL.has(t.category)).map((t) => t.id)); return !h.things.some((t) => ids.has(t.id)); };
/** A stripped house that has just gained its vents, switches and outlets, without the ones whose wall was taken out or moved. */
const wired = (h: House, was: House): House => ({ ...h, things: h.things.filter((t) => !IN_WALL.has(t.category) || was.things.some((x) => x.id === t.id)
  || faces(h).some((f) => { const flat = isFlat(f.wall), c = flat ? t.x : t.y; return rotFrom(f) === t.rot && Math.abs((flat ? t.y : t.x) - f.at) < 1 && f.strips.some((s) => c >= s.c0 - 1 && c <= s.c1 + 1 && t.elev < Math.max(s.t0, s.t1)); })) });

/** Either house the way it starts: stripped, or as it is now. */
export const houseFor = (kind: HouseKind): House => (kind === 'stripped' ? strip(defaultHouse()) : defaultHouse());

/** A stripped house saved while its tubs were still out gets them back, unless something stands there now. */
function withTubs(h: House): House {
  const lookup = makeLookup([]), tubs = defaultHouse().things.filter((t) => t.category === 'Tub' && !h.things.some((x) => x.id === t.id || x.category === 'Tub' && Math.hypot(x.x - t.x, x.y - t.y) < 40));
  const all = { ...h, things: [...h.things, ...tubs] };
  return { ...h, things: [...h.things, ...tubs.filter((t) => !blockedBy(all, t, lookup))] };
}

/** A house as it starts, with your products, and your notes on each room. */
export function startOver(p: Project, kind: HouseKind): Project {
  const house = houseFor(kind);
  return { ...p, ...house, plan: PLAN, rooms: house.rooms.map((r) => { const notes = p.rooms.find((x) => x.id === r.id)?.notes; return notes ? { ...r, notes } : r; }) };
}

export const defaultProject = (kind: HouseKind = 'stripped'): Project => ({ version: 2, plan: PLAN, ...houseFor(kind), catalog: startingCatalog() });
