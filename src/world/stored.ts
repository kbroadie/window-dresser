import * as THREE from 'three';
import type { Block, Lit, Portal, RoomMap, Scene } from '../model/bake';
import { wayIn, type Plan } from '../model/bounce';
import { inShape, isFlat, openingTop, ceilingAt, roomAt, shapeBox, wallBox, wallLine } from '../model/structure';
import type { House } from '../model/types';
import type { Answer, Ask } from './bake.worker';
import { STORED, room } from './shade';

/** Light that was worked out in 3D for a room, with its colors, and kept to draw with. For now this is only done for one room. */
export const ROOM = 'primary-bedroom';

/** Which room every two inches of the plan are in. */
export function mapOf(h: House): RoomMap {
  const all = shapeBox(h.rooms.flatMap((r) => (r.sky ? [] : r.shape))), size = 2, x0 = all.x0 - 6, z0 = all.y0 - 6, nx = Math.ceil((all.x1 + 6 - x0) / size), nz = Math.ceil((all.y1 + 6 - z0) / size), room = new Int16Array(nx * nz).fill(-1);
  h.rooms.forEach((r, id) => {
    if (r.sky || !r.shape.length) return;
    const b = shapeBox(r.shape), from = (v: number, at: number) => Math.max(0, Math.floor((v - at) / size));
    for (let j = from(b.y0, z0); j <= Math.min(nz - 1, (b.y1 - z0) / size); j++) for (let i = from(b.x0, x0); i <= Math.min(nx - 1, (b.x1 - x0) / size); i++) if (inShape(r.shape, x0 + (i + 0.5) * size, z0 + (j + 0.5) * size)) room[j * nx + i] = id;
  });
  return { x0, z0, size, nx, nz, room };
}

/** The parts of a room with walls between them, such as its closet. */
export function blocksOf(h: House, id: number, m: RoomMap): Block[] {
  const walls = h.walls.filter((w) => !w.h || w.h > 60).map((w) => wallBox(w, h.walls)), seen = new Uint8Array(m.nx * m.nz), out: Block[] = [];
  const free = (c: number) => { const x = m.x0 + ((c % m.nx) + 0.5) * m.size, y = m.z0 + (Math.floor(c / m.nx) + 0.5) * m.size; return m.room[c] === id && !walls.some((b) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1); };
  /** Exactly where the wall is. */
  const snap = (v: number, edges: number[]) => edges.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), Infinity), fit = (v: number, edges: number[]) => { const s = snap(v, edges); return Math.abs(s - v) < m.size ? s : v; };
  for (let c = 0; c < seen.length; c++) {
    if (seen[c] || !free(c)) continue;
    const todo = [c], b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, top: 0 };
    let n = 0;
    seen[c] = 1;
    while (todo.length) {
      const q = todo.pop()!, i = q % m.nx, j = Math.floor(q / m.nx), x = m.x0 + i * m.size, z = m.z0 + j * m.size;
      n++;
      b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x + m.size); b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z + m.size); b.top = Math.max(b.top, ceilingAt(h, x + 1, z + 1) ?? 0);
      for (const d of [q - 1, q + 1, q - m.nx, q + m.nx]) if (d >= 0 && d < seen.length && !seen[d] && free(d)) { seen[d] = 1; todo.push(d); }
    }
    if (n * m.size * m.size < 400) continue;
    const xs = walls.flatMap((w) => [w.x0, w.x1]), ys = walls.flatMap((w) => [w.y0, w.y1]);
    out.push({ x0: fit(b.x0, xs), x1: fit(b.x1, xs), z0: fit(b.z0, ys), z1: fit(b.z1, ys), top: b.top });
  }
  return out;
}

/** Every window and open door between a room and what is around it. */
export function portalsOf(h: House, id: string, open: (id: string) => number): Portal[] {
  return h.openings.flatMap((o): Portal[] => {
    const w = h.walls.find((q) => q.id === o.wall);
    if (!w) return [];
    const flat = isFlat(w), c = o.at + o.w / 2, line = wallLine(w), at = (n: number) => (flat ? roomAt(h.rooms, c, line + n) : roomAt(h.rooms, line + n, c))?.id, low = at(-w.t / 2 - 3), high = at(w.t / 2 + 3), glass = o.kind === 'door' ? 1 : wayIn(o, open(o.id)) * (o.kind === 'cased' ? 1 : 0.9);
    if (low === high || (low !== id && high !== id) || (o.kind === 'door' && open(o.id) < 0.05)) return [];
    // On the far face of the wall, so a frame or a door counts as part of the room.
    const n = line + (low === id ? 1 : -1) * (w.t / 2 + 0.2), tall = Math.max(openingTop(o, w, h.roof, o.at), openingTop(o, w, h.roof, o.at + o.w)) - o.sill;
    return [{ at: flat ? [o.at, o.sill, n] : [n, o.sill, o.at], u: flat ? [o.w, 0, 0] : [0, 0, o.w], v: [0, tall, 0], glass, milky: !!o.frosted }];
  });
}

export class Stored {
  private worker?: Worker;
  private busy = false;
  private next?: Ask;
  private was?: Pick<Scene, 'tris' | 'paint'>;
  private map?: THREE.Data3DTexture;
  /** Every color something in the room has been, so each keeps its number. */
  readonly inks = new Map<string, number>();
  private zone = 0;

  constructor(private quick: boolean, private ready: () => void) {}

  ink(color: string) { let i = this.inks.get(color); if (i === undefined) this.inks.set(color, i = this.inks.size); return i; }

  /** Where everything is. Only followed again if something moved. */
  setScene(h: House, p: Plan, open: (id: string) => number, tris: Float32Array, paint: Uint16Array, lit: Lit) {
    const id = h.rooms.findIndex((r) => r.id === ROOM), same = <T extends Float32Array | Uint16Array>(a: T | undefined, b: T) => !!a && a.length === b.length && a.every((v, i) => v === b[i]);
    if (id < 0 || !h.rooms[id].shape.length) { this.was = undefined; room.uStoredRoom.value.set(-1, 0); return; }
    this.zone = p.zones[id] + 1;
    const ways: number[][] = [], inner: number[][] = [];
    for (const o of h.openings) {
      const w = h.walls.find((q) => q.id === o.wall);
      if (!w || o.kind === 'window' || (o.kind !== 'cased' && open(o.id) < 0.05)) continue;
      const flat = isFlat(w), c = o.at + o.w / 2, line = wallLine(w), [a, b] = [-1, 1].map((s) => line + s * (w.t / 2 + 3)).map((n) => (flat ? roomAt(h.rooms, c, n) : roomAt(h.rooms, n, c)));
      if (a && b && !a.sky && !b.sky && (a.id === ROOM || b.id === ROOM)) (a === b ? inner : ways).push(flat ? [c, line, o.w / 2, w.t / 2] : [line, c, w.t / 2, o.w / 2]);
    }
    for (const [to, from] of [[room.uStoredWays, ways], [room.uStoredInner, inner]] as const) to.value.forEach((v, i) => { const [x, z, dx, dz] = from[i] ?? [1e6, 1e6, 0, 0]; v.set(x, z, dx, dz); });
    if (same(this.was?.tris, tris) && same(this.was?.paint, paint)) { this.setLight(lit); return; }
    this.was = { tris, paint };
    const map = mapOf(h);
    this.ask({ lit, scene: { tris, paint, blocks: blocksOf(h, id, map).sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0)).slice(0, STORED), portals: portalsOf(h, ROOM, open), map, room: id, far: { x0: p.box.x0, z0: p.box.y0, size: p.size, nx: p.nx }, cell: this.quick ? 11 : 8, rays: this.quick ? 96 : 144 } });
  }

  setLight(lit: Lit) { if (this.was) this.ask({ lit }); }

  /** One at a time. What piles up meanwhile is asked for once. */
  private ask(a: Ask) {
    if (a.scene || !this.busy) {
      this.worker ??= this.start();
      this.busy = true; this.next = undefined;
      this.worker.postMessage(a);
    } else this.next = a;
  }

  private start() {
    const w = new Worker(new URL('./bake.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }: { data: Answer }) => { this.busy = false; this.take(data); if (this.next) this.ask(this.next); };
    // Without it, the room is lit like the others.
    w.onerror = () => { this.was = undefined; };
    return w;
  }

  private take({ grids, w, h, d, data }: Answer) {
    if (!this.was) return;
    const m = this.map;
    if (m && m.image.width === w && m.image.height === h && m.image.depth === d) (m.image as unknown as { data: Uint16Array }).data = data;
    else {
      m?.dispose();
      this.map = new THREE.Data3DTexture(data, w, h, d);
      this.map.format = THREE.RGBAFormat; this.map.type = THREE.HalfFloatType;
      this.map.minFilter = this.map.magFilter = THREE.LinearFilter;
      room.uStored.value = this.map;
    }
    this.map!.needsUpdate = true;
    let from = 0;
    grids.forEach((g, i) => { room.uStoredAt.value[i].set(g.x0, g.z0, g.x1 - g.x0, g.z1 - g.z0); room.uStoredMany.value[i].set(g.nx, g.ny, g.nz, from); room.uStoredUp.value[i] = g.sy; from += g.nz * 6; });
    for (let i = grids.length; i < STORED; i++) room.uStoredAt.value[i].set(1e6, 1e6, 1, 1);
    room.uStoredRoom.value.x = this.zone;
    this.ready();
  }

  /** Comes in gently the first time. True while it does. */
  fade(dt: number): boolean {
    const on = room.uStoredRoom.value;
    if (!this.map || on.x < 0 || on.y >= 1) return false;
    on.y = Math.min(1, on.y + dt * 2.5);
    return true;
  }

  dispose() { this.worker?.terminate(); this.map?.dispose(); room.uStoredRoom.value.set(-1, 0); }
}
