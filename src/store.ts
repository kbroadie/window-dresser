import { categoryDef, type CategoryGroup } from './model/categories';
import { LAMPS, shapeOf } from './model/things';
import { get as idbGet, getMany, setMany } from 'idb-keyval';
import { create } from 'zustand';
import { defaultProject, startOver } from './data/defaultProject';
import type { Shared } from './io/share';
import type { Part } from './modes/build/hands';
import { FILE, isFile } from './io/address';
import { parseProject, parseTextures } from './io/schema';
import { oneFloor, type Scope } from './model/apply';
import { EYE, FIELD, FLY } from './model/legs';
import type { View } from './world/World';
import { clockAt, moment, sunAt } from './model/sun';
import type { HouseKind, Opening, Project, StoredTexture, Target, Textures, Thing, Wall } from './model/types';
import { asTurn, type Turn } from './render/turn';

/** Looking around the house, changing it, or on the printable drawings. */
export type Mode = 'view' | 'edit' | 'docs';

/** On your feet, or looking down with the roof off. */
export type { View } from './world/World';
export type Theme = 'light' | 'dark';
/** Options itself, and the pages that open from it. */
export type OptionsPage = 'main' | 'settings' | 'keys' | 'files';
export type DialogState =
  | { kind: 'edit'; id: string | null; category?: string }
  | { kind: 'texture'; id: string }
  | { kind: 'room'; roomId: string }
  | { kind: 'rooms' }
  | { kind: 'share' }
  /** The menu Esc brings up, as a game pauses. */
  | { kind: 'options'; page?: OptionsPage }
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
export interface Pose { x: number; y: number; yaw: number; pitch: number; /** How high you are, in inches, when you aren't on foot. */ z?: number }

/** One house with everything done to it, so each has its own undo. */
export interface Kept { project: Project; past: Project[]; future: Project[] }

interface State {
  ready: boolean;
  /** Which house is showing: stripped to the slab and walls, or as it is now. */
  house: HouseKind;
  project: Project;
  /** The house that isn't showing. */
  other: Kept;
  textures: Textures;
  past: Project[];
  future: Project[];
  saveError?: string;
  /** Someone else's design, being looked at. */
  shared: Shared | null;

  mode: Mode;
  view: View;
  roomId: string;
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
  /** How high your eyes are, in inches. */
  eye: number;
  /** How much you see across the longer side of the screen, in degrees. */
  field: number;
  /** How fast the camera flies, in meters a second. */
  flySpeed: number;
  /** How many pixels the house is drawn with, from a half to all. */
  detail: number;
  /** The finishes taken off, to see the studs, plates, headers, beams and roof joists. */
  framing: boolean;
  /** Products picked for the number keys, in order. */
  favorites: string[];
  /** The edit menu along the bottom is showing. */
  menu: boolean;
  /** Patterns for a backsplash, open where it was right-clicked. */
  patterns: { target: Target; part: Part; x: number; y: number } | null;
  /** Unset follows the device. */
  theme?: Theme;
  sel: Target | null;
  /** More things picked with Ctrl along with `sel`, which they move with. */
  also: string[];
  tool: Tool | null;
  scope: Scope;
  /** The product category open along the bottom while editing. */
  category: string | null;
  group: CategoryGroup | null;
  /** The list of what's in the room. */
  list: boolean;
  dialogs: DialogState[];
  toast: { text: string; undo?: boolean; key: number } | null;

  /** Change the project. Edits that share a key and come close together undo as one step. */
  edit: (recipe: (p: Project) => Project | void, key?: string) => void;
  undo: () => void;
  redo: () => void;
  /** Put another project in place of the house showing, or of both. */
  replaceAll: (p: Project, t: Textures, other?: Project) => void;
  /** Show the other house. Products, photos, measures and notes are the same in both. */
  setHouse: (kind: HouseKind) => void;
  saveTexture: (id: string, t: StoredTexture) => void;

  setMode: (m: Mode) => void;
  setView: (v: View) => void;
  openRoom: (id: string) => void;
  setTurn: (t: Turn) => void;
  setDoors: (open: boolean) => void;
  setShade: (on: boolean) => void;
  setSun: (at: string) => void;
  /** Follow the clock again. */
  setNow: () => void;
  setEye: (inches: number) => void;
  setField: (degrees: number) => void;
  setFlySpeed: (metersPerSecond: number) => void;
  /** Add a product to the number keys, or take it off. */
  favor: (id: string) => void;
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
  say: (text: string, undo?: boolean) => void;
}

let lastKey: string | undefined;
let lastAt = 0;

const PREFS = 'window-dresser:view';
/** Goes up when doors or eyes start out differently. What was saved before that only held the old start. */
const PREFS_VERSION = 3;
const prefs = (() => {
  try { return JSON.parse(localStorage.getItem(PREFS) ?? '{}') as { view?: View; roomId?: string; theme?: Theme; turn?: number; doors?: boolean; bare?: boolean; shade?: boolean; eye?: number; field?: number; flySpeed?: number; detail?: number; framing?: boolean; favorites?: string[]; pose?: Pose; backup?: string; v?: number }; } catch { return {}; }
})();
if (prefs.v !== PREFS_VERSION) { delete prefs.doors; delete prefs.eye; }
let pose = prefs.pose;
export const lastPose = () => pose;
let backup = prefs.backup;
export const lastBackup = () => backup;
const savePrefs = () => {
  const s = useStore.getState();
  try { localStorage.setItem(PREFS, JSON.stringify({ view: s.view, roomId: s.roomId, theme: s.theme, turn: s.turn, doors: s.doors, bare: s.bare, shade: s.shade, eye: s.eye, field: s.field, flySpeed: s.flySpeed, detail: s.detail, framing: s.framing, favorites: s.favorites, pose, backup, v: PREFS_VERSION })); } catch { /* private mode */ }
};
/** What was open along the bar before something was picked, to go back to after. */
let before: { category: string | null; group: CategoryGroup | null } = { category: null, group: null };
/** How much a change takes in, remembered for each kind of thing. */
const scopes: Record<Target['kind'], Scope> = { thing: 'one', top: 'one', opening: 'one', wall: 'room', floor: 'one', ceiling: 'one' };
export const savePose = (p: Pose) => { pose = p; savePrefs(); };
export const saveBackup = (at: string) => { backup = at; savePrefs(); };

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
  sel && (sel.kind === 'thing' || sel.kind === 'top' ? p.things.some((t) => t.id === sel.id) : sel.kind === 'opening' ? p.openings.some((o) => o.id === sel.id) : p.rooms.some((r) => r.id === sel.room)) ? sel : null;

export const otherKind = (k: HouseKind): HouseKind => (k === 'stripped' ? 'now' : 'stripped');
/** A house with the products, measures and room notes of the other one. */
export function withShared(h: Project, from: Project): Project {
  if (h === from) return h;
  const notes = new Map(from.rooms.map((r) => [r.id, r.notes]));
  return {
    ...h, catalog: from.catalog, measured: from.measured,
    rooms: h.rooms.map((r) => { const n = notes.has(r.id) ? notes.get(r.id) : r.notes; if (n === r.notes) return r; const { notes: _, ...bare } = r; return n ? { ...bare, notes: n } : bare; }),
  };
}

/** Doors open, with the sun where it is now. */
export const plainView = () => ({ doors: true, shade: true, sun: clockAt(new Date()), live: true });
/** With no lamps there is nothing to see by at night, so a house without any shows at noon. */
const lit = (p: Project, s: Pick<State, 'sun' | 'live'>) => (s.live && sunAt(moment(s.sun)).altitude < 0 && !p.things.some((t) => LAMPS.has(shapeOf(t))) ? { sun: `${s.sun.slice(0, 10)}T12:00`, live: false } : {});
const within = (n: unknown, r: { start: number; least: number; most: number }) => Math.min(r.most, Math.max(r.least, Number(n) || r.start));

export const useStore = create<State>()((set, get) => ({
  ready: false,
  house: 'stripped',
  project: defaultProject(),
  other: { project: defaultProject('now'), past: [], future: [] },
  textures: {},
  past: [],
  future: [],
  shared: null,
  mode: 'view',
  view: prefs.view === 'over' || prefs.view === 'orbit' ? prefs.view : 'walk',
  roomId: prefs.roomId ?? 'living',
  goto: null,
  turn: asTurn(Number(prefs.turn) || 0),
  ...plainView(),
  doors: prefs.doors === true,
  bare: prefs.bare === true,
  lightsOn: false,
  shade: prefs.shade !== false,
  eye: within(prefs.eye, EYE),
  field: within(prefs.field, FIELD),
  flySpeed: within(prefs.flySpeed, FLY),
  detail: [0.5, 0.75, 1].includes(Number(prefs.detail)) ? Number(prefs.detail) : 1,
  framing: prefs.framing === true,
  favorites: Array.isArray(prefs.favorites) ? prefs.favorites.filter((x) => typeof x === 'string').slice(0, 9) : [],
  menu: false,
  patterns: null,
  theme: prefs.theme,
  sel: null,
  also: [],
  tool: null,
  scope: 'room',
  category: null,
  group: null,
  list: false,
  dialogs: [],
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
  replaceAll: (p, t, kept) => {
    const { project, past, textures, other } = get();
    lastKey = undefined;
    blocked = false;
    set({
      project: keepSame(project, oneFloor(p)), textures: { ...textures, ...t }, past: [...past, project], future: [], sel: null, also: [], tool: null,
      ...(kept ? { other: { project: oneFloor(kept), past: [...other.past, other.project], future: [] } } : {}),
    });
  },
  setHouse: (house) => {
    const { house: was, project, past, future, other } = get();
    if (house === was) return;
    lastKey = undefined;
    const mine = (p: Project) => withShared(p, project);
    set({ house, ...lit(other.project, get()), project: keepSame(project, mine(other.project)), past: other.past.map(mine), future: other.future.map(mine), other: { project, past, future }, sel: null, also: [], tool: null, patterns: null, toast: null });
  },
  saveTexture: (id, t) => set((s) => ({ textures: { ...s.textures, [id]: t } })),

  // Turning editing on brings up what there is to put in.
  setMode: (mode) => set({ mode, menu: mode === 'edit', sel: null, also: [], tool: null, category: null, group: null, list: false, toast: null }),
  setView: (view) => set({ view }),
  // Looking around cuts straight to the room.
  openRoom: (roomId) => set((s) => ({ roomId, goto: { roomId, key: Date.now(), ...(s.mode === 'view' ? { cut: true } : {}) }, sel: null, also: [], dialogs: [] })),
  setTurn: (turn) => set({ turn }),
  setDoors: (doors) => set({ doors }),
  setShade: (shade) => set({ shade }),
  // There is no sun to see without shading.
  setSun: (sun) => set({ sun, live: false, shade: true }),
  setNow: () => set({ sun: clockAt(new Date()), live: true, shade: true }),
  setEye: (eye) => set({ eye }),
  setField: (field) => set({ field }),
  setFlySpeed: (flySpeed) => set({ flySpeed }),
  favor: (id) => set((s) => ({ favorites: s.favorites.includes(id) ? s.favorites.filter((x) => x !== id) : [...s.favorites, id].slice(-9) })),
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
  say: (text, undo) => set({ toast: { text, undo, key: Date.now() } }),
}));

/* ---------- Saving on this device ---------- */

/** Set when the saved copy couldn't be read, so it's never written over by accident. */
let blocked = false;

const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('window-dresser');

/** Both houses, which one shows, and the photos. A design from before there were two is left where it was, under `project`. */
const KEYS = ['house', 'project-stripped', 'project-now', 'textures'];
async function readSaved() {
  const [house, stripped, now, t] = await getMany(KEYS), textures = t ? parseTextures(t) : {};
  if (stripped && now) return { house: (house === 'now' ? 'now' : 'stripped') as HouseKind, stripped: oneFloor(parseProject(stripped)), now: oneFloor(parseProject(now)), textures };
  const old = await idbGet('project');
  return { old: old ? oneFloor(parseProject(old)) : undefined, textures };
}

export async function startStorage() {
  useStore.subscribe((s, prev) => {
    if (s.doors !== prev.doors || s.bare !== prev.bare || s.shade !== prev.shade || s.eye !== prev.eye || s.field !== prev.field || s.flySpeed !== prev.flySpeed || s.detail !== prev.detail || s.favorites !== prev.favorites || s.view !== prev.view || s.roomId !== prev.roomId || s.theme !== prev.theme || s.turn !== prev.turn || s.framing !== prev.framing) savePrefs();
  });
  try {
    const saved = await readSaved(), catalog = (saved.old ?? saved.stripped)?.catalog ?? [];
    // Photos replaced or removed in earlier visits are only kept for undo, so drop them now.
    const used = new Set(catalog.flatMap((o) => [o.textureId, isFile(o.look?.model) ? o.look.model.slice(FILE.length) : undefined]));
    const textures = Object.fromEntries(Object.entries(saved.textures).filter(([id]) => used.has(id)));
    if (saved.house) {
      const at = saved.house;
      useStore.setState({ ready: true, textures, house: at, project: saved[at], ...lit(saved[at], useStore.getState()), other: { project: saved[otherKind(at)], past: [], future: [] } });
    } else if (saved.old) {
      // The design from before there were two houses: its products, measures and notes go on, and Undo brings the rest back.
      const old = saved.old;
      const bare = startOver(old, 'stripped');
      useStore.setState({ ready: true, textures, project: bare, ...lit(bare, useStore.getState()), past: [old], other: { project: startOver(old, 'now'), past: [], future: [] } });
      useStore.getState().say('The house is stripped down to the slab and walls. Options has it as it is now, too.', true);
    } else useStore.setState({ ready: true, textures, ...lit(useStore.getState().project, useStore.getState()) });
  } catch (e) {
    console.error(e);
    blocked = true;
    useStore.setState({ ready: true, saveError: "Your saved project couldn't be read, so changes won't be saved over it. Restore a backup from Options to continue." });
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  let dirty = false;
  let fromOtherTab = false;
  const flush = async () => {
    clearTimeout(timer);
    if (!dirty || blocked) return;
    dirty = false;
    const { house, project, other, textures } = useStore.getState(), rest = withShared(other.project, project);
    try {
      await setMany([['house', house], [`project-${house}`, project], [`project-${otherKind(house)}`, rest], ['textures', textures]]);
      channel?.postMessage('saved');
      if (useStore.getState().saveError) useStore.setState({ saveError: undefined });
    } catch (e) {
      console.error(e);
      dirty = true;
      useStore.setState({ saveError: 'This device is out of space or blocking storage, so recent changes are not saved. Download a backup from Options.' });
    }
  };

  useStore.subscribe((s, prev) => {
    if ((s.project === prev.project && s.other === prev.other && s.textures === prev.textures) || fromOtherTab) return;
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(flush, 350);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) void flush(); });
  window.addEventListener('pagehide', () => void flush());

  // Another tab saved: pick up its version so the two never overwrite each other. Each tab goes on showing its own house.
  channel?.addEventListener('message', async () => {
    try {
      const saved = await readSaved();
      if (!saved.house) return;
      const { house, project } = useStore.getState();
      fromOtherTab = true;
      useStore.setState({ project: keepSame(project, saved[house]), other: { project: saved[otherKind(house)], past: [], future: [] }, textures: saved.textures, past: [], future: [], tool: null });
    } finally { fromOtherTab = false; }
  });

  void navigator.storage?.persist?.();
}
