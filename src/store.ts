import { categoryDef, type CategoryGroup } from './model/categories';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import { create } from 'zustand';
import { EDITING } from './config';
import { asItIs, defaultProject, oldKitchen, withKitchen, withSlab } from './data/defaultProject';
import type { Shared } from './io/share';
import type { Part } from './modes/build/hands';
import { FILE, isFile } from './io/address';
import { hasFree } from './io/free';
import { planOf } from './io/carry';
import { same } from './io/change';
import { isOld, isRough, parseProject, parseTextures } from './io/schema';
import type { Scope } from './model/apply';
import { EYE, FIELD, SENSITIVITY } from './model/legs';
import { clockAt } from './model/sun';
import type { Opening, Project, StoredTexture, Target, Textures, Thing, Wall } from './model/types';
import { asTurn, type Turn } from './render/turn';

export type Mode = 'buy' | 'build' | 'showroom' | 'docs' | 'rooms';

/** A phone, held in the hand, opens to one room at a time. */
const PHONE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700;
/** Always there, whether or not the house can be changed: one room at a time with samples to try, and the drawings. */
const ALWAYS: Mode[] = ['rooms', 'docs'];
/** On your feet, or looking down with the roof off. */
export type View = 'walk' | 'over';
export type Theme = 'light' | 'dark';
/** The parts of Options. */
export type OptionsTab = 'house' | 'camera' | 'display' | 'keys' | 'samples' | 'data';
export type DialogState =
  | { kind: 'edit'; id: string | null; category?: string }
  | { kind: 'texture'; id: string }
  | { kind: 'apply'; id: string }
  | { kind: 'import' }
  | { kind: 'compareProducts' }
  | { kind: 'looks'; roomId: string }
  | { kind: 'presets' }
  | { kind: 'room'; roomId: string }
  | { kind: 'budget' }
  | { kind: 'rooms' }
  | { kind: 'share' }
  /** The menu Esc brings up, as a game pauses. */
  | { kind: 'options'; tab?: OptionsTab }
  | { kind: 'mixer' }
  /** Distances measured in the real house, typed in on a floor plan. */
  | { kind: 'measured' };

/** What you have in hand. */
export type Tool =
  /** Something to set down. `from` is the thing it was picked up from, if it was already in the house. */
  | { kind: 'thing'; thing: Thing; from?: string; turned?: boolean }
  | { kind: 'opening'; opening: Opening; from?: string }
  | { kind: 'wall'; wall: Wall; flat: boolean; length: number }
  /** Sliding a wall sideways. */
  | { kind: 'slide'; wall: string }
  /** A finish to put on whatever you click. Null puts back what is there now. */
  | { kind: 'brush'; category: string; optionId: string | null };

/** Where you are standing, kept between visits. */
export interface Pose { x: number; y: number; yaw: number; pitch: number; /** Eye height, in inches. Unset is the usual height. */ z?: number }

interface State {
  ready: boolean;
  project: Project;
  textures: Textures;
  past: Project[];
  future: Project[];
  saveError?: string;
  /** Someone else's design, being looked at. */
  shared: Shared | null;

  mode: Mode;
  view: View;
  roomId: string;
  /** Set to send you to a room. */
  /** Where to go next. A cut gets there at once, without the camera flying there. */
  goto: { roomId: string; key: number; cut?: boolean } | null;
  /** How the plan is turned on the page. */
  turn: Turn;
  /** Every door held open. */
  doors: boolean;
  /** Every door taken off its hinges. */
  bare: boolean;
  /** Every lamp in the house is on. */
  lightsOn: boolean;
  /** Sun and shadows, or the same light on everything. */
  shade: boolean;
  /** Where the sun is: the date and time on a clock in Palm Springs, like 2026-10-15T14:30. */
  sun: string;
  /** The sun follows the clock. */
  live: boolean;
  /** How far the mouse turns your head, on the same scale as Counter-Strike. */
  sensitivity: number;
  /** How high your eyes are, in inches. */
  eye: number;
  /** How much you see across the longer side of the screen, in degrees. */
  field: number;
  /** Which of the camera's speeds, slow to fast. */
  speed: number;
  /** How many pixels the house is drawn with, from a half to all. */
  detail: number;
  /** The finishes taken off, to see the studs, plates, headers, beams and roof joists. */
  framing: boolean;
  /** The house shown as it is now, before the remodel. Nothing in it changes. */
  original: boolean;
  /** Products picked for the number keys, in order. */
  favorites: string[];
  /** Products switched off in their library, so they aren't offered. What is already in the house stays. */
  off: string[];
  /** The build menu along the bottom is showing. */
  menu: boolean;
  /** Patterns for a backsplash, open where it was right-clicked. */
  patterns: { target: Target; part: Part; x: number; y: number } | null;
  /** A sample to add, or to change, asked for from Options. Rooms opens it. */
  sample: { optionId?: string } | null;
  /** Unset follows the device. */
  theme?: Theme;
  sel: Target | null;
  /** More things picked with Ctrl along with `sel`, which they move with. */
  also: string[];
  tool: Tool | null;
  scope: Scope;
  /** The product category open along the bottom of Build. */
  category: string | null;
  group: CategoryGroup | null;
  /** The list of what's in the room. */
  list: boolean;
  dialogs: DialogState[];
  compareIds: string[];
  toast: { text: string; undo?: boolean; key: number } | null;

  /** Change the project. Edits that share a key and come close together undo as one step. */
  edit: (recipe: (p: Project) => Project | void, key?: string) => void;
  undo: () => void;
  redo: () => void;
  replaceAll: (p: Project, t: Textures) => void;
  saveTexture: (id: string, t: StoredTexture) => void;

  setMode: (m: Mode) => void;
  setView: (v: View) => void;
  openRoom: (id: string, cut?: boolean) => void;
  setTurn: (t: Turn) => void;
  setDoors: (open: boolean) => void;
  setShade: (on: boolean) => void;
  setSun: (at: string) => void;
  /** Follow the clock again. */
  setNow: () => void;
  setSensitivity: (n: number) => void;
  setEye: (inches: number) => void;
  setField: (degrees: number) => void;
  setSpeed: (n: number) => void;
  /** Add a product to the number keys, or take it off. */
  favor: (id: string) => void;
  /** Switch products off in their library, or back on. */
  switchOff: (ids: string[], off: boolean) => void;
  setTheme: (t: Theme) => void;
  /** Pick something, or nothing. Anything else picked is let go, unless `keep`. */
  select: (t: Target | null, keep?: boolean) => void;
  /** Ctrl and a click: add a thing to what is picked, or take it out. */
  pickToo: (id: string) => void;
  hold: (t: Tool | null) => void;
  setScope: (s: Scope) => void;
  setCategory: (c: string | null) => void;
  setGroup: (g: CategoryGroup | null) => void;
  open: (d: DialogState) => void;
  close: () => void;
  toggleCompare: (id: string) => void;
  say: (text: string, undo?: boolean) => void;
}

let lastKey: string | undefined;
let lastAt = 0;

const PREFS = 'window-dresser:view';
/** Goes up when doors or eyes start out differently. What was saved before that only held the old start. */
const PREFS_VERSION = 3;
const prefs = (() => {
  try { return JSON.parse(localStorage.getItem(PREFS) ?? '{}') as { mode?: Mode; view?: View; roomId?: string; theme?: Theme; turn?: number; doors?: boolean; bare?: boolean; shade?: boolean; sensitivity?: number; eye?: number; field?: number; speed?: number; detail?: number; framing?: boolean; favorites?: string[]; off?: string[]; pose?: Pose; v?: number }; } catch { return {}; }
})();
if (prefs.v !== PREFS_VERSION) { delete prefs.doors; delete prefs.eye; }
let pose = prefs.pose;
export const lastPose = () => pose;
const savePrefs = () => {
  const s = useStore.getState();
  try { localStorage.setItem(PREFS, JSON.stringify({ mode: s.mode, view: s.view, roomId: s.roomId, theme: s.theme, turn: s.turn, doors: s.doors, bare: s.bare, shade: s.shade, sensitivity: s.sensitivity, eye: s.eye, field: s.field, speed: s.speed, detail: s.detail, framing: s.framing, favorites: s.favorites, off: s.off, pose, v: PREFS_VERSION })); } catch { /* private mode */ }
};
/** How much a change takes in, remembered for each kind of thing. */
/** What was open along the bar before something was picked, to go back to after. */
let before: { category: string | null; group: CategoryGroup | null } = { category: null, group: null };
const scopes: Record<Target['kind'], Scope> = { thing: 'one', opening: 'one', wall: 'room', floor: 'one', ceiling: 'one' };
export const savePose = (p: Pose) => { pose = p; savePrefs(); };

/** The new value, with every part that didn't really change swapped for the old one, so the 3D house only redraws what did. */
export function keepSame<T>(was: T, now: T): T {
  if (was === now || typeof was !== 'object' || typeof now !== 'object' || !was || !now || Array.isArray(was) !== Array.isArray(now)) return now;
  if (Array.isArray(now)) {
    const old = was as unknown[], byId = new Map(old.filter((o): o is { id: string } => !!(o as { id?: string } | null)?.id).map((o) => [o.id, o]));
    const out = now.map((v, i) => keepSame(byId.get((v as { id?: string } | null)?.id ?? '') ?? old[i], v));
    return out.length === old.length && out.every((v, i) => v === old[i]) ? was : (out as T);
  }
  const a = was as Record<string, unknown>, b = now as Record<string, unknown>, keys = Object.keys(b);
  const out: Record<string, unknown> = {};
  for (const k of keys) out[k] = keepSame(a[k], b[k]);
  return keys.length === Object.keys(a).length && keys.every((k) => out[k] === a[k]) ? was : (out as T);
}

/** Let go of anything that isn't in the house any more. */
const alsoThere = (p: Project, also: string[]) => (also.length ? also.filter((id) => p.things.some((t) => t.id === id)) : also);
const stillThere = (p: Project, sel: Target | null) =>
  sel && (sel.kind === 'thing' ? p.things.some((t) => t.id === sel.id) : sel.kind === 'opening' ? p.openings.some((o) => o.id === sel.id) : p.rooms.some((r) => r.id === sel.room)) ? sel : null;

/** Doors open, with the sun where it is now. */
export const plainView = () => ({ doors: true, shade: true, sun: clockAt(new Date()), live: true });
const within = (n: unknown, r: { start: number; least: number; most: number }) => Math.min(r.most, Math.max(r.least, Number(n) || r.start));

export const useStore = create<State>()((set, get) => ({
  ready: false,
  project: withSlab(withKitchen(defaultProject())),
  textures: {},
  past: [],
  future: [],
  shared: null,
  mode: prefs.mode && (ALWAYS.includes(prefs.mode) || prefs.mode === 'showroom' || (EDITING && (prefs.mode === 'buy' || prefs.mode === 'build'))) ? prefs.mode : PHONE ? 'rooms' : EDITING ? 'build' : 'showroom',
  view: prefs.view === 'over' ? 'over' : 'walk',
  roomId: prefs.roomId ?? 'living',
  goto: null,
  turn: asTurn(Number(prefs.turn) || 0),
  ...plainView(),
  doors: prefs.doors === true,
  bare: prefs.bare === true,
  lightsOn: false,
  shade: prefs.shade !== false,
  sensitivity: within(prefs.sensitivity, SENSITIVITY),
  eye: within(prefs.eye, EYE),
  field: within(prefs.field, FIELD),
  speed: [0, 1, 2].includes(Number(prefs.speed)) ? Number(prefs.speed) : 1,
  detail: [0.5, 0.75, 1].includes(Number(prefs.detail)) ? Number(prefs.detail) : 1,
  framing: prefs.framing === true,
  original: false,
  favorites: Array.isArray(prefs.favorites) ? prefs.favorites.filter((x) => typeof x === 'string').slice(0, 9) : [],
  off: Array.isArray(prefs.off) ? prefs.off.filter((x) => typeof x === 'string').slice(0, 2000) : [],
  menu: false,
  patterns: null,
  sample: null,
  theme: prefs.theme,
  sel: null,
  also: [],
  tool: null,
  scope: 'room',
  category: null,
  group: null,
  list: false,
  dialogs: [],
  compareIds: [],
  toast: null,

  edit: (recipe, key) => {
    const { project, past, sel } = get();
    const draft = structuredClone(project), next = keepSame(project, recipe(draft) ?? draft);
    if (next === project) return;
    const merge = key !== undefined && key === lastKey && Date.now() - lastAt < 900;
    lastKey = key;
    lastAt = Date.now();
    set({ project: next, past: merge ? past : [...past.slice(-99), project], future: [], sel: stillThere(next, sel), also: alsoThere(next, get().also) });
  },
  undo: () => {
    const { past, project, future, sel } = get();
    if (!past.length) return;
    lastKey = undefined;
    const next = past[past.length - 1];
    set({ project: next, past: past.slice(0, -1), future: [project, ...future], toast: null, sel: stillThere(next, sel), also: alsoThere(next, get().also), tool: null });
  },
  redo: () => {
    const { past, project, future, sel } = get();
    if (!future.length) return;
    lastKey = undefined;
    set({ project: future[0], past: [...past, project], future: future.slice(1), sel: stillThere(future[0], sel), also: alsoThere(future[0], get().also), tool: null });
  },
  replaceAll: (p, t) => {
    const { project, past, textures } = get();
    lastKey = undefined;
    blocked = false;
    set({ project: keepSame(project, p), textures: { ...textures, ...t }, past: [...past, project], future: [], sel: null, also: [], tool: null });
  },
  saveTexture: (id, t) => set((s) => ({ textures: { ...s.textures, [id]: t } })),

  setMode: (mode) => set({ mode: EDITING || ALWAYS.includes(mode) ? mode : 'showroom', sel: null, also: [], tool: null, category: null, group: null, list: false, toast: null }),
  setView: (view) => set({ view }),
  openRoom: (roomId, cut) => set((s) => ({ roomId, goto: { roomId, key: Date.now(), ...(cut ? { cut } : {}) }, mode: s.mode === 'buy' ? 'build' : s.mode, sel: null, also: [], dialogs: [] })),
  setTurn: (turn) => set({ turn }),
  setDoors: (doors) => set({ doors }),
  setShade: (shade) => set({ shade }),
  // There is no sun to see without shading.
  setSun: (sun) => set({ sun, live: false, shade: true }),
  setNow: () => set({ sun: clockAt(new Date()), live: true, shade: true }),
  setSensitivity: (sensitivity) => set({ sensitivity }),
  setEye: (eye) => set({ eye }),
  setField: (field) => set({ field }),
  setSpeed: (speed) => set({ speed: Math.max(0, Math.min(2, speed)) }),
  favor: (id) => set((s) => ({ favorites: s.favorites.includes(id) ? s.favorites.filter((x) => x !== id) : [...s.favorites, id].slice(-9) })),
  switchOff: (ids, off) => set((s) => ({ off: off ? [...new Set([...s.off, ...ids])] : s.off.filter((x) => !ids.includes(x)) })),
  setTheme: (theme) => set({ theme }),
  select: (sel, keep = false) => {
    const s = get(), also = keep && sel?.kind === 'thing' ? s.also.filter((id) => id !== sel.id) : [];
    if (sel) { if (!s.sel) before = { category: s.category, group: s.group }; set({ sel, also, scope: scopes[sel.kind] }); } else set(s.sel ? { sel, also, ...before } : { sel, also });
  },
  pickToo: (id) => {
    const s = get(), sel = s.sel;
    if (!sel || sel.kind !== 'thing') { get().select({ kind: 'thing', id }); return; }
    // Taking out the main one hands it on to the next.
    if (sel.id === id) { const [next, ...rest] = s.also; if (next) set({ sel: { kind: 'thing', id: next }, also: rest }); else get().select(null); return; }
    set({ also: s.also.includes(id) ? s.also.filter((x) => x !== id) : [...s.also, id] });
  },
  hold: (tool) => set(tool ? { tool, sel: null, ...('from' in tool && tool.from ? {} : { also: [] }), ...(get().sel && 'from' in tool && tool.from ? before : {}), ...(tool.kind === 'brush' && get().tool?.kind !== 'brush' ? { scope: scopes[tool.category === 'Floor' || tool.category === 'Ceiling' ? 'floor' : 'wall'] } : {}) } : { tool }),
  setScope: (scope) => {
    const { sel, tool } = get(), floor = tool?.kind === 'brush' && (tool.category === 'Floor' || tool.category === 'Ceiling');
    // Changing the whole house is asked for each time.
    if (scope !== 'house') scopes[sel?.kind ?? (floor ? 'floor' : 'wall')] = scope;
    set({ scope });
  },
  setCategory: (category) => set(category ? { category, group: categoryDef(category).group } : { category }),
  setGroup: (group) => set({ group, category: null }),
  open: (d) => set((s) => ({ dialogs: [...s.dialogs, d] })),
  close: () => set((s) => ({ dialogs: s.dialogs.slice(0, -1) })),
  toggleCompare: (id) => set((s) => ({
    compareIds: s.compareIds.includes(id) ? s.compareIds.filter((x) => x !== id) : [...s.compareIds.slice(-2), id],
  })),
  say: (text, undo) => set({ toast: { text, undo, key: Date.now() } }),
}));

/** Prices, totals and budgets only show in Buy. */
export const useMoney = () => useStore((s) => s.mode === 'buy');

/* ---------- Saving on this device ---------- */

/** Set when the saved copy couldn't be read, so it's never written over by accident. */
let blocked = false;

const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('window-dresser');

/** The house started out as it is from these measurements on. Anything saved before then goes back to that once. */
const AS_IT_IS = 5;

async function readSaved() {
  const [p, t] = await Promise.all([idbGet('project'), idbGet('textures')]);
  // Keep the last project from the flat version as it was.
  if (p && isOld(p)) await idbSet('project-v1', p);
  if (p && isRough(p)) await idbSet(`project-plan-${planOf((p as { plan?: unknown }).plan)}`, p);
  return { free: !!p && hasFree(p), project: p ? parseProject(p) : null, textures: t ? parseTextures(t) : {}, stale: !!p && (isOld(p) || planOf((p as { plan?: unknown }).plan) < AS_IT_IS) };
}

export async function startStorage() {
  useStore.subscribe((s, prev) => {
    if (s.doors !== prev.doors || s.bare !== prev.bare || s.shade !== prev.shade || s.sensitivity !== prev.sensitivity || s.eye !== prev.eye || s.field !== prev.field || s.speed !== prev.speed || s.detail !== prev.detail || s.favorites !== prev.favorites || s.off !== prev.off || s.mode !== prev.mode || s.view !== prev.view || s.roomId !== prev.roomId || s.theme !== prev.theme || s.turn !== prev.turn || s.framing !== prev.framing) savePrefs();
  });
  // Samples and what you try on are kept even while the rest of the house can't be changed.
  try {
    const { project, textures: all, stale, free } = await readSaved();
    // Photos replaced or removed in earlier visits are only kept for undo, so drop them now.
    const used = new Set(project?.catalog.flatMap((o) => [o.textureId, isFile(o.look?.model) ? o.look.model.slice(FILE.length) : undefined]));
    const textures = Object.fromEntries(Object.entries(all).filter(([id]) => used.has(id)));
    useStore.setState({ ready: true, textures, ...(project ? { project } : {}) });
    if (project && free) { await idbSet('project', project); useStore.getState().say('The free textures and models are gone. Your own products are still here.'); }
    const back = project && stale && asItIs(project);
    if (back) {
      useStore.getState().replaceAll(back, {});
      useStore.setState({ ...plainView(), ...(same(project.things, back.things) && same(project.rooms, back.rooms) && same(project.walls, back.walls) && same(project.openings, back.openings) ? { past: [] } : {}) });
      await idbSet('project', useStore.getState().project);
      if (useStore.getState().past.length) useStore.getState().say('The house is back to how it is now.', true);
    }
    // A project saved before the new kitchen gets it now, and one saved before the sealed floors gets those, once. Saved looks were let go, once.
    const now = useStore.getState().project, slab = !!back || !(await idbGet('slab-floors')), kitchen = slab ? withSlab(withKitchen(now)) : withKitchen(now), looks = now.combos.length > 0 && !(await idbGet('looks-gone'));
    if (project && (kitchen !== now || looks)) {
      useStore.getState().replaceAll(looks ? { ...kitchen, combos: [] } : kitchen, {});
      await idbSet('project', useStore.getState().project);
      if (!now.things.some((t) => t.id === 'kitchen-hood')) useStore.getState().say('The kitchen has its new shelves, taller cabinets and steel appliances. The entry cabinet is kept with your products.', true);
      else if (oldKitchen(now)) useStore.getState().say('The kitchen has its latest plan: every cabinet is now a stock size with fillers where needed, the wall cabinets are 12 in. deep, the one over the range is 18 in. tall with the hood in its bottom, and wall cabinets take the place of the middle shelf. The tile panels from your photos are with your products.', true);
      else if (withSlab(now) !== now && slab) useStore.getState().say('Every floor in the remodel is sealed concrete now.', true);
    }
    await idbSet('looks-gone', true);
    await idbSet('slab-floors', true);
  } catch (e) {
    console.error(e);
    blocked = true;
    useStore.setState({ ready: true, saveError: "Your saved project couldn't be read, so changes won't be saved over it. Restore a backup from Settings to continue." });
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  let dirty = false;
  let fromOtherTab = false;
  const flush = async () => {
    clearTimeout(timer);
    if (!dirty || blocked) return;
    dirty = false;
    const { project, textures } = useStore.getState();
    try {
      await Promise.all([idbSet('project', project), idbSet('textures', textures)]);
      channel?.postMessage('saved');
      if (useStore.getState().saveError) useStore.setState({ saveError: undefined });
    } catch (e) {
      console.error(e);
      dirty = true;
      useStore.setState({ saveError: 'This device is out of space or blocking storage, so recent changes are not saved. Download a backup from Settings.' });
    }
  };

  useStore.subscribe((s, prev) => {
    if ((s.project === prev.project && s.textures === prev.textures) || fromOtherTab) return;
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(flush, 350);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) void flush(); });
  window.addEventListener('pagehide', () => void flush());

  // Another tab saved: pick up its version so the two never overwrite each other.
  channel?.addEventListener('message', async () => {
    try {
      const { project, textures } = await readSaved();
      if (!project) return;
      fromOtherTab = true;
      useStore.setState({ project: keepSame(useStore.getState().project, project), textures, past: [], future: [], tool: null });
    } finally { fromOtherTab = false; }
  });

  void navigator.storage?.persist?.();
}
