import { get as idbGet, set as idbSet } from 'idb-keyval';
import { create } from 'zustand';
import { defaultProject } from './data/defaultProject';
import { parseProject, parseTextures } from './io/schema';
import { accepts } from './model/categories';
import type { Option, Project, Room, Side, Slot, StoredTexture, Textures } from './model/types';
import { asTurn, type Turn } from './render/turn';

export type Mode = 'buy' | 'build' | 'showroom';
export type View = 'plan' | Side;
export type Theme = 'light' | 'dark';
export type DialogState =
  | { kind: 'edit'; id: string | null; category?: string }
  | { kind: 'texture'; id: string }
  | { kind: 'apply'; id: string }
  | { kind: 'import' }
  | { kind: 'compareProducts' }
  | { kind: 'newRoom' }
  | { kind: 'addSlot'; roomId: string }
  | { kind: 'combos'; roomId: string }
  | { kind: 'budget' }
  | { kind: 'settings' }
  | { kind: 'slot' }
  | { kind: 'rooms' }
  | { kind: 'share'; roomId: string };

interface State {
  ready: boolean;
  project: Project;
  textures: Textures;
  past: Project[];
  future: Project[];
  saveError?: string;

  mode: Mode;
  roomId: string;
  view: View;
  /** The wall you last looked at, to go back to from the plan. */
  wall: Side;
  /** How the top-down views are turned on the page. */
  turn: Turn;
  /** Unset follows the device. */
  theme?: Theme;
  /** Looking at the whole house instead of one room. */
  house: boolean;
  /** Moving rooms and walls on the house plan. */
  planEdit: boolean;
  /** Moving a wall moves the rooms on both sides of it. */
  wallsTogether: boolean;
  slotId: string | null;
  dialogs: DialogState[];
  compareIds: string[];
  toast: { text: string; undo?: boolean; key: number } | null;

  /** Change the project. Edits that share a key and come close together undo as one step. */
  edit: (recipe: (p: Project) => void, key?: string) => void;
  undo: () => void;
  redo: () => void;
  replaceAll: (p: Project, t: Textures) => void;
  saveTexture: (id: string, t: StoredTexture) => void;

  setMode: (m: Mode) => void;
  openRoom: (id: string) => void;
  setView: (v: View) => void;
  setHouse: (on: boolean) => void;
  /** Start or stop editing the house plan, on a particular room if there is one. */
  setPlanEdit: (on: boolean, roomId?: string) => void;
  setWallsTogether: (on: boolean) => void;
  /** Make a room the current one without leaving the house. */
  pickRoom: (id: string) => void;
  setTurn: (t: Turn) => void;
  setTheme: (t: Theme) => void;
  selectSlot: (id: string | null) => void;
  open: (d: DialogState) => void;
  close: () => void;
  toggleCompare: (id: string) => void;
  say: (text: string, undo?: boolean) => void;
}

let lastKey: string | undefined;
let lastAt = 0;

const PREFS = 'window-dresser:view';
const prefs = (() => {
  try { return JSON.parse(localStorage.getItem(PREFS) ?? '{}') as { mode?: Mode; roomId?: string; house?: boolean; theme?: Theme; turn?: number }; } catch { return {}; }
})();

export const useStore = create<State>()((set, get) => ({
  ready: false,
  project: defaultProject(),
  textures: {},
  past: [],
  future: [],
  mode: prefs.mode === 'buy' || prefs.mode === 'showroom' ? prefs.mode : 'build',
  roomId: prefs.roomId ?? 'primary-bath',
  view: 'N',
  wall: 'N',
  turn: asTurn(Number(prefs.turn) || 0),
  theme: prefs.theme,
  house: !!prefs.house,
  planEdit: false,
  wallsTogether: true,
  slotId: null,
  dialogs: [],
  compareIds: [],
  toast: null,

  edit: (recipe, key) => {
    const { project, past } = get();
    const next = structuredClone(project);
    recipe(next);
    const merge = key !== undefined && key === lastKey && Date.now() - lastAt < 900;
    lastKey = key;
    lastAt = Date.now();
    set({ project: next, past: merge ? past : [...past.slice(-99), project], future: [] });
  },
  undo: () => {
    const { past, project, future } = get();
    if (!past.length) return;
    lastKey = undefined;
    set({ project: past[past.length - 1], past: past.slice(0, -1), future: [project, ...future], toast: null });
  },
  redo: () => {
    const { past, project, future } = get();
    if (!future.length) return;
    lastKey = undefined;
    set({ project: future[0], past: [...past, project], future: future.slice(1) });
  },
  replaceAll: (p, t) => {
    const { project, past, textures } = get();
    lastKey = undefined;
    blocked = false;
    set({ project: p, textures: { ...textures, ...t }, past: [...past, project], future: [], slotId: null });
  },
  saveTexture: (id, t) => set((s) => ({ textures: { ...s.textures, [id]: t } })),

  setMode: (mode) => set({ mode }),
  openRoom: (roomId) => set((s) => {
    const room = s.project.rooms.find((r) => r.id === roomId);
    return { roomId, house: false, planEdit: false, mode: 'build', slotId: null, dialogs: [], view: room?.type === 'bath' && !s.house ? 'N' : 'plan' };
  }),
  setView: (view) => set(view === 'plan' ? { view } : { view, wall: view }),
  setHouse: (house) => set({ house, planEdit: false, mode: 'build', slotId: null }),
  setPlanEdit: (planEdit, roomId) => set((s) => ({ planEdit, house: true, mode: 'build', slotId: null, dialogs: [], roomId: roomId ?? s.roomId })),
  setWallsTogether: (wallsTogether) => set({ wallsTogether }),
  pickRoom: (roomId) => set({ roomId }),
  setTurn: (turn) => set({ turn }),
  setTheme: (theme) => set({ theme }),
  selectSlot: (slotId) => set({ slotId }),
  open: (d) => set((s) => ({ dialogs: [...s.dialogs, d] })),
  close: () => set((s) => ({ dialogs: s.dialogs.slice(0, -1) })),
  toggleCompare: (id) => set((s) => ({
    compareIds: s.compareIds.includes(id) ? s.compareIds.filter((x) => x !== id) : [...s.compareIds.slice(-2), id],
  })),
  say: (text, undo) => set({ toast: { text, undo, key: Date.now() } }),
}));

/** Prices, totals and budgets only show in Buy. */
export const useMoney = () => useStore((s) => s.mode === 'buy');

export const useRoom = (): Room => useStore((s) => s.project.rooms.find((r) => r.id === s.roomId) ?? s.project.rooms[0]);

/* ---------- Choosing products ---------- */

export function setChoice(slot: Slot, optionId: string | null, resolution?: Slot['resolution']) {
  slot.optionId = optionId;
  if (resolution) slot.resolution = resolution;
  else delete slot.resolution;
  if (slot.kind === 'surface') delete slot.altOptionId;
}

export function chooseFor(roomId: string, slotIds: string[], option: Option) {
  const s = useStore.getState();
  const room = s.project.rooms.find((r) => r.id === roomId);
  if (!room) return;
  s.edit((p) => {
    for (const slot of p.rooms.find((r) => r.id === roomId)!.slots) {
      if (slotIds.includes(slot.id) && accepts(slot, option.category)) setChoice(slot, option.id);
    }
  });
}

/** The slots in a room a product would go to when you don't name one. */
export function naturalSlots(room: Room, category: string): Slot[] {
  const exact = room.slots.filter((s) => s.category === category);
  if (exact.length) return exact;
  return room.slots.filter((s) => s.kind === 'surface' && s.surface !== 'ceiling' && accepts(s, category));
}

/* ---------- Saving on this device ---------- */

/** Set when the saved copy couldn't be read, so it's never written over by accident. */
let blocked = false;

const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('window-dresser');

async function readSaved() {
  const [p, t] = await Promise.all([idbGet('project'), idbGet('textures')]);
  return { project: p ? parseProject(p) : null, textures: t ? parseTextures(t) : {} };
}

export async function startStorage() {
  try {
    const { project, textures: all } = await readSaved();
    // Photos replaced or removed in earlier visits are only kept for undo, so drop them now.
    const used = new Set(project?.catalog.map((o) => o.textureId));
    const textures = Object.fromEntries(Object.entries(all).filter(([id]) => used.has(id)));
    useStore.setState({ ready: true, textures, ...(project ? { project } : {}) });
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
    if (s.mode !== prev.mode || s.roomId !== prev.roomId || s.house !== prev.house || s.theme !== prev.theme || s.turn !== prev.turn) {
      try { localStorage.setItem(PREFS, JSON.stringify({ mode: s.mode, roomId: s.roomId, house: s.house, theme: s.theme, turn: s.turn })); } catch { /* private mode */ }
    }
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
      useStore.setState({ project, textures, past: [], future: [] });
    } finally { fromOtherTab = false; }
  });

  void navigator.storage?.persist?.();
}
