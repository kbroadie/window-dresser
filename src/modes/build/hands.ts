import { affected, categoriesFor, chosenOn, cover, coverOf, newThing, put } from '../../model/apply';
import { originalOf } from '../../data/defaultProject';
import { SAMPLES } from '../../data/samples';
import { newId } from '../../io/schema';
import { CATEGORIES, categoryDef, categoryRank, fits, pickableAs, RAISED_BAR, WALL_AREA, type CategoryGroup } from '../../model/categories';
import { canFlip, canTurn, flipThing, measures, measuresIn, movedTo, moveWall, nameOf, OPENING_NAMES, OPENING_SIZE, placeAt, placeOpening, placeWall, removeWall, turnThing } from '../../model/place';
import { faces, isFlat, opensHow, wallLine } from '../../model/structure';
import { layoutChoices } from '../../textures/pattern';
import { alongOf, family, middle, mountOf, thingSize } from '../../model/things';
import type { Cover, Opening, OpeningKind, Option, Project, Target, Thing } from '../../model/types';
import { useStore, type Tool } from '../../store';
import type { World } from '../../world/World';

/** Turns pointing, dragging and keys into changes to the house. The store says what you have in hand; this works out where it goes. */

const S = useStore.getState;

/** What the tools are showing but haven't done yet. */
interface Pending { project: Project; problem?: string; on?: Target }

/** Something the pointer is doing while it is down. */
interface Press { id: number; x0: number; y0: number; x: number; y: number; moved: boolean; what: 'look' | 'carry' | 'pan' | 'orbit'; drop?: boolean; target?: Target }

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

/** Keys a browser keeps for itself, like Ctrl + W, unless the page has the whole screen. */
const OURS = ['Escape', 'Tab', 'ControlLeft', 'ControlRight', 'Space', ...'WASDERFGQBCVMTOHZYNXLP'.split('').map((k) => `Key${k}`), ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `Digit${n}`)];
type Keyboard = { lock?: (codes: string[]) => Promise<void>; unlock?: () => void };
/** Take the whole screen, and those keys with it where the browser allows that, or give it back. Only ever when you ask. */
export async function fullScreen(on: boolean) {
  const k = (navigator as Navigator & { keyboard?: Keyboard }).keyboard;
  if (!on) { k?.unlock?.(); if (document.fullscreenElement) await document.exitFullscreen(); return; }
  if (!document.fullscreenEnabled) return;
  if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  await k?.lock?.(OURS);
}
const optionOf = (t: Tool | null) => (t?.kind === 'thing' ? t.thing.category + t.thing.optionId : t?.kind === 'brush' ? t.category + t.optionId : t?.kind === 'opening' ? t.opening.kind : undefined);

/** Something on the screen needs the mouse: a dialog, the clock, the view from above, or a build menu or something picked while nothing is in hand. */
const busy = (s: ReturnType<typeof S>) => !!s.dialogs.length || !!s.patterns || s.view === 'over' || (s.mode === 'build' && !s.shared && (s.list || (!s.tool && (s.menu || !!s.sel))));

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
  /** Looking around with the mouse alone, aiming at the middle of the screen. */
  locked = false;
  /** The mouse was let go on purpose, for a menu, and not by Esc. */
  private back = false;
  /** Asked the browser for the mouse and waiting to hear. */
  private asking = false;
  private byClick = false;
  /** Times the browser wouldn't hand over the mouse. After a few, you drag to look instead. */
  private refused = 0;
  /** What was in hand before this. */
  private last: Tool | null = null;

  constructor(private world: World, private problem: (text: string | undefined) => void) {
    const c = world.canvas, on = <K extends keyof HTMLElementEventMap>(t: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { c.addEventListener(t, f, o); this.off.push(() => c.removeEventListener(t, f)); };
    c.style.touchAction = 'none';
    on('pointerdown', this.down); on('pointermove', this.move); on('pointerup', this.up); on('pointercancel', this.up);
    on('pointerleave', () => { if (!this.presses.size && !this.locked) { this.hover = undefined; this.remark(); } });
    on('wheel', this.wheel, { passive: false });
    on('contextmenu', (e) => e.preventDefault());
    const lock = () => {
      this.locked = world.captured = document.pointerLockElement === c;
      this.hover = undefined; this.asking = false;
      const ours = this.back;
      this.back = false;
      if (this.locked) { this.refused = -1; this.aim = this.center(); (document.activeElement as HTMLElement | null)?.blur?.(); } else world.letGo();
      this.viewed();
      this.lockChanged?.(this.locked);
      // Let go by Esc and not for a menu: Esc does the rest.
      if (!this.locked && !ours && !this.leaving) this.escaped?.(); else settle();
    };
    // Only a click on the house that didn't get the mouse counts against the browser.
    const refuse = () => { this.asking = false; if (this.byClick && this.refused >= 0) this.refused++; };
    // Ctrl + W closes a tab unless the page has the whole screen, and some browsers never give it up. While you have the mouse, they ask first.
    const stay = (e: BeforeUnloadEvent) => { if (this.locked) e.preventDefault(); };
    document.addEventListener('pointerlockchange', lock); document.addEventListener('pointerlockerror', refuse); addEventListener('beforeunload', stay);
    // The mouse either looks around or works a menu, never both. Once everything has changed, give it to whichever needs it.
    let settling = false;
    const settle = () => {
      if (settling) return;
      settling = true;
      queueMicrotask(() => {
        settling = false;
        if (this.leaving) return;
        if (busy(S())) { if (this.locked) { this.back = true; document.exitPointerLock(); } return; }
        // The browser only hands it over right after a click or a key, and Esc doesn't count. Then a click on the house takes it.
        if (!this.locked && matchMedia('(hover: hover) and (pointer: fine)').matches && (navigator as { userActivation?: { isActive: boolean } }).userActivation?.isActive !== false) this.lock();
      });
    };
    this.off.push(() => { document.removeEventListener('pointerlockchange', lock); document.removeEventListener('pointerlockerror', refuse); removeEventListener('beforeunload', stay); }, useStore.subscribe((s, was) => {
      if (busy(s) !== busy(was)) settle();
      if (s.tool !== was.tool) this.took(was.tool);
      if (s.mode !== was.mode) this.hover = undefined;
      if (s.project !== was.project || s.textures !== was.textures || s.tool !== was.tool || s.sel !== was.sel || s.scope !== was.scope || s.category !== was.category || s.mode !== was.mode || s.shared !== was.shared || s.original !== was.original) this.see();
    }));
    this.see();
  }
  lockChanged?: (on: boolean) => void;
  /** The browser gave the mouse back without being asked, which is what Esc does. */
  escaped?: () => void;
  private leaving = false;

  stop() { this.leaving = true; this.off.forEach((f) => f()); if (this.locked) document.exitPointerLock(); }

  private get live() { const s = S(); return s.mode === 'build' && !s.shared; }
  private center() { const r = this.world.canvas.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * (S().tool && !this.locked ? 0.56 : 0.5) }; }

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
  viewed = () => {
    if (this.locked) {
      const m = this.center(), hit = this.world.at(m.x, m.y);
      this.hover = this.live && !S().tool && hit?.target ? JSON.stringify(hit.target) : undefined;
    }
    this.see();
  };

  /** Work out what the tool would do where it is aimed, and show it. */
  see = () => {
    const s = S();
    this.pending = this.live ? this.plan(s.tool, s.project) : undefined;
    const shown = s.shared?.project ?? (s.original ? originalOf(s.project) : this.pending?.project ?? s.project);
    this.world.show(shown, s.textures);
    this.remark();
    const t = s.tool, held = t?.kind === 'thing' && this.pending?.project.things.find((x) => x.id === t.thing.id);
    const q = this.pending?.project, o = t?.kind === 'opening' && this.pending?.on ? q?.openings.find((x) => x.id === t.opening.id) : undefined, wall = this.wallIn(t);
    this.world.measure(held ? measures(q!, held, this.world.lookup) : o ? measuresIn(q!, { opening: o }) : wall ? measuresIn(q!, { wall }) : []);
    this.problem(t && this.live ? this.pending?.problem : undefined);
  };

  private wallIn(t: Tool | null) { return this.pending && (t?.kind === 'wall' ? t.wall.id : t?.kind === 'slide' ? t.wall : undefined); }

  private remark() {
    const s = S(), w = this.world;
    w.clearMarks();
    if (!this.live) return;
    const t = s.tool, on = this.pending?.on;
    if (t?.kind === 'brush') { if (on) w.mark(affected(s.project, on, s.scope, t.category), 'pick'); return; }
    const wall = this.wallIn(t);
    if (wall) { w.mark(faces(this.pending!.project).filter((f) => f.wall.id === wall).map((f) => ({ kind: 'wall', room: f.room, face: f.id })), 'good'); return; }
    if (t) { if (on) w.mark([on], this.pending?.problem ? 'bad' : 'good'); return; }
    if (s.sel) w.mark(this.sweep(s.sel), 'pick');
    if (this.hover) { const h = JSON.parse(this.hover) as Target; if (this.hover !== JSON.stringify(s.sel)) w.mark([h], 'hover'); }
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
        const home = t.from ? p.things.find((x) => x.id === t.from) : undefined, riders = new Set(home ? [home.id, ...this.riders(p, home.id)] : []);
        const top = mountOf(t.thing) === 'top', hit = world.at(aim.x, aim.y, riders, top);
        const base: Project = home ? p : { ...p, things: [...p.things, t.thing] };
        if (!hit) return { project: base, problem: 'Point at the house', on: { kind: 'thing', id: t.thing.id } };
        const a = hit.aim, g = this.grip, from = { ...a, x: a.x + g.x, y: a.y + g.y, z: a.z + g.z };
        // Something new faces you until you turn it.
        const way = world.ahead(), fresh = home || t.turned || !['floor', 'ceiling'].includes(mountOf(t.thing)) ? t.thing : { ...t.thing, rot: (Math.round((Math.atan2(way.x, -way.y) * 180) / Math.PI) + 360) % 360 };
        const spot = placeAt(p, home ? { ...t.thing, id: home.id } : fresh, from, lookup, { turned: t.turned });
        return { project: { ...base, things: home ? movedTo(p.things, home, spot.thing) : [...p.things, spot.thing] }, problem: spot.problem, on: { kind: 'thing', id: spot.thing.id } };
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
      s.hold(null); if (!this.locked) this.choose({ kind: 'thing', id: t.from ?? t.thing.id });
    } else if (t.kind === 'opening') { s.hold(null); if (!this.locked) this.choose({ kind: 'opening', id: t.opening.id }); }
    else if (t.kind === 'wall' && this.locked) s.hold(null);
    else if (t.kind === 'wall') { s.hold(null); const f = faces(S().project).filter((x) => x.wall.id === t.wall.id).sort((a, b) => Number(b.room === s.roomId) - Number(a.room === s.roomId))[0]; if (f) this.choose({ kind: 'wall', room: f.room, face: f.id }); }
    else s.hold(null);
    return true;
  }

  /** A right click on a backsplash brings up patterns for it where you clicked. Anywhere else it puts down what is in hand. */
  private right(x: number, y: number) {
    const s = S(), at = s.tool || s.original || s.shared ? undefined : this.world.at(x, y)?.target;
    if (at?.kind === 'thing' && s.project.things.find((t) => t.id === at.id)?.category === WALL_AREA) useStore.setState({ patterns: { id: at.id, x, y } });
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

  /** True where a click takes the mouse, and false where you drag to look: from above, and where the browser won't allow it. */
  private get takes() { return S().view === 'walk' && this.refused < 3 && 'requestPointerLock' in this.world.canvas; }

  /** Aim with the middle of the screen, so the mouse only looks around. Straight from the mouse, without the speeding up Windows does. */
  lock(byClick = false) {
    if (this.locked || this.asking || !this.takes) return;
    this.asking = true; this.byClick = byClick;
    const c = this.world.canvas, ask = async (o?: PointerLockOptions) => { await c.requestPointerLock(o); };
    void ask({ unadjustedMovement: true }).catch((e: DOMException) => (e.name === 'NotSupportedError' ? ask() : undefined)).catch(() => {});
  }

  /** Open or shut the door or window in front of you, work a light switch, or pick up what you are looking at. */
  grab() {
    const s = S(), m = this.center(), hit = this.world.at(m.x, m.y), door = this.world.door(hit), t = hit?.target;
    if (door) { this.world.use(door); return; }
    if (!this.live || s.tool || t?.kind !== 'thing') return;
    if (JSON.stringify(t) !== JSON.stringify(s.sel)) this.choose(t);
    this.pickUp(m);
  }

  opens(id: string) { return this.world.opens(id); }
  /** A switch in a room with lamps. */
  works(id: string) { return this.world.works(id); }
  work(id: string) { this.world.use(id); }

  private spinning?: ReturnType<typeof setInterval>;
  /** Turn what is in hand now, and again and again while the button is held. */
  private spin(by: number) { this.stopSpin(); this.turn(by); this.spinning = setInterval(() => this.turn(by), 140); }
  private stopSpin() { clearInterval(this.spinning); this.spinning = undefined; }

  private tried = 0;
  /** E in Build: set down what you hold, or pick up what you are looking at, or pick the wall, floor or ceiling there. With Shift, keep another in hand. E again soon after sets it down even where something is in the way. */
  workshop(again = false) {
    const s = S();
    if (!this.live) { this.grab(); return; }
    if (s.tool) { const anyway = Date.now() - this.tried < 2000; this.tried = this.commit(again, anyway) ? 0 : Date.now(); return; }
    const m = this.center(), t = this.world.at(m.x, m.y)?.target;
    if (!t) { s.select(null); return; }
    if (t.kind === 'thing' || t.kind === 'opening') { if (JSON.stringify(t) !== JSON.stringify(s.sel)) this.choose(t); this.pickUp(m); return; }
    this.choose(t);
  }

  /** R in Build: put away what you hold or are looking at. */
  store() {
    const s = S();
    if (!this.live) return;
    if (s.tool) { if ('from' in s.tool && s.tool.from) this.remove(); else this.cancel(); return; }
    const m = this.center(), t = this.world.at(m.x, m.y)?.target;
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

  /** Click in the open: pick something, set down what you hold, or use the brush. */
  private tap(x: number, y: number, e: { shiftKey: boolean; altKey: boolean; touch: boolean }) {
    const s = S();
    // With nothing to build, a tap opens and shuts things, and works the switches.
    if (!this.live) { const door = !this.locked && this.world.door(this.world.at(x, y)); if (door) this.world.use(door); return; }
    if (s.tool) {
      this.aim = { x, y };
      this.grip = { x: 0, y: 0, z: 0 };
      this.see();
      // With a finger you aim first and then press the check mark, so a stray tap never leaves a sofa behind.
      if (!e.touch || s.tool.kind === 'brush') this.commit(e.shiftKey, e.altKey);
      return;
    }
    this.choose(this.world.at(x, y)?.target ?? null);
  }

  choose(t: Target | null) {
    const s = S(), same = !!t && JSON.stringify(t) === JSON.stringify(s.sel);
    s.select(same ? null : t);
    if (!t || same) return;
    const all = categoriesFor(s.project, t);
    // Open on whatever it is made of now.
    if (!s.category || !all.includes(s.category)) s.setCategory(all.find((c) => { const o = this.world.lookup(chosenOn(s.project, t, c)); return !!o && pickableAs(o, c); }) ?? all[0] ?? null);
  }

  /* ---------- The pointer ---------- */

  private down = (e: PointerEvent) => {
    const c = this.world.canvas, s = S();
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (this.locked && e.pointerType === 'mouse') {
      // The middle button looks down from above, the way it changes the view in a game.
      if (e.button === 1) { e.preventDefault(); s.setView(s.view === 'walk' ? 'over' : 'walk'); return; }
      // With something in hand, the two buttons turn it for as long as they are held.
      if (this.live && s.tool && (e.button === 0 || e.button === 2) && (s.tool.kind === 'thing' || s.tool.kind === 'wall' || s.tool.kind === 'opening')) { this.spin(e.button === 0 ? -15 : 15); return; }
      const m = this.center();
      if (e.button === 0) this.tap(m.x, m.y, { shiftKey: e.shiftKey, altKey: e.altKey, touch: false }); else if (e.button === 2) this.right(m.x, m.y);
      return;
    }
    // A click on the house puts away whatever menu is open and goes back to looking around.
    if (e.pointerType === 'mouse' && this.takes) {
      const was = s.patterns;
      useStore.setState({ menu: false, list: false, patterns: null });
      // Unless it is a right click on a backsplash, which brings up its patterns there.
      if (e.button === 2 && !was) { this.right(e.clientX, e.clientY); if (S().patterns) return; }
      if (!s.tool) s.select(null); this.lock(true); return;
    }
    c.setPointerCapture(e.pointerId);
    const over = this.world.view === 'over', p: Press = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false, what: over ? (e.button === 2 ? 'orbit' : 'pan') : 'look' };
    if (this.live && e.button === 0 && !this.presses.size) {
      const at = this.world.at(e.clientX, e.clientY)?.target, t = s.tool;
      p.target = at;
      // Take hold of what you are already holding, or of what is selected.
      const id = t?.kind === 'thing' ? t.thing.id : t?.kind === 'opening' ? t.opening.id : undefined;
      if (id && at && 'id' in at && at.id === id && e.pointerType !== 'mouse') { p.what = 'carry'; const held = this.pending?.project.things.find((x) => x.id === id); if (held) this.hold(this.pending!.project, held, { x: e.clientX, y: e.clientY }, true); }
      else if (!t && s.sel && at && JSON.stringify(at) === JSON.stringify(s.sel) && (at.kind === 'thing' || at.kind === 'opening')) { p.what = 'carry'; p.drop = true; }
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

  private move = (e: PointerEvent) => {
    const { world } = this;
    if (this.locked && e.pointerType === 'mouse') { world.aim(e.movementX, e.movementY, S().sensitivity); return; }
    const p = this.presses.get(e.pointerId);
    if (!p) {
      if (e.pointerType !== 'mouse') return;
      if (this.takes) { world.canvas.style.cursor = 'crosshair'; return; }
      this.aim = { x: e.clientX, y: e.clientY };
      if (!this.live) return;
      if (S().tool) { this.grip = { x: 0, y: 0, z: 0 }; this.see(); return; }
      const t = world.at(e.clientX, e.clientY)?.target, h = t && JSON.stringify(t);
      world.canvas.style.cursor = h ? (h === JSON.stringify(S().sel) && (t!.kind === 'thing' || t!.kind === 'opening') ? 'grab' : 'pointer') : 'default';
      if (h !== this.hover) { this.hover = h; this.remark(); }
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
      if (Math.hypot(p.x - p.x0, p.y - p.y0) < (e.pointerType === 'mouse' ? 4 : 9)) return;
      p.moved = true;
      if (p.what === 'carry' && p.drop) { this.pickUp({ x: p.x0, y: p.y0 }); if (!S().tool) p.what = world.view === 'over' ? 'pan' : 'look'; }
    }
    // Sideways, a finger pulls the room along with it. A mouse turns your head instead.
    if (p.what === 'carry') { this.aim = { x: p.x, y: p.y }; this.see(); } else if (p.what === 'look') world.look(e.pointerType === 'mouse' ? dx : -dx, dy); else if (p.what === 'pan') world.pan(px, py, p.x, p.y); else world.orbit(dx * 0.006, dy * 0.005);
    if (S().tool && p.what !== 'carry' && e.pointerType === 'mouse') this.aim = { x: p.x, y: p.y };
    world.canvas.style.cursor = p.what === 'carry' || p.what === 'pan' ? 'grabbing' : 'move';
  };

  private up = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') this.stopSpin();
    const p = this.presses.get(e.pointerId);
    if (!p) return;
    this.presses.delete(e.pointerId);
    if (this.presses.size < 2) this.pinch = undefined;
    this.world.canvas.style.cursor = 'default';
    if (e.type === 'pointercancel') { if (p.drop && S().tool) S().hold(null); return; }
    if (!p.moved) { if (e.button === 2) this.right(p.x, p.y); else this.tap(p.x, p.y, { shiftKey: e.shiftKey, altKey: e.altKey, touch: e.pointerType !== 'mouse' }); return; }
    // Let go of something you dragged: it stays if it fits and goes back if it doesn't.
    if (p.drop && S().tool && !this.commit(false, e.altKey)) { const sel: Target | null = p.target ?? null; S().hold(null); this.choose(sel); }
  };

  private wheelled = 0;
  private wheel = (e: WheelEvent) => {
    e.preventDefault();
    // With Shift, some browsers scroll sideways.
    const s = S(), d = Math.sign(e.deltaY || e.deltaX);
    if (e.shiftKey && s.tool && s.tool.kind !== 'brush' && s.tool.kind !== 'slide') { if (Date.now() - this.wheelled > 50) { this.wheelled = Date.now(); this.turn(d * 15); } return; }
    // What you hold goes farther away or comes closer.
    if (this.live && s.tool?.kind === 'thing' && this.world.view === 'walk') { if (Date.now() - this.wheelled > 40) { this.wheelled = Date.now(); this.nudge(0, -d * 6); } return; }
    if (this.world.view === 'over') { this.world.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022), e.clientX, e.clientY); return; }
    if (this.live && Date.now() - this.wheelled > 110) { this.wheelled = Date.now(); this.cycle(d); }
  };

  /* ---------- The product strip ---------- */

  /** What the strip shows for a category: what is there now, your catalog, then samples. */
  static options(p: Project, category: string): (Option | null)[] {
    const at = (o: Option) => pickableAs(o, category) || (category === RAISED_BAR && o.category === 'Countertop') || (category === 'Ceiling' && o.category === 'Wall paint');
    const kind = categoryDef(category).kind, seen = new Set<string>();
    // The same sample tile can be under more than one kind. Show it once.
    const samples = SAMPLES.filter((o) => at(o) && !seen.has(o.name) && !!seen.add(o.name));
    return [...(kind === 'item' ? [] : [null]), ...p.catalog.filter((o) => at(o) && !(o.isNone && kind === 'object')), ...samples];
  }

  /** Use a product: on the selection if it fits there, or else take it in hand. */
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
