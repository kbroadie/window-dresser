import { solve, trace, type Block, type Grid, type Lit, type Portal, type Scene, type Traced } from '../model/bake';
import { grow, type Tree } from '../model/rays';

/** Works out the light in every room off to the side, so you can keep walking around while it does. The room you are in comes first. */

/** What all the rooms share: every triangle in the house, and which room each spot of the plan is in. */
export type Shared = Omit<Scene, 'blocks' | 'portals' | 'room'>;
/** A room, or a few with no walls between them. */
export interface Zone { zone: number; blocks: Block[]; portals: Portal[]; /** Inches across a box of air. */ cell: number }
export interface Ask {
  shared?: Shared;
  /** Rooms to follow the light through again, because something in or near them changed. */
  zones?: Zone[];
  /** Every room there is now, nearest first. */
  order: number[];
  /** Only when it changed. */
  lit?: Lit;
}
export interface Answer { zone: number; grids: Grid[]; light: Float32Array }

const here = self as unknown as { onmessage: (e: { data: Ask }) => void; postMessage: (a: Answer, move: ArrayBuffer[]) => void };
let shared: Shared | undefined, tree: Tree | undefined, lit: Lit | undefined, order: number[] = [], turn = 0;
const zones = new Map<number, Zone>(), traced = new Map<number, Traced>();
/** Rooms whose light was worked out with the light as it is now. */
const fresh = new Set<number>();

const pause = () => new Promise((ok) => setTimeout(ok));

async function work() {
  const mine = ++turn;
  let last = performance.now();
  /** Let anything newer in. False if it changed what to do. */
  const room = async () => { if (performance.now() - last < 50) return true; await pause(); last = performance.now(); return mine === turn; };
  for (const id of order) {
    const z = zones.get(id);
    if (!z || !shared || !lit || !z.blocks.length) continue;
    let t = traced.get(id);
    if (!t) {
      tree ??= grow(shared.tris);
      const g = trace({ ...shared, ...z, room: id }, tree);
      for (;;) { const r = g.next(); if (r.done) { t = r.value; break; } if (!(await room())) return; }
      traced.set(id, t);
    }
    if (fresh.has(id)) continue;
    const light = solve(t, lit);
    fresh.add(id);
    here.postMessage({ zone: id, grids: t.grids, light }, [light.buffer as ArrayBuffer]);
    if (!(await room())) return;
  }
}

here.onmessage = ({ data }) => {
  order = data.order;
  if (data.lit) { lit = data.lit; fresh.clear(); }
  if (data.shared) { shared = data.shared; tree = undefined; }
  for (const z of data.zones ?? []) { zones.set(z.zone, z); traced.delete(z.zone); fresh.delete(z.zone); }
  for (const id of [...zones.keys()]) if (!order.includes(id)) { zones.delete(id); traced.delete(id); }
  void work();
};
