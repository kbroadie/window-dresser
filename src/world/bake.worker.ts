import { pack, solve, trace, type Grid, type Lit, type Scene, type Traced } from '../model/bake';

/** Works out the light in a room off to the side, so you can keep walking around while it does. */

export interface Ask { scene?: Scene; lit: Lit }
export interface Answer { grids: Grid[]; w: number; h: number; d: number; data: Uint16Array }

const here = self as unknown as { onmessage: (e: { data: Ask }) => void; postMessage: (a: Answer, move: ArrayBuffer[]) => void };
let scene: Scene | undefined, traced: Traced | undefined, lit: Lit | undefined, turn = 0;

const pause = () => new Promise((ok) => setTimeout(ok));

async function work() {
  const mine = ++turn;
  if (!traced && scene) {
    const g = trace(scene);
    for (let last = performance.now(); ;) {
      const r = g.next();
      if (r.done) { traced = r.value; break; }
      // Let anything newer in, and start over if it changed the room.
      if (performance.now() - last > 60) { await pause(); last = performance.now(); if (mine !== turn) return; }
    }
  }
  if (!traced || !lit) return;
  const p = pack(traced.grids, solve(traced, lit));
  here.postMessage({ grids: traced.grids, ...p }, [p.data.buffer as ArrayBuffer]);
}

here.onmessage = ({ data }) => {
  lit = data.lit;
  if (data.scene) { scene = data.scene; traced = undefined; }
  void work();
};
