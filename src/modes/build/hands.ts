import { affected, categoriesFor, chosenOn, cover, coverOf, newThing, put } from '../../model/apply';
import { originalOf } from '../../data/defaultProject';
import { SAMPLES } from '../../data/samples';
import { newId } from '../../io/schema';
import { CATEGORIES, categoryDef, categoryRank, fits, pickableAs, RAISED_BAR, WALL_AREA, type CategoryGroup } from '../../model/categories';
import { blockedBy, canFlip, canTurn, flipThing, measures, measuresIn, movedTo, moveWall, nameOf, OPENING_NAMES, OPENING_SIZE, placeAt, placeOpening, placeWall, removeWall, faceMeasures, roomMeasures, sizesOf, tape, type TapeEnd, turnThing, type Measure } from '../../model/place';
import { CUT, gripAt, gripsOf, isStocked, stretch, toStock, type Grip } from '../../model/stock';
import { categoryOfPiece, pieceById, usualFit } from '../../model/pieces';
import { isOn } from '../../model/libraries';
import { faces, formatIn, isFlat, opensHow, wallLine } from '../../model/structure';
import { layoutChoices } from '../../textures/pattern';
import { alongOf, elevOf, family, middle, mountOf, shapeOf, thingSize } from '../../model/things';
import type { Area, Cover, Opening, OpeningKind, Option, Project, Target, Thing } from '../../model/types';
import { areaCover, edgesOf, faceOf, pullArea, type Edge } from '../../model/wallArea';
import { useStore, type Tool } from '../../store';
import type { World } from '../../world/World';

/** Turns pointing, dragging and keys into changes to the house. The store says what you have in hand; this works out where it goes. */

const S = useStore.getState;

/** What the tools are showing but haven't done yet. */
interface Pending { project: Project; problem?: string; on?: Target }

/** Something the pointer is doing while it is down. */
interface Press { id: number; x0: number; y0: number; x: number; y: number; moved: boolean; /** How far the mouse has gone while the pointer is held at the middle. */ travel?: number; what: 'look' | 'carry' | 'pan' | 'orbit' | 'size'; drop?: boolean; target?: Target; pull?: Pull; edge?: EdgePull }

/** An edge of a finish on part of a wall being dragged: the wall, the part as it was, and how many pixels on the screen an inch takes. */
interface EdgePull { edge: Edge; room: string; face: string; area: Area; px: { x: number; y: number }; stamp: number }

/** A handle on a cabinet being dragged: the cabinet as it was, and how many pixels on the screen an inch of pulling takes. */
interface Pull { grip: Grip; thing: Thing; size: { w: number; d: number; h: number }; px: { x: number; y: number }; stamp: number }

/** What can be added in the walk through: its kind, and whether it goes in a corner. */

/** What a right click lands on: a wall or something standing up, a floor, or a counter. */
export type Part = 'wall' | 'floor' | 'top';

/** The buttons along the bottom, which are also the number keys. */
export const MENU: CategoryGroup[] = ['Surfaces', 'Furniture', 'Bath', 'Kitchen & laundry', 'Lighting & air', 'Doors & windows', 'Other'];
export const ADDS = ['door', 'slider', 'closet', 'window', 'cased', 'wall'] as const;
/** The kinds of product in a group that you can put somewhere, and any of your own. */
export function kindsIn(p: Project, group: CategoryGroup | null): string[] {
  const own = group === 'Other' ? [...new Set(p.catalog.map((o) => o.category))].filter((c) => !CATEGORIES.some((d) => d.name === c)) : [];
  return [...CATEGORIES.filter((c) => c.group === group && c.kind !== 'opening' && c.kind !== 'top').map((c) => c.name).sort((a, b) => categoryRank(a) - categoryRank(b)), ...own];
}
const WAYS: Pick<Opening, 'opens' | 'hinge' | 'swing'>[] = [{ opens: 'slide', hinge: 'lo' }, { opens: 'slide', hinge: 'hi' }, { opens: 'pair', swing: '+' }, { opens: 'pair', swing: '-' }, { opens: 'fixed' }];
const nextWay = (o: Opening) => {
  const how = opensHow(o), at = how === 'slide' ? (o.hinge === 'hi' ? 1 : 0) : how === 'pair' ? (o.swing === '-' ? 3 : 2) : 4;
  return WAYS[(at + 1) % WAYS.length];
};

export { fullScreen } from '../../fullscreen';
const optionOf = (t: Tool | null) => (t?.kind === 'thing' ? t.thing.category + t.thing.optionId : t?.kind === 'brush' ? t.category + t.optionId : t?.kind === 'opening' ? t.opening.kind : undefined);


/** Whether a right click lands on a wall or something standing up, a floor, or a counter: the top of a floor cabinet, or near it. */
export function partOf(p: Project, at: Target, z: number, lookup: World['lookup']): Part | undefined {
  if (at.kind === 'floor') return 'floor';
  if (at.kind === 'wall') return 'wall';
  if (at.kind !== 'thing') return undefined;
  const t = p.things.find((q) => q.id === at.id);
  if (!t) return undefined;
  if (t.category === RAISED_BAR) return 'top';
  if (t.category === WALL_AREA) return 'wall';
  const shape = shapeOf(t);
  if ((shape === 'cabinetBase' || shape === 'vanity') && z >= t.elev + thingSize(t, lookup(t.optionId)).h - 2) return 'top';
  return 'wall';
}

export class Hands {
  private pending?: Pending;
  /** Where the tool is aimed, in page pixels. */
  private aim: { x: number; y: number } | null = null;
  /** From where you grabbed something to its middle. */
  private grip = { x: 0, y: 0, z: 0 };
  private presses = new Map<number, Press>();
  private pinch?: { d: number; a: number; x: number; y: number };
  private hover?: string;
  private off: (() => void)[] = [];
  /** What was in hand before this. */
  private last: Tool | null = null;
  /** Shift is held, so every size shows. */
  private sizing = false;
  /** A cabinet being pulled to a new size, whose sizes show meanwhile. */
  private pulling?: string;
  /** The handle being dragged, so the others are out of the way. */
  private pulled?: Grip;
  /** What stopped the last pull, said once. */
  private stopped?: string;

  constructor(private world: World, private problem: (text: string | undefined) => void) {
    const c = world.canvas, on = <K extends keyof HTMLElementEventMap>(t: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { c.addEventListener(t, f, o); this.off.push(() => c.removeEventListener(t, f)); };
    c.style.touchAction = 'none';
    on('pointerdown', this.down); on('pointermove', this.move); on('pointerup', this.up); on('pointercancel', this.up);
    on('pointerleave', () => { if (!this.presses.size) { this.hover = undefined; this.remark(); } });
    on('wheel', this.wheel, { passive: false });
    on('contextmenu', (e) => e.preventDefault());
    // Walking with a mouse, the pointer stays at the middle of the view and moving the mouse looks around, until a menu is up.
    const changed = () => this.lockChanged();
    document.addEventListener('pointerlockchange', changed); this.off.push(() => document.removeEventListener('pointerlockchange', changed));
    this.off.push(() => { if (this.locked) document.exitPointerLock(); });
    this.off.push(useStore.subscribe((s, was) => {
      if (s.tool !== was.tool) this.took(was.tool);
      if (s.mode !== was.mode) this.hover = undefined;
      if (this.locked && !this.canLock(s)) this.release();
      if (s.project !== was.project || s.textures !== was.textures || s.tool !== was.tool || s.sel !== was.sel || s.also !== was.also || s.scope !== was.scope || s.category !== was.category || s.mode !== was.mode || s.shared !== was.shared || s.original !== was.original) this.see();
    }));
    this.see();
  }
  stop() { this.off.forEach((f) => f()); }

  /* ---------- The pointer held at the middle ---------- */

  /** The pointer is held at the middle of the view, and the mouse looks around. */
  get locked() { return document.pointerLockElement === this.world.canvas; }
  /** When the pointer was last given back by the browser, with Esc, rather than by a menu coming up. */
  freedAt = 0;
  private letting = false;
  /** Where clicks land while the pointer is held: the middle, or off it while a handle is being dragged. */
  private virtual = { x: 0, y: 0 };
  private middle() { const r = this.world.canvas.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  /** Any menu, list, dialog or picker that needs the pointer, and anything picked, whose menu comes up along the bottom. Something in hand keeps the pointer in the middle, to aim it. */
  private menusUp(s: ReturnType<typeof S>) { return s.dialogs.length > 0 || s.menu || s.list || !!s.patterns || !!s.sample || (!!s.sel && !s.tool); }
  private noLock = false;
  private canLock(s = S()) { return !this.noLock && this.world.view === 'walk' && s.view === 'walk' && !this.menusUp(s) && matchMedia('(pointer: fine)').matches; }
  /** Give the pointer back, for a menu. */
  release() { if (!this.locked) return; this.letting = true; document.exitPointerLock(); }
  private lockChanged() {
    const host = this.world.canvas.parentElement;
    if (this.locked) {
      this.virtual = this.middle(); this.aim = { ...this.virtual };
      if (host) host.dataset.locked = '';
    } else {
      if (!this.letting) this.freedAt = Date.now();
      this.letting = false;
      if (host) delete host.dataset.locked;
      // A press still down is dropped, without counting as a click.
      this.presses.clear(); this.pinch = undefined; this.pulling = undefined; this.pulled = undefined;
    }
    this.hover = undefined; this.remark();
  }
  /** The same event, at the middle of the view while the pointer is held there. */
  private centered(e: PointerEvent): PointerEvent {
    if (!this.locked) return e;
    const { x, y } = this.virtual;
    return { pointerId: e.pointerId, pointerType: e.pointerType, button: e.button, type: e.type, clientX: x, clientY: y, shiftKey: e.shiftKey, altKey: e.altKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, preventDefault: () => e.preventDefault() } as unknown as PointerEvent;
  }

  /** Build is on, or a cabinet is picked or in hand in the walk through, where cabinets can still be moved and resized. */
  private get live() { const s = S(); return !s.shared && (s.mode === 'build' || (this.walkEdits && this.cabinetInPlay())); }
  /** The walk through lets you pick up cabinets, and nothing else. */
  private get walkEdits() { const s = S(); return s.mode === 'showroom' && !s.shared && !s.original; }
  private cabinetInPlay() {
    const s = S(), t = s.tool, sel = s.sel;
    if (t) return t.kind === 'thing' && isStocked(t.thing);
    return sel?.kind === 'thing' && this.isCabinetId(sel.id);
  }
  /** Cabinets and the appliances that come in set sizes can be picked, moved and pulled in the walk through. */
  private isCabinetId(id: string) { const t = S().project.things.find((x) => x.id === id); return !!t && isStocked(t); }
  private center() { const r = this.world.canvas.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * (S().tool ? 0.56 : 0.5) }; }

  /* ---------- What you see ---------- */

  private took(was: Tool | null) {
    const t = S().tool, own = (x: Tool | null) => !!x && x.kind !== 'slide' && !('from' in x && x.from);
    if (own(was) && (was!.kind !== t?.kind || optionOf(was) !== optionOf(t))) this.last = was;
    // Taking something from the menu puts the menu away, so you are back to looking around once it is set down.
    if (t && !was && S().menu) useStore.setState({ menu: false });
    if (!t) { this.problem(undefined); this.world.measure([]); this.grip = { x: 0, y: 0, z: 0 }; return; }
    if (was?.kind !== t.kind && !this.presses.size && !(matchMedia('(hover: hover)').matches && this.aim)) this.aim = this.center();
  }

  /** You moved, or looked somewhere else. */
  viewed = () => { if (this.taping?.from) this.stretchTape(); this.see(); if (this.locked && !this.presses.size && !S().tool) { const m = this.middle(); this.pointAt(m.x, m.y, false); } };

  /** Where the pointer is, looked at once a picture however often the mouse reports, since finding what is under it takes a while. */
  private pointing?: { x: number; y: number; ctrl: boolean };
  private pointAt(x: number, y: number, ctrl: boolean) {
    const due = !this.pointing;
    this.pointing = { x, y, ctrl };
    if (due) requestAnimationFrame(() => { const q = this.pointing; this.pointing = undefined; if (q && !this.presses.size && (this.live || this.walkEdits) && !S().tool) this.hoverAt(q.x, q.y, q.ctrl); });
  }
  private hoverAt(x: number, y: number, ctrl: boolean) {
    const { world } = this, at = world.at(x, y)?.target, t = S().mode === 'build' || (at?.kind === 'thing' && this.isCabinetId(at.id)) ? at : undefined, h = t && JSON.stringify(t);
    world.canvas.style.cursor = world.gripAt(x, y) ? 'grab' : h ? ((h === JSON.stringify(S().sel) || (t!.kind === 'thing' && S().also.includes(t!.id))) && (t!.kind === 'thing' || t!.kind === 'opening') && !ctrl ? 'grab' : 'pointer') : 'default';
    if (h !== this.hover) { this.hover = h; this.remark(); }
  }

  /* ---------- The tape measure ---------- */

  /** The tape measure is out, and where its first end is. */
  private taping?: { from?: TapeEnd };
  /** What it measured, shown until the next measure or until it is put away. */
  private taped: Measure[] = [];
  get tapeOut() { return !!this.taping; }
  /** Take the tape measure out, or put it away. */
  tapeMeasure(on = !this.taping) {
    this.taping = on ? {} : undefined; this.taped = [];
    S().say(on ? 'Tape measure: click a wall and then the wall across from it, or the floor and then the ceiling, or any two spots. K or Esc puts it away.' : 'Tape measure put away.');
    this.see();
  }
  /** Where a click lands, as an end of the tape. */
  private endAt(x: number, y: number): TapeEnd | undefined {
    const hit = this.world.at(x, y);
    if (!hit) return undefined;
    const t = hit.target, on = t?.kind === 'wall' || t?.kind === 'floor' || t?.kind === 'ceiling' ? t.kind : 'other';
    return { x: hit.aim.x, y: hit.aim.y, z: hit.aim.z, on, face: on === 'wall' || on === 'other' ? hit.aim.face : undefined };
  }
  private tapeAt(x: number, y: number) {
    const end = this.endAt(x, y), t = this.taping;
    if (!end || !t) return;
    if (!t.from) { t.from = end; this.taped = []; S().say('Now the other end.'); this.see(); return; }
    const m = tape(t.from, end);
    this.taped = [m]; t.from = undefined;
    const how = m.from[0] === m.to[0] && m.from[1] === m.to[1] ? 'high' : m.from[2] === m.to[2] ? 'across' : 'apart';
    S().say(`${formatIn(m.length)} ${how}, or ${Math.floor(m.length / 12)}' ${formatIn(m.length % 12)}. Click again to measure something else.`);
    this.see();
  }
  /** While only one end is down, the tape runs to wherever you point. */
  private stretching = false;
  private stretchTape() {
    if (this.stretching) return;
    this.stretching = true;
    requestAnimationFrame(() => {
      this.stretching = false;
      const from = this.taping?.from, m = this.aim ?? this.center(), end = from && this.endAt(m.x, m.y);
      if (!from || !end) return;
      this.taped = [tape(from, end)];
      this.world.measure(this.taped);
    });
  }

  /** Work out what the tool would do where it is aimed, and show it. */
  see = () => {
    const s = S();
    this.pending = this.live ? this.plan(s.tool, s.project) : undefined;
    const shown = s.shared?.project ?? (s.original ? originalOf(s.project) : this.pending?.project ?? s.project);
    this.world.show(shown, s.textures);
    this.remark();
    const t = s.tool, held = t?.kind === 'thing' && this.pending?.project.things.find((x) => x.id === t.thing.id);
    const q = this.pending?.project, o = t?.kind === 'opening' && this.pending?.on ? q?.openings.find((x) => x.id === t.opening.id) : undefined, wall = this.wallIn(t);
    const pulled = this.pulling && shown.things.find((x) => x.id === this.pulling);
    this.world.measure(this.taping ? this.taped : this.sizing ? this.allSizes(shown) : pulled ? sizesOf(shown, pulled, this.world.lookup, this.world.standing()) : held ? measures(q!, held, this.world.lookup) : o ? measuresIn(q!, { opening: o }) : wall ? measuresIn(q!, { wall }) : []);
    this.world.grips(this.gripsOn(shown));
    this.problem(t && this.live ? this.pending?.problem : undefined);
  };

  /** Shift held or let go: show how big everything around you is, and how high off the floor, or stop. */
  sizes(on: boolean) { if (on !== this.sizing) { this.sizing = on; this.see(); } }

  /**
   * The sizes of what is picked, or with nothing picked, of what is under the mouse: a thing's width, depth and height and how high it is off the floor,
   * a door or window in its wall, or one side of a wall along the floor with the ceiling at its ends.
   */
  private allSizes(p: Project): Measure[] {
    const s = S(), w = this.world, lookup = w.lookup, eye = w.standing(), m = this.aim ?? this.center();
    const at = s.sel ?? w.at(m.x, m.y)?.target;
    if (at?.kind === 'thing') {
      const ids = s.sel?.kind === 'thing' ? [at.id, ...s.also] : [at.id];
      return p.things.filter((t) => ids.includes(t.id)).flatMap((t) => sizesOf(p, t, lookup, eye));
    }
    if (at?.kind === 'opening') { const o = p.openings.find((x) => x.id === at.id); return o ? measuresIn(p, { opening: o }) : []; }
    if (at?.kind === 'wall') return faceMeasures(p, at.room, at.face);
    // A floor or ceiling: every wall of the room along the floor, and how high the ceiling is at each corner.
    if (at?.kind === 'floor' || at?.kind === 'ceiling') return roomMeasures(p, at.room);
    return [];
  }

  /** Shift is held and the mouse moved: measure what it is over now. */
  private remeasure() {
    const s = S(), shown = s.shared?.project ?? (s.original ? originalOf(s.project) : this.pending?.project ?? s.project);
    this.world.measure(this.allSizes(shown));
  }

  /** Handles on a picked cabinet, appliance, fixture or shelf, to pull it to another real size. */
  private gripsOn(p: Project): { key: string; at: [number, number, number] }[] {
    const s = S(), sel = s.sel;
    const face = (this.live || this.walkEdits) && !s.tool && !s.original && sel?.kind === 'wall' ? this.areaOn(p, sel) : undefined;
    if (face) return edgesOf(face.f, face.area).filter((g) => !this.pulled || g.key === this.pulled).map((g) => ({ key: g.key, at: g.at }));
    const t = this.live && !s.tool && !s.original && sel?.kind === 'thing' ? p.things.find((x) => x.id === sel.id) : undefined;
    if (!t || t.locked || !isStocked(t)) return [];
    const size = thingSize(t, this.world.lookup(t.optionId));
    // While one is dragged, only that one shows.
    return gripsOf(t).filter((g) => !this.pulled || g === this.pulled).map((g) => ({ key: g, at: gripAt(t, size, g, elevOf(p, t, size)).at }));
  }

  private wallIn(t: Tool | null) { return this.pending && (t?.kind === 'wall' ? t.wall.id : t?.kind === 'slide' ? t.wall : undefined); }

  private remark() {
    const s = S(), w = this.world;
    w.clearMarks();
    if (!this.live && !this.walkEdits) return;
    const t = s.tool, on = this.pending?.on;
    if (t?.kind === 'brush') { if (on) w.mark(affected(s.project, on, s.scope, t.category), 'pick'); return; }
    const wall = this.wallIn(t);
    if (wall) { w.mark(faces(this.pending!.project).filter((f) => f.wall.id === wall).map((f) => ({ kind: 'wall', room: f.room, face: f.id })), 'good'); return; }
    if (t) { if (on) w.mark([on], this.pending?.problem ? 'bad' : 'good'); return; }
    if (s.sel) w.mark([...this.sweep(s.sel), ...s.also.map((id): Target => ({ kind: 'thing', id }))], 'pick');
    if (this.hover) { const h = JSON.parse(this.hover) as Target; if (this.hover !== JSON.stringify(s.sel) && !(h.kind === 'thing' && s.also.includes(h.id))) w.mark([h], 'hover'); }
  }

  /** What a change to the selected thing would touch. */
  private sweep(sel: Target): Target[] {
    const s = S();
    return affected(s.project, sel, s.scope);
  }

  /** The house as it would be if you let go now. */
  private plan(t: Tool | null, p: Project): Pending | undefined {
    if (!t) return undefined;
    const aim = this.aim ?? this.center(), { world } = this, lookup = world.lookup;
    switch (t.kind) {
      case 'brush': {
        const at = world.at(aim.x, aim.y)?.target, on = at && this.brushable(p, at, t.category);
        if (!on) return { project: p, problem: at ? `Point at ${this.wants(t.category)}` : undefined };
        return { project: put(p, on, S().scope, t.category, t.optionId) ?? p, on };
      }
      case 'thing': {
        const home = t.from ? p.things.find((x) => x.id === t.from) : undefined;
        // Anything picked with it comes along, kept where it was beside it, and is out of its way.
        const along = home ? S().also.filter((id) => id !== home.id && p.things.some((x) => x.id === id && !x.locked)) : [];
        const group = new Set(along.flatMap((id) => [id, ...this.riders(p, id)])), riders = new Set(home ? [home.id, ...this.riders(p, home.id), ...group] : []);
        const top = mountOf(t.thing) === 'top', hit = world.at(aim.x, aim.y, riders, top);
        const base: Project = home ? p : { ...p, things: [...p.things, t.thing] };
        if (!hit) return { project: base, problem: 'Point at the house', on: { kind: 'thing', id: t.thing.id } };
        const a = hit.aim, g = this.grip, from = { ...a, x: a.x + g.x, y: a.y + g.y, z: a.z + g.z };
        // Something new faces you until you turn it.
        const way = world.ahead(), fresh = home || t.turned || !['floor', 'ceiling'].includes(mountOf(t.thing)) ? t.thing : { ...t.thing, rot: (Math.round((Math.atan2(way.x, -way.y) * 180) / Math.PI) + 360) % 360 };
        const spot = placeAt(group.size ? { ...p, things: p.things.filter((x) => !group.has(x.id)) } : p, home ? { ...t.thing, id: home.id } : fresh, from, lookup, { turned: t.turned });
        const project = { ...base, things: home ? movedTo(p.things, home, spot.thing, along) : [...p.things, spot.thing] };
        const stuck = spot.problem ?? along.map((id) => { const x = project.things.find((q) => q.id === id); return x && blockedBy(project, x, lookup); }).find(Boolean);
        return { project, problem: stuck, on: { kind: 'thing', id: spot.thing.id } };
      }
      case 'opening': {
        const hit = world.at(aim.x, aim.y, undefined, false), others = { ...p, openings: p.openings.filter((o) => o.id !== t.from) };
        if (!hit) return { project: p, problem: 'Point at a wall' };
        const spot = placeOpening(others, t.opening, { ...hit.aim, x: hit.aim.x + this.grip.x, y: hit.aim.y + this.grip.y }), next = spot.opening;
        if (!next.wall || spot.problem === 'It is wider than the wall') return { project: others, problem: spot.problem };
        return { project: { ...p, openings: t.from ? p.openings.map((o) => (o.id === t.from ? next : o)) : [...p.openings, next] }, problem: spot.problem, on: { kind: 'opening', id: next.id } };
      }
      case 'wall': {
        const hit = world.at(aim.x, aim.y, undefined, false);
        if (!hit) return { project: p, problem: 'Point at the floor' };
        const wall = placeWall(p, t.wall, hit.aim, t.flat, t.length), project = { ...p, walls: [...p.walls, wall] };
        return { project };
      }
      case 'slide': {
        const w = p.walls.find((x) => x.id === t.wall), g = w && world.floorAt(aim.x, aim.y);
        if (!w || !g) return { project: p };
        const by = Math.round(((isFlat(w) ? g.y : g.x) + (isFlat(w) ? this.grip.y : this.grip.x) - wallLine(w)) / 3) * 3;
        const next = moveWall(p, w.id, by, lookup);
        return { project: next === p ? p : { ...p, ...next } };
      }
    }
  }

  private wants(category: string) {
    const d = categoryDef(category);
    return { surface: category === 'Floor' ? 'a floor' : category === 'Ceiling' ? 'a ceiling' : 'a wall', trim: 'a wall', top: 'a counter', opening: category === 'Window' ? 'a window' : category === 'Closet door' ? 'a closet door' : 'a door', object: 'one to swap', item: '' }[d.kind];
  }

  /** The nearest sensible thing a finish can go on: walls show through what hangs on them. */
  private brushable(p: Project, at: Target, category: string): Target | undefined {
    if (categoriesFor(p, at).includes(category)) return at;
    const kind = categoryDef(category).kind;
    if (kind === 'trim' && at.kind === 'floor') { const r = p.rooms.find((x) => x.id === at.room); return r && categoriesFor(p, { kind: 'wall', room: r.id, face: '' }).includes(category) ? { kind: 'wall', room: r.id, face: '' } : undefined; }
    return undefined;
  }

  private riders(p: Project, id: string): string[] { return family(p, id).flatMap((t) => [t.id, ...this.riders(p, t.id)]); }

  /* ---------- Doing things ---------- */

  /** Set down what you are holding, or use the brush. `again` keeps another one in hand. */
  commit(again = false, anyway = false): boolean {
    const s = S(), t = s.tool, p = this.pending;
    if (!t || !p) return false;
    if (t.kind === 'brush') { if (p.on && p.project !== s.project) s.edit(() => p.project); return true; }
    if (p.problem && !(anyway && p.on && !p.problem.startsWith('Point'))) return false;
    s.edit(() => p.project);
    if (t.kind === 'thing') {
      if (again && !t.from) { s.hold({ ...t, thing: { ...t.thing, ...p.project.things.find((x) => x.id === t.thing.id), id: newId('t') } }); return true; }
      s.hold(null); this.choose({ kind: 'thing', id: t.from ?? t.thing.id }, !!t.from);
    } else if (t.kind === 'opening') { s.hold(null); this.choose({ kind: 'opening', id: t.opening.id }); }
    else if (t.kind === 'wall') { s.hold(null); const f = faces(S().project).filter((x) => x.wall.id === t.wall.id).sort((a, b) => Number(b.room === s.roomId) - Number(a.room === s.roomId))[0]; if (f) this.choose({ kind: 'wall', room: f.room, face: f.id }); }
    else s.hold(null);
    return true;
  }

  /** A right click on a wall, a floor, a counter or a thing brings up the finishes that suit it and others of its kind to swap it for, where you clicked. Anywhere else it puts down what is in hand. */
  private right(x: number, y: number) {
    const s = S(), hit = s.tool || s.original || s.shared ? undefined : this.world.at(x, y), at = hit?.target, part = at && partOf(s.project, at, hit.aim.z, this.world.lookup);
    if (at && part) useStore.setState({ patterns: { target: at, part, x, y } });
    else this.cancel();
  }

  cancel() { const s = S(); if (s.tool) s.hold(null); else if (s.sel) s.select(null); else if (s.category) s.setCategory(null); else s.setGroup(null); this.hover = undefined; this.see(); }

  /** Pick up whatever is selected. */
  pickUp(at?: { x: number; y: number }) {
    const s = S(), sel = s.sel, p = s.project;
    if (!sel) return;
    const aim = at ?? this.aim ?? this.center();
    if (sel.kind === 'thing') {
      const t = p.things.find((x) => x.id === sel.id);
      if (!t) return;
      if (t.locked) { s.say('It is locked in place. Unlock it to move it.'); return; }
      this.aim = aim;
      this.hold(p, t, aim, !!at);
      s.hold({ kind: 'thing', thing: t, from: t.id, turned: mountOf(t) === 'floor' && t.rot % 90 !== 0 });
    } else if (sel.kind === 'opening') {
      const o = p.openings.find((x) => x.id === sel.id), w = o && p.walls.find((x) => x.id === o.wall), hit = at && this.world.at(aim.x, aim.y, undefined, false);
      if (!o || !w) return;
      this.aim = aim;
      if (hit) { const c = o.at + o.w / 2; this.grip = isFlat(w) ? { x: c - hit.aim.x, y: 0, z: 0 } : { x: 0, y: c - hit.aim.y, z: 0 }; }
      s.hold({ kind: 'opening', opening: o, from: o.id });
    } else if (sel.kind === 'wall') {
      const id = sel.face.slice(0, -1), w = p.walls.find((x) => x.id === id), g = w && this.world.floorAt(aim.x, aim.y);
      if (!w) return;
      this.aim = aim;
      if (g) this.grip = isFlat(w) ? { x: 0, y: wallLine(w) - g.y, z: 0 } : { x: wallLine(w) - g.x, y: 0, z: 0 };
      s.hold({ kind: 'slide', wall: w.id });
    }
  }

  /** Remember where on it you took hold, so it doesn't jump. */
  private hold(p: Project, t: Thing, aim: { x: number; y: number }, grabbed: boolean) {
    this.grip = { x: 0, y: 0, z: 0 };
    if (!grabbed) return;
    const hit = this.world.at(aim.x, aim.y, new Set([t.id, ...this.riders(p, t.id)]), mountOf(t) === 'top');
    if (!hit) return;
    const s = thingSize(t, this.world.lookup(t.optionId)), m = middle(t, s.d), wall = mountOf(t) === 'wall';
    const g = { x: (wall ? t.x : m.x) - hit.aim.x, y: (wall ? t.y : m.y) - hit.aim.y, z: wall ? t.elev + s.h / 2 - hit.aim.z : 0 };
    if (Math.hypot(g.x, g.y, g.z) < Math.max(60, s.w)) this.grip = g;
  }


  /** An inch at a time, as you see it. Things on a wall go up and down instead of in and out. */
  nudge(right: number, up: number) {
    const s = S(), f = this.world.ahead(), dx = f.x * up - f.y * right, dy = f.y * up + f.x * right;
    if (s.sel?.kind === 'thing') {
      const t = s.project.things.find((x) => x.id === (s.sel as { id: string }).id);
      if (!t || t.locked) return;
      const wall = mountOf(t) === 'wall', a = alongOf(t.rot);
      // On a wall, left and right follow the wall.
      const to = wall ? { ...t, x: t.x + a.x * right, y: t.y + a.y * right, elev: Math.max(0, t.elev + up) } : { ...t, x: t.x + dx, y: t.y + dy };
      s.edit((p) => ({ ...p, things: movedTo(p.things, t, to) }), `nudge-${t.id}`);
    } else if (s.sel?.kind === 'opening') {
      const id = s.sel.id;
      s.edit((p) => { const o = p.openings.find((x) => x.id === id)!, w = p.walls.find((x) => x.id === o.wall)!; o.at += isFlat(w) ? dx || 0 : dy || 0; if (o.kind === 'window') o.sill = Math.max(0, o.sill + (up && !(isFlat(w) ? dx : dy) ? up : 0)); }, `nudge-${id}`);
    } else if (s.tool) { this.grip = { x: this.grip.x + dx, y: this.grip.y + dy, z: this.grip.z }; this.see(); }
  }

  /** Open or shut the door or window under the mouse, work a light switch, or pick up what is there. */
  grab() {
    const s = S(), m = this.aim ?? this.center(), hit = this.world.at(m.x, m.y), door = this.world.door(hit), t = hit?.target;
    if (door) { this.world.use(door); return; }
    if (!this.live || s.tool || t?.kind !== 'thing' || (s.mode !== 'build' && !this.isCabinetId(t.id))) return;
    if (JSON.stringify(t) !== JSON.stringify(s.sel)) this.choose(t);
    this.pickUp(m);
  }

  opens(id: string) { return this.world.opens(id); }
  /** A switch in a room with lamps. */
  works(id: string) { return this.world.works(id); }
  work(id: string) { this.world.use(id); }

  /** Turn what is in hand now, and again and again while the button is held. */

  private tried = 0;
  /** E in Build: set down what you hold, or pick up what you are looking at, or pick the wall, floor or ceiling there. With Shift, keep another in hand. E again soon after sets it down even where something is in the way. */
  workshop(again = false) {
    const s = S();
    if (!this.live) { this.grab(); return; }
    if (s.tool) { const anyway = Date.now() - this.tried < 2000; this.tried = this.commit(again, anyway) ? 0 : Date.now(); return; }
    const m = this.aim ?? this.center(), t = this.world.at(m.x, m.y)?.target;
    if (!t) { s.select(null); return; }
    if (t.kind === 'thing' || t.kind === 'opening') { if (JSON.stringify(t) !== JSON.stringify(s.sel)) this.choose(t); this.pickUp(m); return; }
    this.choose(t);
  }

  /** Delete in the walk through: take out what is picked, with anything picked along with it, or the finish picked on a wall. Something new in hand is let go. */
  takeOut() {
    const s = S(), sel = s.sel;
    if (s.tool) { if (s.tool.kind === 'thing' && !s.tool.from) s.hold(null); return; }
    if (sel?.kind === 'wall') { this.remove(); return; }
    if (sel?.kind !== 'thing' || !this.isCabinetId(sel.id)) return;
    const ids = [sel.id, ...s.also];
    s.select(null);
    for (const id of ids) this.drop(id);
  }

  /** R in Build: put away what you hold or are looking at. */
  store() {
    const s = S();
    // In the walk through, a picked finish on a wall comes off.
    if (!this.live && this.walkEdits && s.sel?.kind === 'wall' && !s.tool) { this.remove(); return; }
    if (!this.live) return;
    if (s.tool) { if ('from' in s.tool && s.tool.from) this.remove(); else this.cancel(); return; }
    const m = this.aim ?? this.center(), t = this.world.at(m.x, m.y)?.target;
    if (t && (t.kind === 'thing' || t.kind === 'opening')) { s.select(t); this.remove(); return; }
    if (s.sel) this.remove();
  }

  /** The product in hand, or on what is picked, or under the middle of the screen. */
  current(): { category: string; id: string } | undefined {
    const s = S(), t = s.tool;
    if (t?.kind === 'thing' && t.thing.optionId) return { category: t.thing.category, id: t.thing.optionId };
    if (t?.kind === 'brush' && t.optionId) return { category: t.category, id: t.optionId };
    const sel = s.sel, cat = s.category;
    if (sel && cat) { const id = chosenOn(s.project, sel, cat); if (id) return { category: cat, id }; }
    if (sel?.kind === 'thing') { const x = s.project.things.find((q) => q.id === sel.id); if (x?.optionId) return { category: x.category, id: x.optionId }; }
    return undefined;
  }

  /** F: add what you hold to the number keys, or take it off. */
  favor() {
    const s = S(), c = this.current();
    if (!c) { s.say('Hold or pick a product first.'); return; }
    const had = s.favorites.includes(c.id), o = Hands.options(s.project, c.category).find((x) => x?.id === c.id);
    s.favor(c.id);
    s.say(had ? `Took ${o?.name ?? 'it'} off the number keys.` : `${o?.name ?? 'It'} is on ${Math.min(9, S().favorites.length)} now.`);
  }

  /** A number key: take that favorite in hand, or put it on what is picked. */
  favorite(n: number) {
    const s = S(), id = s.favorites[n];
    if (!this.live || !id) return;
    const o = [...s.project.catalog, ...SAMPLES].find((x) => x.id === id);
    if (!o) return;
    s.setGroup(categoryDef(o.category).group); s.setCategory(o.category);
    this.use(o.category, o);
  }

  /** Up and down through the kinds of thing in the open group, or through the groups. */
  kind(by: number, groups = false) {
    const s = S();
    if (!this.live) return;
    if (groups) { const i = s.group ? MENU.indexOf(s.group) : -1; s.setGroup(MENU[(i + by + MENU.length) % MENU.length]); s.setCategory(null); return; }
    if (!s.group) { s.setGroup(MENU[by > 0 ? 0 : MENU.length - 1]); return; }
    const all = kindsIn(s.project, s.group);
    if (!all.length) return;
    const next = all[(all.indexOf(s.category ?? '') + by + all.length) % all.length];
    s.setCategory(next);
  }

  /** Back to what was in your hand before. */
  swap() {
    const s = S(), t = this.last;
    if (!this.live || !t) return;
    this.grip = { x: 0, y: 0, z: 0 };
    if (t.kind === 'brush') s.setCategory(t.category); else if (t.kind === 'thing') s.setCategory(t.thing.category);
    s.hold(t.kind === 'thing' ? { ...t, thing: { ...t.thing, id: newId('t') } } : t.kind === 'opening' ? { ...t, opening: { ...t.opening, id: newId('o') } } : t.kind === 'wall' ? { ...t, wall: { ...t.wall, id: newId('wall') } } : t);
  }


  /** Swap the selection for a copy in your hand. */
  copy() {
    const s = S(), sel = s.sel;
    if (sel?.kind === 'thing') {
      const t = s.project.things.find((x) => x.id === sel.id);
      if (!t) return;
      const c: Thing = { ...t, id: newId('t') };
      delete c.on; delete c.locked;
      this.grip = { x: 0, y: 0, z: 0 };
      s.hold({ kind: 'thing', thing: c, turned: t.rot % 90 !== 0 });
    } else if (sel?.kind === 'opening') {
      const o = s.project.openings.find((x) => x.id === sel.id);
      if (o) s.hold({ kind: 'opening', opening: { ...o, id: newId('o') } });
    } else if (sel) {
      // Copying a finish gives you a brush with it.
      const category = categoriesFor(s.project, sel).find((c) => { const o = this.world.lookup(chosenOn(s.project, sel, c)); return !!o && pickableAs(o, c); });
      if (category) { s.setCategory(category); s.hold({ kind: 'brush', category, optionId: chosenOn(s.project, sel, category) }); } else s.say('Nothing has been chosen for this yet.');
    }
  }

  turn(by: number) {
    const s = S(), t = s.tool;
    if (t?.kind === 'thing') {
      if (!canTurn(t.thing)) return;
      const now = this.pending?.project.things.find((x) => x.id === t.thing.id) ?? t.thing;
      s.hold({ ...t, thing: { ...t.thing, rot: turnThing(now, by, this.world.lookup).rot }, turned: true });
    } else if (t?.kind === 'wall') s.hold({ ...t, flat: !t.flat });
    else if (t?.kind === 'opening') s.hold({ ...t, opening: { ...t.opening, hinge: t.opening.hinge === 'hi' ? 'lo' : 'hi' } });
    else if (s.sel?.kind === 'thing') {
      const id = s.sel.id, was = s.project.things.find((x) => x.id === id);
      if (was && !was.locked && canTurn(was)) s.edit((p) => ({ ...p, things: movedTo(p.things, was, turnThing(was, by, this.world.lookup)) }), `turn-${id}`);
    } else if (s.sel?.kind === 'opening') this.flip();
    else if (s.sel && coverOf(s.project.rooms.find((r) => r.id === (s.sel as { room: string }).room)!, s.sel)?.optionId) {
      s.edit((p) => cover(p, s.sel!, s.scope, (was) => { const n: Cover = { ...was!, turned: !was!.turned }; if (!n.turned) delete n.turned; return n; }));
    }
  }

  /** The next way of laying a tile. */
  relay() {
    const s = S(), sel = s.sel, c = sel && sel.kind !== 'thing' && sel.kind !== 'opening' && coverOf(s.project.rooms.find((r) => r.id === sel.room)!, sel), option = c && this.world.lookup(c.optionId);
    if (!sel || !c || !option) return;
    const ways = layoutChoices(option).filter((w) => !w.blocked).map((w) => w.layout), next = ways[(ways.indexOf(c.layout ?? 'grid') + 1) % ways.length];
    s.edit((p) => cover(p, sel, s.scope, (was) => { const n: Cover = { ...was!, layout: next }; if (next === 'grid') delete n.layout; if (next !== 'checker') delete n.altOptionId; return n; }));
  }

  flip() {
    const s = S(), sel = s.sel;
    if (sel?.kind === 'thing') { const t = s.project.things.find((x) => x.id === sel.id); if (t && canFlip(t)) s.edit((p) => ({ ...p, things: flipThing(p.things, sel.id) })); }
    // A door goes through its four ways of opening. A window slides either way, swings either way or stays shut.
    if (sel?.kind === 'opening') s.edit((p) => { const o = p.openings.find((x) => x.id === sel.id)!; if (o.kind === 'window') { Object.assign(o, nextWay(o)); return; } if (o.hinge === 'hi') { o.hinge = 'lo'; } else { o.hinge = 'hi'; o.swing = o.swing === '+' ? '-' : '+'; } });
  }

  remove() {
    const s = S(), sel = s.sel, t = s.tool;
    if (t) { if (t.kind === 'thing' && t.from) { const id = t.from; s.hold(null); this.drop(id); } else if (t.kind === 'opening' && t.from) { const id = t.from; s.hold(null); s.edit((p) => ({ ...p, openings: p.openings.filter((o) => o.id !== id) })); } else s.hold(null); return; }
    if (!sel) return;
    if (sel.kind === 'thing') this.drop(sel.id);
    else if (sel.kind === 'opening') { const o = s.project.openings.find((x) => x.id === sel.id)!; s.edit((p) => ({ ...p, openings: p.openings.filter((x) => x.id !== sel.id) })); s.say(`Took out the ${OPENING_NAMES[o.kind].toLowerCase()}.`, true); }
    else if (sel.kind === 'wall' && s.mode !== 'build') {
      // In the walk through, the finish comes off, and the paint shows again.
      if (!areaCover(s.project.rooms.find((r) => r.id === sel.room), sel.face)) return;
      s.select(null);
      s.edit((p) => { const r = p.rooms.find((q) => q.id === sel.room); if (r) delete r.cover[sel.face]; });
      s.say('Took the finish off the wall.', true);
    }
    else if (sel.kind === 'wall') {
      const id = sel.face.slice(0, -1);
      s.select(null);
      s.edit((p) => ({ ...p, ...removeWall(p, id, this.world.lookup) }));
      s.say('Took out the wall, with its doors and windows.', true);
    }
  }

  private drop(id: string) {
    const s = S(), t = s.project.things.find((x) => x.id === id);
    if (!t) return;
    if (t.locked) { s.say('It is locked in place. Unlock it to take it out.'); return; }
    const gone = new Set([id, ...this.riders(s.project, id)]);
    s.edit((p) => ({ ...p, things: p.things.filter((x) => !gone.has(x.id)) }));
    s.say(`Took out ${nameOf(t, this.world.lookup)}${gone.size > 1 ? ' and what was on it' : ''}.`, true);
  }

  /** The wall a picked finish is on, and how much of it it covers, if it covers only part. */
  private areaOn(p: Project, sel: { room: string; face: string }) {
    const c = areaCover(p.rooms.find((r) => r.id === sel.room), sel.face), f = c && faceOf(p, sel.room, sel.face);
    return f ? { f, area: c.area! } : undefined;
  }

  /** Click in the open: pick something, set down what you hold, or use the brush. */
  private tap(x: number, y: number, e: { shiftKey: boolean; altKey: boolean; ctrlKey: boolean; touch: boolean }) {
    if (this.taping) { this.tapeAt(x, y); return; }
    const s = S();
    // In the walk through a click picks a cabinet, or lets it go, and otherwise opens and shuts doors and works switches. With Ctrl it adds one, or takes it out.
    if (this.walkEdits && !s.tool) {
      const hit = this.world.at(x, y), t = hit?.target;
      if (t?.kind === 'thing' && this.isCabinetId(t.id)) { if (e.ctrlKey) s.pickToo(t.id); else this.choose(t); this.see(); return; }
      // A finish on part of a wall is picked, to pull its edges.
      if (t?.kind === 'wall' && !e.ctrlKey && areaCover(s.project.rooms.find((r) => r.id === t.room), t.face)) { this.choose(t); this.see(); return; }
      if (e.ctrlKey) return;
      if (s.sel) s.select(null);
      const door = this.world.door(hit);
      if (door) this.world.use(door);
      return;
    }
    // With nothing to build, a tap opens and shuts things, and works the switches.
    if (!this.live) { const door = this.world.door(this.world.at(x, y)); if (door) this.world.use(door); return; }
    if (s.tool) {
      this.aim = { x, y };
      this.grip = { x: 0, y: 0, z: 0 };
      this.see();
      // With a finger you aim first and then press the check mark, so a stray tap never leaves a sofa behind.
      if (!e.touch || s.tool.kind === 'brush') this.commit(e.shiftKey, e.altKey);
      return;
    }
    const t = this.world.at(x, y)?.target ?? null;
    if (e.ctrlKey && t?.kind === 'thing') { s.pickToo(t.id); this.see(); return; }
    this.choose(t);
  }

  /** Pick something, or let it go if it is already picked. `keep` keeps anything else picked with Ctrl. */
  choose(t: Target | null, keep = false) {
    const s = S(), same = !!t && JSON.stringify(t) === JSON.stringify(s.sel);
    s.select(same ? null : t, keep);
    if (!t || same) return;
    const all = categoriesFor(s.project, t);
    // Open on whatever it is made of now.
    if (!s.category || !all.includes(s.category)) s.setCategory(all.find((c) => { const o = this.world.lookup(chosenOn(s.project, t, c)); return !!o && pickableAs(o, c); }) ?? all[0] ?? null);
  }

  /* ---------- The pointer ---------- */

  private down = (raw: PointerEvent) => {
    const c = this.world.canvas, s = S();
    (document.activeElement as HTMLElement | null)?.blur?.();
    // A left click on the walk through takes hold of the pointer, and does nothing else.
    if (raw.pointerType === 'mouse' && raw.button === 0 && !this.locked && this.canLock(s)) {
      raw.preventDefault();
      // Where the browser won't hold the pointer, it stays free and drags look around as before. Clicking again too soon after Esc is only refused that once.
      Promise.resolve(c.requestPointerLock()).catch((err: unknown) => { if ((err as Error | undefined)?.name !== 'SecurityError') this.noLock = true; });
      return;
    }
    const e = this.centered(raw);
    // The middle button looks down from above, or back into the room.
    if (e.pointerType === 'mouse' && e.button === 1) { e.preventDefault(); s.setView(s.view === 'walk' ? 'over' : 'walk'); return; }
    if (e.pointerType === 'mouse' && (s.menu || s.list || s.patterns)) useStore.setState({ menu: false, list: false, patterns: null });
    if (!this.locked) c.setPointerCapture(e.pointerId);
    const over = this.world.view === 'over', p: Press = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false, what: over ? (e.button === 2 ? 'orbit' : 'pan') : 'look' };
    if ((this.live || (this.walkEdits && s.sel?.kind === 'wall')) && e.button === 0 && !this.presses.size && !this.taping) {
      const at = this.world.at(e.clientX, e.clientY)?.target, t = s.tool;
      p.target = at;
      // Take hold of what you are already holding, or of what is selected.
      const id = t?.kind === 'thing' ? t.thing.id : t?.kind === 'opening' ? t.opening.id : undefined;
      if (id && at && 'id' in at && at.id === id && e.pointerType !== 'mouse') { p.what = 'carry'; const held = this.pending?.project.things.find((x) => x.id === id); if (held) this.hold(this.pending!.project, held, { x: e.clientX, y: e.clientY }, true); }
      else if (!t && s.sel && at && JSON.stringify(at) === JSON.stringify(s.sel) && (at.kind === 'thing' || at.kind === 'opening') && !e.ctrlKey) { p.what = 'carry'; p.drop = true; }
      // Any of the things picked together can be dragged, and the rest come along.
      else if (!t && at?.kind === 'thing' && s.also.includes(at.id) && s.sel?.kind === 'thing' && !e.ctrlKey) { useStore.setState({ sel: at, also: [...s.also.filter((id) => id !== at.id), s.sel.id] }); p.what = 'carry'; p.drop = true; }
      // A handle on a finish on part of a wall moves that edge.
      const area = !t && s.sel?.kind === 'wall' ? this.areaOn(s.project, s.sel) : undefined, edge = area && (this.world.gripAt(e.clientX, e.clientY, e.pointerType === 'mouse' ? 16 : 26) as Edge | undefined);
      if (area && edge && s.sel?.kind === 'wall') {
        const g = edgesOf(area.f, area.area).find((q) => q.key === edge)!, a = this.world.screen(...g.at), b = this.world.screen(g.at[0] + g.way[0] * 12, g.at[1] + g.way[1] * 12, g.at[2] + g.way[2] * 12);
        if (a && b) { p.what = 'size'; p.drop = false; p.edge = { edge, room: s.sel.room, face: s.sel.face, area: area.area, px: { x: (b.x - a.x) / 12, y: (b.y - a.y) / 12 }, stamp: Date.now() }; this.pulled = edge; this.see(); }
      }
      // A handle on a picked cabinet pulls it to another stock size.
      const grip = !t && s.sel?.kind === 'thing' ? (this.world.gripAt(e.clientX, e.clientY, e.pointerType === 'mouse' ? 16 : 26) as Grip | undefined) : undefined, held = grip && s.project.things.find((x) => x.id === (s.sel as { id: string }).id);
      if (grip && held) {
        const size = thingSize(held, this.world.lookup(held.optionId)), g = gripAt(held, size, grip, elevOf(s.project, held, size)), a = this.world.screen(...g.at), b = this.world.screen(g.at[0] + g.way[0] * 12, g.at[1] + g.way[1] * 12, g.at[2] + g.way[2] * 12);
        if (a && b) { p.what = 'size'; p.drop = false; p.pull = { grip, thing: held, size, px: { x: (b.x - a.x) / 12, y: (b.y - a.y) / 12 }, stamp: Date.now() }; this.pulled = grip; this.see(); }
      }
    }
    this.presses.set(e.pointerId, p);
    if (this.presses.size === 2) this.startPinch();
  };

  private startPinch() {
    const [a, b] = [...this.presses.values()];
    for (const p of [a, b]) p.moved = true;
    if (a.what === 'carry' && a.drop && S().tool) S().hold(null);
    this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  private move = (raw: PointerEvent) => {
    const { world } = this;
    if (this.locked) {
      // The mouse looks around, except while a handle is dragged, when it moves the point that drags it.
      const sizing = [...this.presses.values()].some((q) => q.what === 'size');
      if (sizing) { this.virtual.x += raw.movementX; this.virtual.y += raw.movementY; } else { this.virtual = this.middle(); if (raw.movementX || raw.movementY) world.look(raw.movementX, raw.movementY); }
      for (const q of this.presses.values()) q.travel = (q.travel ?? 0) + Math.hypot(raw.movementX, raw.movementY);
    }
    const e = this.centered(raw);
    const p = this.presses.get(e.pointerId);
    if (!p) {
      if (e.pointerType !== 'mouse') return;
      this.aim = { x: e.clientX, y: e.clientY };
      if (this.taping?.from) this.stretchTape();
      if (this.sizing && !S().sel) this.remeasure();
      if (!this.live && !this.walkEdits) return;
      if (S().tool) { this.grip = { x: 0, y: 0, z: 0 }; this.see(); return; }
      this.pointAt(e.clientX, e.clientY, e.ctrlKey);
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y, px = p.x, py = p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (this.pinch && this.presses.size === 2) {
      const [a, b] = [...this.presses.values()], now = { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, was = this.pinch;
      if (world.view === 'over') {
        world.pan(was.x, was.y, now.x, now.y); world.zoom(was.d / Math.max(20, now.d), now.x, now.y);
        let spin = now.a - was.a; if (spin > Math.PI) spin -= Math.PI * 2; if (spin < -Math.PI) spin += Math.PI * 2;
        world.orbit(-spin, 0);
      } else world.look(-(now.x - was.x), -(now.y - was.y));
      this.pinch = now;
      return;
    }
    if (!p.moved) {
      if (Math.hypot(p.x - p.x0, p.y - p.y0) < (e.pointerType === 'mouse' ? 4 : 9) && (p.travel ?? 0) < 6) return;
      p.moved = true;
      if (p.what === 'carry' && p.drop) { this.pickUp({ x: p.x0, y: p.y0 }); if (!S().tool) p.what = world.view === 'over' ? 'pan' : 'look'; }
    }
    if (p.what === 'size') { this.pull(p); world.canvas.style.cursor = 'grabbing'; return; }
    // Sideways, a finger pulls the room along with it. A mouse turns your head instead. Up and down are the other way round: drag up to look down.
    if (p.what === 'carry') { this.aim = { x: p.x, y: p.y }; this.see(); } else if (p.what === 'look') world.look(e.pointerType === 'mouse' ? dx : -dx, -dy); else if (p.what === 'pan') world.pan(px, py, p.x, p.y); else world.orbit(dx * 0.006, dy * 0.005);
    if (S().tool && p.what !== 'carry' && e.pointerType === 'mouse') this.aim = { x: p.x, y: p.y };
    world.canvas.style.cursor = p.what === 'carry' || p.what === 'pan' ? 'grabbing' : 'move';
  };

  private up = (raw: PointerEvent) => {
    const e = this.centered(raw);
    const p = this.presses.get(e.pointerId);
    if (!p) return;
    this.presses.delete(e.pointerId);
    if (this.presses.size < 2) this.pinch = undefined;
    this.world.canvas.style.cursor = 'default';
    if (p.what === 'size') { this.pulling = undefined; this.pulled = undefined; this.stopped = undefined; this.see(); return; }
    if (e.type === 'pointercancel') { if (p.drop && S().tool) S().hold(null); return; }
    if (!p.moved) { if (e.button === 2) this.right(p.x, p.y); else this.tap(p.x, p.y, { shiftKey: e.shiftKey, altKey: e.altKey, ctrlKey: e.ctrlKey || e.metaKey, touch: e.pointerType !== 'mouse' }); return; }
    // Let go of something you dragged: it stays if it fits and goes back if it doesn't.
    if (p.drop && S().tool && !this.commit(false, e.altKey)) { const sel: Target | null = p.target ?? null; S().hold(null); this.choose(sel, true); }
  };

  /** Pull the edge of a finish on part of a wall a whole inch at a time, keeping it on the wall. */
  private pullEdge(p: Press, g: EdgePull) {
    const len = g.px.x ** 2 + g.px.y ** 2, s = S(), f = faceOf(s.project, g.room, g.face);
    if (len < 1e-4 || !f) return;
    const by = ((p.x - p.x0) * g.px.x + (p.y - p.y0) * g.px.y) / len, next = pullArea(f, g.area, g.edge, by), was = s.project.rooms.find((r) => r.id === g.room)?.cover[g.face];
    if (was && JSON.stringify(was.area) !== JSON.stringify(next)) s.edit((q) => { const c = q.rooms.find((r) => r.id === g.room)?.cover[g.face]; if (c) c.area = next; }, `edge-${g.face}-${g.stamp}`);
    this.see();
  }

  /** Pull a cabinet's handle as far as the pointer has gone along it, to the nearest stock size. What sits on it stays where it is. */
  private pull(p: Press) {
    if (p.edge) { this.pullEdge(p, p.edge); return; }
    const g = p.pull!, len = g.px.x ** 2 + g.px.y ** 2;
    if (len < 1e-4) return;
    const by = ((p.x - p.x0) * g.px.x + (p.y - p.y0) * g.px.y) / len, next = stretch(g.thing, g.size, g.grip, by), s = S();
    this.pulling = g.thing.id; this.pulled = g.grip;
    // A size that would run into something isn't taken: it stays at the last one that fit.
    const was = s.project.things.find((x) => x.id === next.id), trial = { ...s.project, things: s.project.things.map((x) => (x.id === next.id ? next : x)) };
    const hit = blockedBy(trial, next, this.world.lookup);
    if (hit) { if (this.stopped !== hit) { this.stopped = hit; s.say(hit); } this.see(); return; }
    this.stopped = undefined;
    if (was && JSON.stringify(was) !== JSON.stringify(next)) s.edit(() => trial, `pull-${next.id}-${g.stamp}`);
    this.see();
  }

  private wheelled = 0;
  private wheel = (e: WheelEvent) => {
    e.preventDefault();
    // With Shift, some browsers scroll sideways.
    const s = S(), d = Math.sign(e.deltaY || e.deltaX);
    if (e.shiftKey && s.tool && s.tool.kind !== 'brush' && s.tool.kind !== 'slide') { if (Date.now() - this.wheelled > 50) { this.wheelled = Date.now(); this.turn(d * 15); } return; }
    // What you hold goes farther away or comes closer.
    if (this.live && s.tool?.kind === 'thing' && this.world.view === 'walk') { if (Date.now() - this.wheelled > 40) { this.wheelled = Date.now(); this.nudge(0, -d * 6); } return; }
    // Otherwise it zooms: from above toward the mouse, and walking through without moving. Scrolling up zooms in.
    const by = Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022);
    if (this.world.view === 'over') this.world.zoom(by, e.clientX, e.clientY);
    else this.world.zoomWalk(1 / by);
  };

  /* ---------- The product strip ---------- */

  /** What the strip shows for a category: what is there now, your catalog, then samples. */
  static options(p: Project, category: string): (Option | null)[] {
    const at = (o: Option) => pickableAs(o, category) || (category === RAISED_BAR && o.category === 'Countertop') || (category === 'Ceiling' && o.category === 'Wall paint');
    const kind = categoryDef(category).kind, seen = new Set<string>(), off = S().off;
    // The same sample tile can be under more than one kind. Show it once. Anything switched off in its library isn't offered.
    const samples = SAMPLES.filter((o) => at(o) && isOn(off, o) && !seen.has(o.name) && !!seen.add(o.name));
    return [...(kind === 'item' ? [] : [null]), ...p.catalog.filter((o) => at(o) && isOn(off, o) && !(o.isNone && kind === 'object')), ...samples];
  }

  /** Use a product: on the selection if it fits there, or else take it in hand. */
  /**
   * Take a new cabinet or cupboard in hand, to set down with a click, finished like the others of its kind already in the house:
   * a cabinet stands on the floor, a cupboard hangs on the wall, and the corner ones are made to go in a corner.
   */
  addCabinet(id: string) {
    const s = S(), piece = pieceById(id);
    if (!piece) return;
    const category = categoryOfPiece(piece), like = s.project.things.find((t) => t.category === category && t.optionId);
    const thing: Thing = { ...newThing(category, like?.optionId ?? null, newId('t')), size: usualFit(piece), custom: true, piece: piece.id, ...(piece.corner ? { corner: true } : {}), ...(like?.topId ? { topId: like.topId } : {}) };
    this.grip = { x: 0, y: 0, z: 0 };
    s.select(null);
    s.hold({ kind: 'thing', thing });
  }

  /**
   * Swap a thing for another of its kind where it is: a cabinet, cupboard or tall cabinet for another stock piece, at the real size nearest the one it was,
   * or anything else for another product, at that product's own size. Nothing is swapped that would run into something.
   */
  replace(id: string, to: { piece: string } | { optionId: string }) {
    const s = S(), lookup = this.world.lookup, t = s.project.things.find((x) => x.id === id);
    if (!t) return;
    let next: Thing, name: string;
    if ('piece' in to) {
      const piece = pieceById(to.piece);
      if (!piece) return;
      const was: Thing = { ...t, piece: piece.id };
      if (piece.corner) { was.corner = true; delete was.boxes; } else delete was.corner;
      next = toStock(was, thingSize(t, lookup(t.optionId)));
      name = piece.name.toLowerCase();
    } else {
      const option = lookup(to.optionId);
      if (!option) return;
      next = { ...t, optionId: option.id };
      // A shelf stays the length it was cut to.
      if (option.sizeIn && !CUT[shapeOf(t)]) { delete next.custom; delete next.boxes; }
      name = option.name;
    }
    const trial = { ...s.project, things: s.project.things.map((x) => (x.id === id ? next : x)) }, hit = blockedBy(trial, next, lookup);
    if (hit) { s.say(`${name[0].toUpperCase()}${name.slice(1)} won't fit there. ${hit}${/[.!?]$/.test(hit) ? '' : '.'}`); return; }
    s.edit(() => trial);
    s.say(`Swapped in ${'piece' in to ? `a ${name}` : name}.`, true);
  }

  use(category: string, option: Option | null) {
    const s = S(), kind = categoryDef(category).kind;
    if (kind === 'item') {
      if (!option) return;
      const room = s.project.rooms.find((r) => r.id === s.roomId);
      if (!room) return;
      const has = room.extras.some((e) => e.optionId === option.id);
      s.edit((p) => { const r = p.rooms.find((x) => x.id === s.roomId)!; r.extras = has ? r.extras.filter((e) => e.optionId !== option.id) : [...r.extras, { optionId: option.id }]; });
      s.say(has ? `Took ${option.name} off the list for ${room.name}.` : `Added ${option.name} to the list for ${room.name}.`, true);
      return;
    }
    if (s.sel && categoriesFor(s.project, s.sel).includes(category)) { const next = put(s.project, s.sel, s.scope, category, option?.id ?? null); if (next) s.edit(() => next, `use-${JSON.stringify(s.sel)}`); return; }
    if (kind !== 'object') { s.hold({ kind: 'brush', category, optionId: option?.id ?? null }); return; }
    this.grip = { x: 0, y: 0, z: 0 };
    const held = s.tool?.kind === 'thing' && fits(s.tool.thing.category, category) ? s.tool : undefined;
    s.hold({ kind: 'thing', thing: held ? { ...held.thing, optionId: option?.id ?? null } : newThing(category, option?.id ?? null, newId('t')), turned: held?.turned, ...(held?.from ? { from: held.from } : {}) });
  }

  /** Step through the products for whatever is selected or in hand. */
  cycle(by: number) {
    const s = S(), t = s.tool, category = t?.kind === 'thing' && t.from ? t.thing.category : s.category;
    if (!category) return;
    const list = Hands.options(s.project, category), now = t ? (t.kind === 'thing' ? t.thing.optionId : t.kind === 'brush' ? t.optionId : null) : s.sel ? chosenOn(s.project, s.sel, category) : null;
    if (!list.length || categoryDef(category).kind === 'item' || (t && t.kind !== 'thing' && t.kind !== 'brush')) return;
    if (!t && !s.sel) { this.use(category, list.find((o) => o) ?? null); return; }
    const i = list.findIndex((o) => (o?.id ?? null) === now);
    this.use(category, list[(i + by + list.length) % list.length]);
  }

  add(kind: OpeningKind | 'wall') {
    const s = S(), id = newId(kind);
    this.grip = { x: 0, y: 0, z: 0 };
    if (kind === 'wall') s.hold({ kind: 'wall', wall: { id, a: [0, 0], b: [0, 0], t: 5 }, flat: this.world.ahead().x === 0, length: 72 });
    else s.hold({ kind: 'opening', opening: { id, wall: '', kind, at: 0, ...OPENING_SIZE[kind], ...(kind === 'door' ? { hinge: 'lo' as const, swing: '-' as const } : {}) } });
  }
}
