import * as THREE from 'three';
import { gridsOf, packInto, type Block, type Grid, type Lit, type Portal, type RoomMap } from '../model/bake';
import { wayIn, type Plan } from '../model/bounce';
import { inShape, isFlat, openingTop, ceilingAt, roomAt, shapeBox, wallBox, wallLine } from '../model/structure';
import type { House } from '../model/types';
import type { Answer, Ask, Zone } from './bake.worker';
import { STORED, WAYS, room } from './shade';

/** Light that was worked out in 3D for every room, with its colors, and kept to draw with. Rooms with no walls between them are worked out together. */

/** The most parts one room is split into. */
const PARTS = 4;

/** Which room every two inches of the plan are in, as the number its light goes by, or -1. */
export function mapOf(h: House, zoneOf: (room: number) => number): RoomMap {
  const all = shapeBox(h.rooms.flatMap((r) => (r.sky ? [] : r.shape))), size = 2, x0 = all.x0 - 6, z0 = all.y0 - 6, nx = Math.ceil((all.x1 + 6 - x0) / size), nz = Math.ceil((all.y1 + 6 - z0) / size), room = new Int16Array(nx * nz).fill(-1);
  h.rooms.forEach((r, id) => {
    if (r.sky || !r.shape.length) return;
    const b = shapeBox(r.shape), from = (v: number, at: number) => Math.max(0, Math.floor((v - at) / size)), zone = zoneOf(id);
    for (let j = from(b.y0, z0); j <= Math.min(nz - 1, (b.y1 - z0) / size); j++) for (let i = from(b.x0, x0); i <= Math.min(nx - 1, (b.x1 - x0) / size); i++) if (inShape(r.shape, x0 + (i + 0.5) * size, z0 + (j + 0.5) * size)) room[j * nx + i] = zone;
  });
  return { x0, z0, size, nx, nz, room };
}

/** The parts of a room with walls between them, such as its closet, biggest first. */
export function blocksOf(h: House, zone: number, m: RoomMap): Block[] {
  const walls = h.walls.filter((w) => !w.h || w.h > 60).map((w) => wallBox(w, h.walls)), seen = new Uint8Array(m.nx * m.nz), out: Block[] = [];
  const free = (c: number) => { const x = m.x0 + ((c % m.nx) + 0.5) * m.size, y = m.z0 + (Math.floor(c / m.nx) + 0.5) * m.size; return m.room[c] === zone && !walls.some((b) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1); };
  /** Exactly where the wall is. */
  const snap = (v: number, edges: number[]) => edges.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), Infinity), fit = (v: number, edges: number[]) => { const s = snap(v, edges); return Math.abs(s - v) < m.size ? s : v; };
  const xs = walls.flatMap((w) => [w.x0, w.x1]), ys = walls.flatMap((w) => [w.y0, w.y1]);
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
    out.push({ x0: fit(b.x0, xs), x1: fit(b.x1, xs), z0: fit(b.z0, ys), z1: fit(b.z1, ys), top: b.top });
  }
  return out.sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0)).slice(0, PARTS);
}

/** Each opening, with the room on each side of it as the number its light goes by, or 0 outside. */
function sides(h: House, zoneOf: (room: number) => number) {
  return h.openings.flatMap((o) => {
    const w = h.walls.find((q) => q.id === o.wall);
    if (!w) return [];
    const flat = isFlat(w), c = o.at + o.w / 2, line = wallLine(w), at = (n: number) => { const r = flat ? roomAt(h.rooms, c, line + n) : roomAt(h.rooms, line + n, c); return r && !r.sky && r.shape.length ? zoneOf(h.rooms.indexOf(r)) : 0; };
    return [{ o, w, flat, c, line, low: at(-w.t / 2 - 3), high: at(w.t / 2 + 3) }];
  });
}

/** Every window and open door between a room and what is around it. */
export function portalsOf(h: House, zone: number, zoneOf: (room: number) => number, open: (id: string) => number): Portal[] {
  return sides(h, zoneOf).flatMap(({ o, w, flat, line, low, high }): Portal[] => {
    if (low === high || (low !== zone && high !== zone) || (o.kind === 'door' && open(o.id) < 0.05)) return [];
    const glass = o.kind === 'door' ? 1 : wayIn(o, open(o.id)) * (o.kind === 'cased' ? 1 : 0.9);
    // On the far face of the wall, so a frame or a door counts as part of the room.
    const n = line + (low === zone ? 1 : -1) * (w.t / 2 + 0.2), tall = Math.max(openingTop(o, w, h.roof, o.at), openingTop(o, w, h.roof, o.at + o.w)) - o.sill;
    return [{ at: flat ? [o.at, o.sill, n] : [n, o.sill, o.at], u: flat ? [o.w, 0, 0] : [0, 0, o.w], v: [0, tall, 0], glass, milky: !!o.frosted }];
  });
}

interface Kept { key: string; grids: Grid[]; light?: Float32Array; much: number }

export class Stored {
  private worker?: Worker;
  private map?: THREE.Data3DTexture;
  private size = { w: 1, h: 1, d: 1 };
  /** Every color something in the house has been, so each keeps its number. */
  readonly inks = new Map<string, number>();
  private kept = new Map<number, Kept>();
  private tris?: Float32Array;
  private mapKey = '';
  private order: number[] = [];
  private failed = false;

  constructor(private quick: boolean, private ready: () => void) {}

  ink(color: string) { let i = this.inks.get(color); if (i === undefined) this.inks.set(color, i = this.inks.size); return i; }

  /** Where everything is. Only rooms that something moved in or near are followed again. */
  setScene(h: House, p: Plan, open: (id: string) => number, tris: Float32Array, paint: Uint16Array, lit: Lit, at: { x: number; y: number }) {
    if (this.failed) return;
    const zoneOf = (i: number) => p.zones[i] + 1, map = mapOf(h, zoneOf), cell = this.quick ? 11 : 8;
    const ids = [...new Set(h.rooms.flatMap((r, i) => (r.sky || !r.shape.length ? [] : [zoneOf(i)])))];
    const zones = ids.map((zone): Omit<Zone, 'cell'> & { key: string; box: number[] } => {
      const blocks = blocksOf(h, zone, map), portals = portalsOf(h, zone, zoneOf, open), box = blocks.length ? [Math.min(...blocks.map((b) => b.x0)) - 24, Math.max(...blocks.map((b) => b.x1)) + 24, Math.min(...blocks.map((b) => b.z0)) - 24, Math.max(...blocks.map((b) => b.z1)) + 24] : [0, 0, 0, 0];
      return { zone, blocks, portals, box, key: JSON.stringify([blocks, portals]) + this.near(tris, paint, box) };
    });
    const changed = zones.filter((z) => this.kept.get(z.zone)?.key !== z.key), newMap = JSON.stringify([map.x0, map.z0, map.nx, map.nz]) + map.room.join('');
    this.order = this.nearest(zones, at);
    this.doorways(h, zoneOf, open);
    if (!changed.length) { this.setLight(lit, at); return; }
    const shared = this.tris !== tris || newMap !== this.mapKey;
    for (const z of changed) this.kept.set(z.zone, { key: z.key, grids: gridsOf(z.blocks, this.cellFor(z.blocks, cell)), much: this.kept.get(z.zone)?.much ?? 0 });
    for (const id of [...this.kept.keys()]) if (!ids.includes(id)) this.kept.delete(id);
    this.tris = tris; this.mapKey = newMap;
    this.layout();
    this.ask({ ...(shared ? { shared: { tris, paint, map, far: { x0: p.box.x0, z0: p.box.y0, size: p.size, nx: p.nx }, cell, rays: this.quick ? 96 : 144 } } : {}), zones: changed.map(({ zone, blocks, portals }) => ({ zone, blocks, portals, cell: this.cellFor(blocks, cell) })), order: this.order, lit });
  }

  /** A big open room gets bigger boxes of air, so it takes about as long as a bedroom. */
  private cellFor(blocks: Block[], cell: number) { const v = blocks.reduce((n, b) => n + (b.x1 - b.x0) * (b.z1 - b.z0) * b.top, 0) / cell ** 3, most = this.quick ? 4000 : 7000; return v > most ? cell * Math.cbrt(v / most) : cell; }

  /** The light changed. */
  setLight(lit: Lit, at: { x: number; y: number }) { if (this.kept.size) this.ask({ order: this.order = this.nearest([...this.kept.entries()].map(([zone, k]) => ({ zone, box: this.boxOf(k.grids) })), at), lit }); }

  private boxOf(g: Grid[]) { return g.length ? [Math.min(...g.map((b) => b.x0)), Math.max(...g.map((b) => b.x1)), Math.min(...g.map((b) => b.z0)), Math.max(...g.map((b) => b.z1))] : [0, 0, 0, 0]; }
  private nearest(zones: { zone: number; box: number[] }[], at: { x: number; y: number }) {
    const far = (b: number[]) => Math.hypot(Math.max(0, b[0] - at.x, at.x - b[1]), Math.max(0, b[2] - at.y, at.y - b[3]));
    return zones.map((z) => ({ z: z.zone, d: far(z.box) })).sort((a, b) => a.d - b.d).map((q) => q.z);
  }

  /** A short summary of the triangles in and around a room, to tell when one of them moved. */
  private near(tris: Float32Array, paint: Uint16Array, b: number[]) {
    let h = 0, n = 0;
    for (let i = 0; i < paint.length; i++) {
      const e = i * 9, x = (tris[e] + tris[e + 3] + tris[e + 6]) / 3, z = (tris[e + 2] + tris[e + 5] + tris[e + 8]) / 3;
      if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue;
      n++;
      for (let q = 0; q < 9; q++) h = (Math.imul(h, 31) + Math.round(tris[e + q] * 8)) | 0;
      h = (Math.imul(h, 31) + paint[i]) | 0;
    }
    return `:${n}:${h}`;
  }

  /** Where each room's parts go in the one stack of pictures they share. */
  private layout() {
    const all = [...this.kept.values()].flatMap((k) => k.grids), w = Math.max(1, ...all.map((g) => g.nx)), h = Math.max(1, ...all.map((g) => g.ny)), d = Math.max(1, all.reduce((n, g) => n + g.nz * 6, 0));
    if (this.map && this.size.w === w && this.size.h === h && this.size.d === d) { this.upload(); return; }
    this.size = { w, h, d };
    this.map?.dispose();
    this.map = new THREE.Data3DTexture(new Uint16Array(w * h * d * 4), w, h, d);
    this.map.format = THREE.RGBAFormat; this.map.type = THREE.HalfFloatType;
    this.map.minFilter = this.map.magFilter = THREE.LinearFilter;
    room.uStored.value = this.map;
    this.upload();
  }

  /** Put every room's light where it goes, and say where that is. */
  private upload() {
    const m = this.map;
    if (!m) return;
    const { w, h } = this.size, data = m.image.data as unknown as Uint16Array;
    let from = 0, part = 0;
    for (const [zone, k] of this.kept) {
      if (k.light) packInto(k.grids, k.light, data, w, h, from);
      for (const g of k.grids) {
        if (part < STORED) {
          room.uStoredAt.value[part].set(g.x0, g.z0, g.x1 - g.x0, g.z1 - g.z0); room.uStoredMany.value[part].set(g.nx, g.ny, g.nz, from); room.uStoredUp.value[part] = g.sy;
          room.uStoredZone.value[part].set(zone, k.light ? k.much : 0);
        }
        from += g.nz * 6; part++;
      }
    }
    for (; part < STORED; part++) { room.uStoredAt.value[part].set(1e6, 1e6, 1, 1); room.uStoredZone.value[part].set(-1, 0); }
    m.needsUpdate = true;
  }

  /** Open doorways between rooms, and between the parts of one room, where the light on both sides meets. */
  private doorways(h: House, zoneOf: (room: number) => number, open: (id: string) => number) {
    const ways = sides(h, zoneOf).filter(({ o, low, high }) => o.kind !== 'window' && low && high && (o.kind === 'cased' || open(o.id) >= 0.05));
    ways.slice(0, WAYS).forEach(({ o, w, flat, c, line, low, high }, i) => { room.uStoredWays.value[i].set(flat ? c : line, flat ? line : c, flat ? o.w / 2 : w.t / 2, flat ? w.t / 2 : o.w / 2); room.uStoredWayZones.value[i].set(low, high); });
    for (let i = ways.length; i < WAYS; i++) { room.uStoredWays.value[i].set(1e6, 1e6, 0, 0); room.uStoredWayZones.value[i].set(-1, -1); }
  }

  private ask(a: Ask) {
    this.worker ??= this.start();
    this.worker.postMessage(a);
  }

  private start() {
    const w = new Worker(new URL('./bake.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }: { data: Answer }) => this.take(data);
    // Without it, every room is lit the simpler way.
    w.onerror = () => { this.failed = true; this.kept.clear(); room.uStoredZone.value.forEach((v) => v.set(-1, 0)); this.ready(); };
    return w;
  }

  private take({ zone, grids, light }: Answer) {
    const k = this.kept.get(zone);
    if (!k || JSON.stringify(k.grids) !== JSON.stringify(grids)) return;
    k.light = light;
    this.upload();
    this.ready();
  }

  /** Each room comes in gently the first time. True while one does. */
  fade(dt: number): boolean {
    let busy = false, part = 0;
    for (const k of this.kept.values()) if (k.light && k.much < 1) { k.much = Math.min(1, k.much + dt * 2.5); busy = true; }
    if (busy) for (const k of this.kept.values()) for (let i = 0; i < k.grids.length; i++, part++) if (part < STORED) room.uStoredZone.value[part].y = k.light ? k.much : 0;
    return busy;
  }

  dispose() { this.worker?.terminate(); this.map?.dispose(); room.uStoredZone.value.forEach((v) => v.set(-1, 0)); }
}
