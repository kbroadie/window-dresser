import * as THREE from 'three';
import { hasTrim, OUTER, ROOFS, TRIM } from '../data/house';
import { carve, isCut, isLow, split, STUB, type Cuts } from '../model/cutaway';
import { coverFor } from '../model/lookup';
import { ceilingCells, faces, floorPieces, roomCorner, floorsOf, isFlat, joined, opensHow, openingTop, outlineOf, OUTSIDE, roofAt, slabSides, wallBox, wallEnds, wallLine, type Box, type Face, type Slab } from '../model/structure';
import { skylights } from '../model/things';
import type { Area, House, Lookup, Opening, Option, Project, Room, Target, Textures, Wall } from '../model/types';
import { areaCover, piecesOf } from '../model/wallArea';
import { discard, Kit } from './kit';
import { POINT } from './lens';
import { NOW_BEAM, NOW_BLOCK, NOW_CEILING, NOW_FLOOR, NOW_FRAME, NOW_FRAME_OUT, NOW_FRONT, NOW_GRAVEL, NOW_LOW, NOW_POPCORN, NOW_SAND, NOW_STUCCO, NOW_WALL, type Materials } from './materials';

/** The house itself: walls, floors, ceilings, doors, windows, the roof and the yard. */

/** A panel that moves: a door that opens when you come near, or a window, which only opens by hand. */
interface Leaf { node: THREE.Object3D; open: number; want: number; move: (k: number) => void; x: number; y: number; reach: number; window?: boolean; /** A door that comes off with the rest. */ door?: boolean }

const quad = (pos: number[], uv: number[], p: [number, number, number][], t: [number, number][]) => {
  for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); uv.push(...t[i]); }
};
/** The line around a floor, in pairs of ends. */
const edgeOf = (boxes: Box[]) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(outlineOf(boxes).flatMap((loop) => loop.flatMap((a, i) => { const b = loop[(i + 1) % loop.length]; return [a[0], 0, a[1], b[0], 0, b[1]]; })), 3));
const geometry = (pos: number[], uv: number[]) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
};

/** The front wall, from one end to the other. Its middle is window framing. */
const FRONT = new Set(['front-stucco', 'front', 'front-block']);
/** Below this, the window framing stands on stucco. */
const CURB = 10;
/** The block stops here. Above it the framing carries on, set back as far as it is beside the door. */
const BLOCK_TOP = 82, SET_BACK = 3;


/** A wall cut all the way along has no end, which JSON can't say. */
const forever = (_: string, v: unknown) => (v === Infinity ? 'on' : v === -Infinity ? 'back' : v);

export class HouseView {
  readonly group = new THREE.Group();
  /** Hidden when you look down from above. */
  readonly lid = new THREE.Group();
  readonly caps = new THREE.Group();
  private shell = new THREE.Group();
  private doors = new THREE.Group();
  private yard = new THREE.Group();
  leaves: Leaf[] = [];
  private held = false;
  /** True when the doors are taken off their hinges. */
  private bare = false;
  private wallMesh = new Map<string, THREE.Mesh>();
  /** The floor of each room. Rooms on the same floor have the same one, since it is one thing. */
  private floorMesh = new Map<string, THREE.Mesh>();
  /** Each floor, with the part of it each room has, in vertices. */
  private floors: { mesh: THREE.Mesh; parts: { room: string; from: number; count: number }[] }[] = [];
  private ceilingMesh = new Map<string, THREE.Mesh>();
  /** Every wall, and every ceiling, drawn together: one mesh for each material. The single ones are only there to be pointed at. */
  private together: THREE.Mesh[] = [];
  private endMesh: { mesh: THREE.Mesh; wall: Wall; side: '-' | '+'; room: string }[] = [];
  private was?: House;
  private textures?: Textures;
  /** The walls that are cut down to see over, for the isometric view. */
  private cuts: Cuts = {};
  /** Skylights, which go through the ceiling and the roof. */
  lights: Box[] = [];

  constructor(private mats: Materials) { this.group.add(this.shell, this.lid, this.caps, this.doors, this.yard); this.ground(); }

  /** Redraws only what changed. Returns true when something did. */
  update(p: Project, lookup: Lookup, textures: Textures, optionsChanged: boolean): boolean {
    const was = this.was, relit = this.relit(p, lookup, optionsChanged), sameShape = (a?: Room[], b?: Room[]) => !!a && !!b && a.length === b.length && a.every((r, i) => r.shape === b[i].shape && r.sky === b[i].sky && r.now === b[i].now && r.id === b[i].id);
    const built = !was || relit || was.walls !== p.walls || was.openings !== p.openings || was.low !== p.low || was.roof !== p.roof || !sameShape(was.rooms, p.rooms);
    const finished = built || optionsChanged || textures !== this.textures || was.rooms !== p.rooms;
    if (built) this.build(p);
    if (built || optionsChanged || textures !== this.textures) this.hang(p, lookup, textures);
    if (finished) this.finish(p, lookup, textures);
    this.was = { walls: p.walls, openings: p.openings, rooms: p.rooms, low: p.low, roof: p.roof, things: p.things };
    if (finished) this.hide();
    this.textures = textures;
    return finished || was?.things !== p.things;
  }

  /** True when a skylight has come, gone or moved. */
  private relit(p: Project, lookup: Lookup, optionsChanged: boolean) {
    if (this.was?.things === p.things && !optionsChanged) return false;
    const next = skylights(p, lookup), moved = JSON.stringify(next) !== JSON.stringify(this.lights);
    this.lights = next;
    return moved;
  }

  /** Show or hide the finished surfaces, doors and windows, leaving the yard. */
  dress(on: boolean) { for (const g of [this.shell, this.caps, this.doors, this.boards]) g.visible = on; }

  get slabs() { return this.floors.map((f) => f.mesh); }

  mesh(t: Target): THREE.Mesh | undefined {
    return t.kind === 'wall' ? this.wallMesh.get(`${t.room}|${t.face}`) : t.kind === 'floor' ? this.floorMesh.get(t.room) : t.kind === 'ceiling' ? this.ceilingMesh.get(t.room) : undefined;
  }

  /** The room a spot on a floor is in, by which of its triangles was hit. */
  floorRoom(o: THREE.Object3D, triangle: number | null | undefined): string | undefined {
    if (triangle == null) return undefined;
    return this.floors.find((f) => f.mesh === o)?.parts.find((q) => triangle * 3 >= q.from && triangle * 3 < q.from + q.count)?.room;
  }

  opening(id: string) { return this.doors.children.filter((c) => (c.userData.target as Target | undefined)?.kind === 'opening' && (c.userData.target as { id: string }).id === id); }

  /* ---------- Walls, floors and ceilings ---------- */

  private build(h: House) {
    for (const g of [this.shell, this.lid, this.caps]) { g.children.slice().forEach(discard); g.clear(); }
    this.wallMesh.clear(); this.floorMesh.clear(); this.ceilingMesh.clear(); this.endMesh = [];
    const put = (g: THREE.BufferGeometry, into: THREE.Group, target: Target, drawn = false) => {
      const m = new THREE.Mesh(g, this.mats.product(NOW_WALL, {}, {}, undefined, 'plain'));
      m.castShadow = !drawn; m.receiveShadow = true; m.userData.target = target;
      if (!drawn) m.layers.set(POINT);
      into.add(m);
      return m;
    };
    for (const f of faces(h)) {
      const key = `${f.room}|${f.id}`;
      const m = put(this.face(f), this.shell, { kind: 'wall', room: f.room, face: f.id });
      m.userData.wall = f.wall;
      this.wallMesh.set(key, m);
    }
    // Where the framing is set back over the block, the end of the wall only shows below it.
    for (const e of wallEnds(h).map((q) => (q.wall.id === 'front-block' && q.room === OUTSIDE && q.n0 >= wallLine(q.wall) + q.wall.t / 2 - SET_BACK - 0.01 ? { ...q, t0: BLOCK_TOP, t1: BLOCK_TOP } : q))) {
      const flat = isFlat(e.wall), right = flat ? -e.dir : e.dir, pos: number[] = [], uv: number[] = [];
      const p: [number, number, number][] = ([[e.n0, e.bottom], [e.n1, e.bottom], [e.n1, e.t1], [e.n0, e.t0]] as const).map(([n, y]) => (flat ? [e.at, y, n] : [n, y, e.at])), t: [number, number][] = [[e.n0 * right, e.bottom], [e.n1 * right, e.bottom], [e.n1 * right, e.t1], [e.n0 * right, e.t0]];
      if (right > 0) quad(pos, uv, p, t); else quad(pos, uv, [p[0], p[3], p[2], p[1]], [t[0], t[3], t[2], t[1]]);
      const m = put(geometry(pos, uv), this.shell, { kind: 'wall', room: e.room, face: e.wall.id + e.side });
      m.userData.wall = e.wall;
      this.endMesh.push({ mesh: m, wall: e.wall, side: e.side, room: e.room });
    }

    this.floors = floorsOf(h.rooms).map(({ rooms }) => {
      const pos: number[] = [], uv: number[] = [], corner: number[] = [], all: Box[] = [], parts = rooms.map((r) => {
        // Laid up to each wall face and through each doorway to its threshold, rather than running under the walls.
        const boxes = floorPieces(h, r), from = pos.length / 3;
        for (const c of boxes) quad(pos, uv, [[c.x0, 0, c.y0], [c.x0, 0, c.y1], [c.x1, 0, c.y1], [c.x1, 0, c.y0]], [[c.x0, -c.y0], [c.x0, -c.y1], [c.x1, -c.y1], [c.x1, -c.y0]]);
        all.push(...boxes);
        const at = roomCorner(h, r);
        for (let i = from; i < pos.length / 3; i++) corner.push(...at);
        return { room: r.id, from, count: pos.length / 3 - from };
      });
      const g = geometry(pos, uv);
      g.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2));
      parts.forEach((q, i) => g.addGroup(q.from, q.count, i));
      const mesh = put(g, this.shell, { kind: 'floor', room: rooms[0].id }, true);
      for (const r of rooms) this.floorMesh.set(r.id, mesh);
      mesh.userData.edge = edgeOf(all);
      return { mesh, parts };
    });
    for (const r of h.rooms) if (r.shape.length && !r.sky) this.ceilingMesh.set(r.id, put(this.ceiling(h, r), this.lid, { kind: 'ceiling', room: r.id }));

    this.crown(h);
    this.roof(h);
  }

  /** The tops of the walls, for looking down on the plan, and what shows of the inside of one where the wall beside it is cut away. */
  private crown(h: House) {
    this.caps.children.slice().forEach(discard); this.caps.clear();
    const pos: number[] = [], uv: number[] = [], low: number[] = [], lowUv: number[] = [], whole: [number, number][] = [[0, 0], [0, 1], [1, 1], [1, 0]], { cuts } = this, boxes = h.walls.map((w) => wallBox(w, h.walls));
    const top = (w: Wall, x: number) => w.h ?? roofAt(h.roof, x);
    h.walls.forEach((w, i) => {
      const b = boxes[i], flat = isFlat(w), [lo, hi, n0, n1] = flat ? [b.x0, b.x1, b.y0, b.y1] : [b.y0, b.y1, b.x0, b.x1], [to, at] = isLow(w) ? [low, lowUv] : [pos, uv];
      const spot = (c: number, n: number, y: number): [number, number, number] => (flat ? [c, y, n] : [n, y, c]), ridge = flat && w.h === undefined && lo < h.roof.x && hi > h.roof.x ? [h.roof.x] : [];
      const lid = (a: number, z: number, y: (x: number) => number) => {
        const x0 = flat ? a : n0, x1 = flat ? z : n1, [y0, y1] = flat ? [n0, n1] : [a, z];
        quad(to, at, [[x0, y(x0), y0], [x0, y(x0), y1], [x1, y(x1), y1], [x1, y(x1), y0]], whole);
      };
      /** An upright piece, from how high to the top of the wall. */
      const side = (c0: number, m0: number, c1: number, m1: number, from: number, upTo = Infinity) => {
        const y = (c: number, n: number) => Math.min(upTo, top(w, flat ? c : n));
        if (y(c0, m0) > from + 0.01) quad(pos, uv, [spot(c0, m0, from), spot(c1, m1, from), spot(c1, m1, y(c1, m1)), spot(c0, m0, y(c0, m0))], whole);
      };
      for (const q of split(cuts, w.id, lo, hi)) {
        if (!q.cut) {
          const ends = [q.a, ...ridge.filter((x) => x > q.a && x < q.b), q.b];
          for (let j = 0; j + 1 < ends.length; j++) lid(ends[j], ends[j + 1], (x) => top(w, x) + 0.02);
          if (isLow(w)) continue;
          // Just inside the wall, so it only shows where nothing covers it.
          const a = q.a + 0.06, z = q.b - 0.06;
          if (Object.keys(cuts).length) { side(a, n0, a, n1, STUB); side(z, n0, z, n1, STUB); }
          h.walls.forEach((o, j) => {
            if (o === w || isFlat(o) === flat || !cuts[o.id]) return;
            const c = boxes[j], [o0, o1, r0, r1] = flat ? [c.x0, c.x1, c.y0, c.y1] : [c.y0, c.y1, c.x0, c.x1], from = Math.max(a, o0), to = Math.min(z, o1);
            if (to - from < 0.5) return;
            for (const [n, past, by] of [[n0 + 0.06, r0 < n0 - 1 && r1 > n0 - 1, n0 - 2], [n1 - 0.06, r1 > n1 + 1 && r0 < n1 + 1, n1 + 2]] as const) if (past && isCut(cuts, o.id, by)) side(from, n, to, n, STUB);
          });
          continue;
        }
        // A cut wall has gaps in it where you walk through.
        const ways = h.openings.filter((o) => o.wall === w.id && o.sill < STUB && o.at < q.b && o.at + o.w > q.a).sort((a, b) => a.at - b.at);
        let from = q.a;
        for (const o of [...ways, undefined]) {
          const to = o ? Math.min(q.b, o.at) : q.b;
          if (to > from) lid(from, to, () => STUB + 0.02);
          if (!o) break;
          side(o.at, n0, o.at, n1, 0, STUB); side(o.at + o.w, n0, o.at + o.w, n1, 0, STUB);
          from = o.at + o.w;
        }
      }
    });
    for (const [p, t, color] of [[pos, uv, 'hsl(168, 10%, 24%)'], [low, lowUv, 'hsl(42, 16%, 88%)']] as const) {
      if (!p.length) continue;
      const cap = new THREE.Mesh(geometry(p, t), this.mats.flat(color, 0.9, 0, { side: THREE.DoubleSide }));
      cap.receiveShadow = true; this.caps.add(cap);
    }
  }

  /** Cut some of the walls down to see over them, with what hangs in them. The whole wall is still there to light the rooms by. */
  cut(h: House, cuts: Cuts) {
    if (JSON.stringify(cuts, forever) === JSON.stringify(this.cuts, forever)) return false;
    this.cuts = cuts;
    this.crown(h); this.join(); this.hide();
    return true;
  }

  /** True for a spot on a wall that is cut away. */
  cutAt(wall: Wall, x: number, y: number, up: number) { return up > STUB && isCut(this.cuts, wall.id, isFlat(wall) ? x : y); }

  /** Doors, windows and finishes on part of a wall go with it. */
  private hide() {
    const gone = new Set(this.was?.openings.filter((o) => isCut(this.cuts, o.wall, o.at + o.w / 2)).map((o) => o.id));
    for (const c of this.doors.children) c.visible = !gone.has((c.userData.target as { id: string }).id);
    if (this.bare) for (const l of this.leaves) if (l.door) l.node.visible = false;
    for (const m of this.wallMesh.values()) for (const c of m.children) if (c.userData.area) { const g = (c as THREE.Mesh).geometry; g.computeBoundingBox(); const at = g.boundingBox!.getCenter(new THREE.Vector3()); c.visible = !this.cutAt(m.userData.wall as Wall, at.x, at.z, at.y); }
  }

  /** Put everything with the same finish into one mesh, so the graphics card is asked once for each finish and not once for each wall. */
  private join() {
    this.together.forEach(discard);
    this.together = ([[this.shell, [...this.wallMesh.values(), ...this.endMesh.map((e) => e.mesh)]], [this.lid, [...this.ceilingMesh.values()]]] as const).flatMap(([into, from]) => {
      const by = new Map<THREE.Material, Record<'position' | 'normal' | 'uv', number[]>>();
      for (const m of from) {
        const g = m.geometry, all = g.attributes.position.count;
        for (const { start, count, materialIndex } of Array.isArray(m.material) ? g.groups : [{ start: 0, count: all, materialIndex: 0 }]) {
          if (!count) continue;
          const material = Array.isArray(m.material) ? m.material[materialIndex ?? 0] : m.material, to = by.get(material) ?? { position: [], normal: [], uv: [] };
          by.set(material, to);
          const wall = m.userData.wall as Wall | undefined;
          if (wall && this.cuts[wall.id]) {
            const { position: p, normal: n, uv: t } = g.attributes, corner = (i: number) => [p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), t.getX(i), t.getY(i)];
            for (let i = start; i + 2 < start + count; i += 3) for (const c of carve(this.cuts, wall, [corner(i), corner(i + 1), corner(i + 2)]).flat()) { to.position.push(c[0], c[1], c[2]); to.normal.push(c[3], c[4], c[5]); to.uv.push(c[6], c[7]); }
            continue;
          }
          for (const k of ['position', 'normal', 'uv'] as const) { const a = g.attributes[k]; for (const v of a.array.subarray(start * a.itemSize, (start + count) * a.itemSize)) to[k].push(v); }
        }
      }
      return [...by].filter(([, to]) => to.position.length).map(([material, to]) => {
        const g = new THREE.BufferGeometry();
        for (const k of ['position', 'normal', 'uv'] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(to[k], k === 'uv' ? 2 : 3));
        const mesh = new THREE.Mesh(g, material);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.raycast = () => {};
        mesh.userData.twin = true;
        into.add(mesh);
        return mesh;
      });
    });
  }

  private face(f: Face): THREE.BufferGeometry {
    const flat = isFlat(f.wall), s = f.side === '+' ? 1 : -1, pos: number[] = [], uv: number[] = [];
    const at = (c: number, y: number): [number, number, number] => (flat ? [c, y, f.at] : [f.at, y, c]);
    // Left to right as you look at it.
    const right = flat ? s : -s, u = (c: number) => c * right;
    const ends = [...new Set(f.strips.flatMap((q) => [q.c0, q.c1]))].sort((a, b) => a - b), runs: [number, number][] = [];
    for (let i = 0; i + 1 < ends.length; i++) {
      if (!f.strips.some((q) => q.c0 <= ends[i] && q.c1 >= ends[i + 1])) continue;
      const last = runs[runs.length - 1];
      if (last && last[1] === ends[i]) last[1] = ends[i + 1]; else runs.push([ends[i], ends[i + 1]]);
    }
    // Painted framing, on a low strip of stucco.
    const street = s > 0 && f.room === OUTSIDE, block = street && f.wall.id === 'front-block', parts = block || (street && f.wall.id === 'front');
    const low = (q: Pick<Face['strips'][number], 'b0' | 't0'>) => (block ? q.t0 <= BLOCK_TOP : q.b0 === 0 && q.t0 < CURB);
    const split = block ? f.strips.flatMap((q) => (q.b0 < BLOCK_TOP && q.t0 > BLOCK_TOP ? [{ ...q, t0: BLOCK_TOP, t1: BLOCK_TOP }, { ...q, b0: BLOCK_TOP, b1: BLOCK_TOP }] : [q])) : f.strips;
    const strips = parts ? [...joined(split.filter(low)), ...joined(split.filter((q) => !low(q)))] : joined(split);
    let first = 0;
    for (const q of strips) {
      if (parts && low(q)) first += 6;
      const back = block && !low(q) ? SET_BACK : 0;
      const p: [number, number][] = [[q.c0, q.b0], [q.c1, q.b1], [q.c1, q.t1], [q.c0, q.t0]];
      const order = right > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      for (const i of order) {
        const [c, y] = p[i];
        pos.push(...(back ? ([c, y, f.at - back] as const) : at(c, y))); uv.push(u(c), y);
      }
    }
    if (block) for (const [a, b] of runs) {
      // The ledge on top of the block.
      quad(pos, uv, [[a, BLOCK_TOP, f.at], [b, BLOCK_TOP, f.at], [b, BLOCK_TOP, f.at - SET_BACK], [a, BLOCK_TOP, f.at - SET_BACK]], [[a, 0], [b, 0], [b, SET_BACK], [a, SET_BACK]]);
    }
    const g = geometry(pos, uv);
    if (parts) { g.addGroup(0, first, 0); g.addGroup(first, pos.length / 3 - first, 1); }
    return g;
  }

  /** A finish on part of a wall, cut around its doors and windows, a little out from it so it lies on top. */
  private layer(f: Face, a: Area): THREE.BufferGeometry {
    const flat = isFlat(f.wall), s = f.side === '+' ? 1 : -1, n = f.at + s * 0.08, right = flat ? s : -s, pos: number[] = [], uv: number[] = [];
    const at = (c: number, y: number): [number, number, number] => (flat ? [c, y, n] : [n, y, c]);
    for (const q of piecesOf(f, a)) {
      const p: [number, number][] = [[q.c0, q.b0], [q.c1, q.b1], [q.c1, q.t1], [q.c0, q.t0]];
      for (const i of right > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { const [c, y] = p[i]; pos.push(...at(c, y)); uv.push(c * right, y); }
    }
    return geometry(pos, uv);
  }

  private ceiling(h: House, r: Room): THREE.BufferGeometry {
    const parts = [0, 1, 2].map(() => ({ pos: [] as number[], uv: [] as number[] }));
    for (const { x0, x1, y0, y1, z0, z1, low } of ceilingCells(h, r, this.lights)) {
      const { pos, uv } = parts[r.type === 'bath' || r.type === 'laundry' ? 0 : low ? 2 : 1];
      quad(pos, uv, [[x0, z0, y0], [x1, z1, y0], [x1, z1, y1], [x0, z0, y1]], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
    }
    // The smooth part first, then the popcorn, then what is sprayed like the walls.
    const g = geometry(parts.flatMap((p) => p.pos), parts.flatMap((p) => p.uv));
    let from = 0;
    parts.forEach((p, i) => { g.addGroup(from, p.pos.length / 3, i); from += p.pos.length / 3; });
    return g;
  }

  private finish(p: Project, lookup: Lookup, textures: Textures) {
    const { mats } = this;
    for (const r of p.rooms) {
      const ceiling = this.ceilingMesh.get(r.id);
      if (ceiling) ceiling.material = [NOW_CEILING, NOW_POPCORN, NOW_LOW].map((today) => mats.cover(r.cover.ceiling, today, lookup, textures, 'ceiling'));
    }
    const rooms = new Map(p.rooms.map((r) => [r.id, r]));
    // As it is now, the house floor is carpet in one room and tile in the next. With a finish it is the same all over.
    for (const f of this.floors) {
      const laid = f.parts.map((q) => { const r = rooms.get(q.room)!; return mats.cover(r.cover.floor, NOW_FLOOR[r.now], lookup, textures, 'floor'); });
      f.mesh.material = laid.every((m) => m === laid[0]) ? laid[0] : laid;
    }
    const today = (wall: Wall, side: string, open?: boolean) => {
      if (wall.id === 'front') return open ? NOW_FRAME_OUT : NOW_FRAME;
      if (!open) return NOW_WALL;
      if (side === '+' && (wall.id === 'front-block' || wall.id === 'patio-front')) return NOW_FRONT;
      return side === '-' && (wall.id === 'patio-front' || wall.id === 'garage-1') ? NOW_BLOCK : NOW_STUCCO;
    };
    const finish = (m: THREE.Mesh | undefined, wall: Wall, side: '-' | '+', id: string, f?: Face) => {
      if (!m) return;
      // A finish on part of the wall lies over the paint, which covers the rest of it.
      const room = rooms.get(id), part = f && areaCover(room, f.id);
      for (const c of m.children.slice()) if (c.userData.area) { m.remove(c); (c as THREE.Mesh).geometry.dispose(); }
      if (f && part) {
        const layer = new THREE.Mesh(this.layer(f, part.area!), mats.cover(part, NOW_WALL, lookup, textures, 'wall'));
        layer.receiveShadow = true; layer.userData = { area: true, target: m.userData.target };
        m.add(layer);
      }
      const cover = room && (part ? room.cover.walls : coverFor(room, { id: wall.id + side })), main = mats.cover(cover, today(wall, side, id === OUTSIDE || room?.sky), lookup, textures, 'wall');
      m.material = m.geometry.groups.length && wall.id === 'front-block' ? [main, mats.product(NOW_FRAME_OUT, {})] : m.geometry.groups.length ? [cover ? main : mats.product(NOW_STUCCO, textures, {}, undefined, 'wall'), main] : main;
    };
    for (const f of faces(p)) finish(this.wallMesh.get(`${f.room}|${f.id}`), f.wall, f.side, f.room, f);
    for (const e of this.endMesh) finish(e.mesh, e.wall, e.side, e.room);
    this.baseboards(p, lookup, textures);
    this.join();
  }

  /** There are none today, so only where someone picked some. */
  private boards = new THREE.Group();
  private baseboards(p: Project, lookup: Lookup, textures: Textures) {
    this.boards.children.slice().forEach(discard);
    if (!this.boards.parent) this.group.add(this.boards);
    for (const r of p.rooms) {
      const o = lookup(r.trimId);
      if (r.sky || !r.shape.length || !o || o.isNone) continue;
      const tall = o.sizeIn?.h && o.sizeIn.h < 14 ? o.sizeIn.h : 4, pos: number[] = [], uv: number[] = [];
      for (const f of faces(p)) {
        if (f.room !== r.id) continue;
        const flat = isFlat(f.wall), s = f.side === '+' ? 1 : -1, n = f.at + s * 0.55, right = flat ? s : -s;
        const at = (c: number, y: number, k = n): [number, number, number] => (flat ? [c, y, k] : [k, y, c]);
        for (const q of f.strips) {
          if (q.b0 > 0.01 || q.b1 > 0.01 || q.t0 < tall) continue;
          const [a, b] = right > 0 ? [q.c0, q.c1] : [q.c1, q.c0];
          quad(pos, uv, [at(a, 0), at(b, 0), at(b, tall), at(a, tall)], [[0, a], [0, b], [tall, b], [tall, a]]);
          quad(pos, uv, [at(a, tall), at(b, tall), at(b, tall, f.at), at(a, tall, f.at)], [[0, a], [0, b], [1, b], [1, a]]);
        }
      }
      for (const e of wallEnds(p)) {
        if (e.room !== r.id || e.bottom > 0) continue;
        const flat = isFlat(e.wall), n = e.at + e.dir * 0.55, at = (c: number, y: number, k = n): [number, number, number] => (flat ? [k, y, c] : [c, y, k]), [a, b] = (flat ? -e.dir : e.dir) > 0 ? [e.n0 - 0.55, e.n1 + 0.55] : [e.n1 + 0.55, e.n0 - 0.55];
        quad(pos, uv, [at(a, 0), at(b, 0), at(b, tall), at(a, tall)], [[0, a], [0, b], [tall, b], [tall, a]]);
        quad(pos, uv, [at(a, tall), at(b, tall), at(b, tall, e.at), at(a, tall, e.at)], [[0, a], [0, b], [1, b], [1, a]]);
      }
      if (!pos.length) continue;
      const m = new THREE.Mesh(geometry(pos, uv), this.mats.product(o, textures, {}, undefined, 'plain', 0.45));
      m.receiveShadow = true;
      m.userData.pass = true;
      this.boards.add(m);
    }
  }

  /* ---------- Doors and windows ---------- */

  private hang(h: House, lookup: Lookup, textures: Textures) {
    this.doors.children.slice().forEach(discard);
    const open = new Map(this.leaves.map((l) => [l.node.userData.id as string, l.open]));
    this.leaves = [];
    for (const o of h.openings) { const w = h.walls.find((x) => x.id === o.wall); if (w) this.doorway(h, o, w, lookup, textures); }
    for (const l of this.leaves) { l.open = l.want = open.get(l.node.userData.id as string) ?? (this.held && !l.window ? 1 : 0); l.move(l.open); }
    this.unhang(this.bare);
  }

  /** Take every door off, or hang them all again. Windows and sliding glass stay. */
  unhang(off: boolean) { this.bare = off; for (const l of this.leaves) if (l.door) l.node.visible = !off; this.hide(); }
  private gone(l: Leaf) { return this.bare && !!l.door; }

  private doorway(h: House, o: Opening, w: Wall, lookup: Lookup, textures: Textures) {
    const { mats } = this, flat = isFlat(w), line = wallLine(w), target: Target = { kind: 'opening', id: o.id }, k = new Kit();
    const option = lookup(o.optionId), outer = OUTER.has(w.id), street = FRONT.has(w.id), deep = w.t + 0.1;
    const top0 = openingTop(o, w, h.roof, o.at), top1 = openingTop(o, w, h.roof, o.at + o.w), tall = Math.min(top0, top1) - o.sill;
    /** Built along x with the wall's middle at z 0, then turned to the wall. */
    const set = (g: THREE.Object3D) => { g.position.set(flat ? o.at + o.w / 2 : line, 0, flat ? line : o.at + o.w / 2); if (!flat) g.rotation.y = -Math.PI / 2; g.userData.target = target; this.doors.add(g); return g; };
    // The laundry door and its frame are brown. Everything else is the same paint as the walls.
    const brown = o.id === 'laundry-door', trim = brown ? mats.flat('hsl(19, 10%, 34%)', 0.55) : mats.product(NOW_FRAME, {});
    const frameM = option ? mats.product(option, textures, {}, undefined, 'plain', 0.4) : o.kind === 'window' || o.kind === 'slider' ? (street ? mats.product(NOW_FRAME, {}) : mats.flat('hsl(205, 4%, 72%)', 0.35, 0.7)) : trim;

    // The front is painted white on the inside and brown on the side that faces the street.
    const frameOut = street && !option ? mats.product(NOW_FRAME_OUT, {}) : frameM;
    /** Where the glass goes, so the windows over the block line up with the ones beside the door. */
    const over = w.id === 'front-block' && o.sill >= BLOCK_TOP, z = over ? -SET_BACK / 2 : 0, how = opensHow(o), metal = option ? frameM : mats.flat('hsl(205, 4%, 72%)', 0.35, 0.7);

    if (how === 'pair') {
      // A metal frame that stands on the face of the wall, with a pane hinged at each end.
      const out = (o.swing !== '-') === flat ? 1 : -1, at = out * (w.t / 2 + 0.1), bar = 1;
      k.box(metal, o.w, bar, 1.5, 0, o.sill, at).box(metal, o.w, bar, 1.5, 0, o.sill + tall - bar, at);
      for (const s of [-1, 1]) k.box(metal, bar, tall - bar * 2, 1.5, s * (o.w - bar) / 2, o.sill + bar, at);
    } else if (o.kind === 'window') {
      // The frame follows a sloped top, and the glass sits in the middle of the wall.
      const bar = 1.5, hw = o.w / 2, shape = new THREE.Shape([[-hw, o.sill], [hw, o.sill], [hw, top1], [-hw, top0]].map(([x, y]) => new THREE.Vector2(x, y)));
      const pane = new THREE.Path([[-hw + bar, o.sill + bar], [-hw + bar, top0 - bar], [hw - bar, top1 - bar], [hw - bar, o.sill + bar]].map(([x, y]) => new THREE.Vector2(x, y)));
      shape.holes.push(pane);
      for (const [m, s] of [[frameM, -1], [frameOut, 1]] as const) {
        k.add(m, new THREE.ExtrudeGeometry(shape, { depth: 1.1, bevelEnabled: false }).translate(0, 0, z + (s < 0 ? -1.1 : 0)));
        if (o.rail) k.box(m, o.w - 2, 2, 1.2, 0, o.sill + o.rail - 1, z + s * 0.6);
        if (o.rail && o.w > 60) for (const x of [-o.w / 6, o.w / 6]) k.box(m, 1.6, o.rail - 2, 1, x, o.sill + 1, z + s * 0.5);
      }
      if (how === 'slide') {
        // One half stays put, and the other slides behind it.
        const s = o.hinge === 'hi' ? -1 : 1, half = hw - bar, y = o.sill + bar, high = tall - bar * 2;
        k.box(frameM, 1.6, high, 0.9, s * 0.1, y, 0.55).add(mats.glass(), new THREE.PlaneGeometry(half, high).translate(s * half / 2, y + high / 2, 0.55));
      } else k.add(o.frosted ? mats.frosted() : mats.glass(), new THREE.ShapeGeometry(new THREE.Shape(pane.getPoints())).translate(0, 0, z + 0.1));
    } else if (o.kind === 'cased') {
      // Nothing hangs in it.
    } else if (o.kind === 'door') {
      // The door closes against a thin stop.
      const s = (o.swing === '+') === flat ? 1 : -1, z = s * (w.t / 2 - 2.1);
      for (const x of [-1, 1]) k.box(trim, 0.45, tall, 1.2, x * (o.w / 2 - 0.22), o.sill, z);
      k.box(trim, o.w, 0.45, 1.2, 0, o.sill + tall - 0.45, z);
    } else if (o.kind !== 'closet') {
      const jamb = 0.75;
      k.box(trim, jamb, tall, deep, -o.w / 2 + jamb / 2, o.sill, 0).box(trim, jamb, tall, deep, o.w / 2 - jamb / 2, o.sill, 0).box(trim, o.w, jamb, deep, 0, o.sill + tall - jamb, 0);
    }
    // Plaster inside the hole in the wall.
    const reveal = o.kind === 'door' || o.kind === 'closet' ? trim : outer ? mats.flat('hsl(42, 14%, 84%)', 0.85) : trim, slope = (top1 - top0) / o.w, hw = o.w / 2, z4: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const line4 = (m: THREE.Material, z0: number, z1: number) => {
      const pos: number[] = [], uv: number[] = [];
      quad(pos, uv, [[-hw, o.sill, z1], [-hw, o.sill, z0], [-hw, top0, z0], [-hw, top0, z1]], z4);
      quad(pos, uv, [[hw, o.sill, z0], [hw, o.sill, z1], [hw, top1, z1], [hw, top1, z0]], z4);
      quad(pos, uv, [[-hw, top0, z1], [-hw, top0, z0], [hw, top0 + slope * o.w, z0], [hw, top0 + slope * o.w, z1]], z4);
      if (o.sill > 0) quad(pos, uv, [[-hw, o.sill, z0], [-hw, o.sill, z1], [hw, o.sill, z1], [hw, o.sill, z0]], z4);
      k.add(m, geometry(pos, uv));
    };
    // An open doorway can have its own finish on its sides and top, laid in inches like a wall's.
    const lined = o.kind === 'cased' ? lookup(o.paintId) : undefined;
    if (lined) {
      const pos: number[] = [], uv: number[] = [], z0 = -deep / 2, z1 = deep / 2, rise = top1 - top0;
      quad(pos, uv, [[-hw, o.sill, z1], [-hw, o.sill, z0], [-hw, top0, z0], [-hw, top0, z1]], [[z1, o.sill], [z0, o.sill], [z0, top0], [z1, top0]]);
      quad(pos, uv, [[hw, o.sill, z0], [hw, o.sill, z1], [hw, top1, z1], [hw, top1, z0]], [[z0, o.sill], [z1, o.sill], [z1, top1], [z0, top1]]);
      quad(pos, uv, [[-hw, top0, z1], [-hw, top0, z0], [hw, top0 + rise, z0], [hw, top0 + rise, z1]], [[-hw, z1], [-hw, z0], [hw, z0], [hw, z1]]);
      k.add(mats.product(lined, textures, {}, undefined, 'wall'), geometry(pos, uv));
    } else if (w.id === 'front' || over) { line4(mats.product(NOW_FRAME, {}), -deep / 2, z); line4(mats.product(NOW_FRAME_OUT, {}), z, deep / 2 - (over ? SET_BACK : 0)); } else line4(reveal, -deep / 2, deep / 2);
    if (hasTrim(o)) for (const s of outer ? [w.id === 'back' ? 1 : -1] : [-1, 1]) {
      // Casing around the doorway.
      const c = TRIM, z = s * (w.t / 2 + 0.3), head = o.sill + tall, foot = o.sill > 0 ? o.sill - c : 0;
      k.box(trim, c, head + c - foot, 0.6, -hw - c / 2, foot, z).box(trim, c, head + c - foot, 0.6, hw + c / 2, foot, z).box(trim, o.w, c, 0.6, 0, head, z);
      if (o.sill > 0) k.box(trim, o.w, c, 0.6, 0, foot, z);
    }
    set(k.build());

    const x = flat ? o.at + o.w / 2 : line, y = flat ? line : o.at + o.w / 2, add = (node: THREE.Object3D, id: string, reach: number, move: Leaf['move']) => { node.userData.target = target; node.userData.id = id; this.doors.add(node); this.leaves.push({ node, open: 0, want: 0, move, x, y, reach, door: o.kind === 'door' || o.kind === 'closet' }); };
    /** The shadow where two painted edges meet, so they can be told apart. */
    const seam = mats.flat(brown ? 'hsl(19, 12%, 21%)' : 'hsl(40, 9%, 62%)', 0.9);
    if (how === 'slide' || how === 'pair') {
      const glass = o.frosted ? mats.frosted() : mats.glass(), bar = how === 'pair' ? 1 : 1.5, m = how === 'pair' ? metal : frameM, lw = how === 'pair' ? o.w / 2 - bar - 0.1 : o.w / 2 - bar + 0.8, lh = tall - bar * 2 - 0.2, rim = 1.3;
      /** A pane in its own frame, from x 0 toward s. */
      const sash = (s: number) => new Kit().box(m, rim, lh, 1, s * rim / 2, 0, 0).box(m, rim, lh, 1, s * (lw - rim / 2), 0, 0).box(m, lw - rim * 2, rim, 1, s * lw / 2, 0, 0).box(m, lw - rim * 2, rim, 1, s * lw / 2, lh - rim, 0).add(glass, new THREE.PlaneGeometry(lw - rim * 2, lh - rim * 2).translate(s * lw / 2, lh / 2, 0));
      const put = (n: THREE.Object3D, u: number, v: number) => n.position.set(flat ? x + u : line - v, o.sill + bar + 0.1, flat ? line + v : y + u), face = flat ? 0 : -Math.PI / 2;
      if (how === 'slide') {
        const s = o.hinge === 'hi' ? 1 : -1, leaf = sash(s).box(m, 0.5, 4, 0.5, s * (lw - rim / 2), lh / 2 - 2, -0.7).build();
        leaf.rotation.y = face;
        add(leaf, o.id, 0, (q) => put(leaf, -s * (0.8 + q * (lw - 3.4)), -0.55));
      } else for (const s of [-1, 1]) {
        const out = (o.swing !== '-') === flat ? 1 : -1, leaf = sash(-s).box(m, 0.5, 3, 0.6, -s * (lw - rim / 2), lh / 2 - 1.5, -out * 0.7).build();
        put(leaf, s * (o.w / 2 - bar), out * (w.t / 2 + 0.35));
        add(leaf, o.id, 0, (q) => { leaf.rotation.y = face + s * out * q * 1.2; });
      }
      for (const l of this.leaves) if (l.node.userData.id === o.id) l.window = true;
    }
    // A wall paint on the door goes over the color its product comes in, and keeps its design.
    const paint = lookup(o.paintId), leafM = paint ? mats.product(paint, textures, {}, undefined, 'plain', 0.6) : option ? mats.product(option, textures, {}, undefined, 'plain', 0.45) : undefined, swing = o.swing === '+' ? 1 : -1;
    // A pair of doors is hinged at both ends and meets in the middle.
    if (o.kind === 'door') for (const end of o.opens === 'pair' ? (['lo', 'hi'] as const) : [o.hinge ?? 'lo']) {
      const front = o.id === 'front-door', lw = (o.opens === 'pair' ? o.w / 2 : o.w) - 0.25, lh = tall - 0.65, m = leafM ?? trim, d = new Kit(), knob = brown ? mats.flat('hsl(34, 16%, 34%)', 0.35, 0.9) : mats.flat('hsl(41, 45%, 55%)', 0.25, 0.95);
      if (option?.form) leafOf(d, option.form, m, seam, o.frosted ? mats.frosted() : mats.glass(), lw / 2, 0.5, lw, lh, 1.4);
      else if ((front || brown) && !option) {
        // Both have six panels. The front door is hinged on the right, so its back is to the street: brown with pale panels there, and painted like the walls inside.
        const out = brown ? 0 : end === 'hi' ? -1 : 1;
        for (const s of [-1, 1]) {
          d.box(s === out ? mats.flat('hsl(22, 34%, 21%)', 0.5) : m, lw, lh, 0.7, lw / 2, 0.5, s * 0.35);
          for (const px of [0.3, 0.7]) for (const [py, ph] of [[0.09, 0.29], [0.44, 0.3], [0.79, 0.13]]) {
            d.box(s === out ? mats.flat('hsl(40, 18%, 78%)', 0.6) : m, lw * 0.29, lh * ph, 0.2, lw * px, 0.5 + lh * py, s * 0.72);
            if (s !== out) d.box(seam, lw * 0.29 + 0.5, lh * ph + 0.5, 0.06, lw * px, 0.25 + lh * py, s * 0.7);
          }
        }
      } else if (o.id === 'bath-back-door' && !option) {
        // A window in the top half.
        const y = lh * 0.5, gh = lh * 0.4, side = 4.5;
        d.box(m, lw, y, 1.4, lw / 2, 0.5, 0).box(m, lw, lh - y - gh, 1.4, lw / 2, 0.5 + y + gh, 0).box(m, side, gh, 1.4, side / 2, 0.5 + y, 0).box(m, side, gh, 1.4, lw - side / 2, 0.5 + y, 0).box(mats.frosted(), lw - side * 2, gh, 0.2, lw / 2, 0.5 + y, 0);
      } else d.box(m, lw, lh, 1.4, lw / 2, 0.5, 0);
      // Of a pair, only the one on the hinge end has a knob.
      if (o.opens !== 'pair' || end === (o.hinge ?? 'lo')) for (const s of [-1, 1]) d.rod(knob, 0.5, [lw - 2.6, 36, 0], [lw - 2.6, 36, s * 2]).ball(knob, 1.15, 1.15, 0.9, lw - 2.6, 36, s * 2.6);
      const leaf = d.build(), lo = end !== 'hi', along = lo ? 1 : -1, hinge = lo ? o.at + 0.12 : o.at + o.w - 0.12, off = line + swing * (w.t / 2 - 0.75);
      leaf.position.set(flat ? hinge : off, o.sill, flat ? off : hinge);
      const turn = (v: [number, number]) => Math.atan2(-v[1], v[0]), shut = turn(flat ? [along, 0] : [0, along]);
      let by = turn(flat ? [0, swing] : [swing, 0]) - shut;
      if (by > Math.PI) by -= Math.PI * 2; if (by < -Math.PI) by += Math.PI * 2;
      add(leaf, o.id, 46, (q) => { leaf.rotation.y = shut + by * 0.97 * q; });
    } else if (o.kind === 'slider' || o.kind === 'closet') {
      const glass = o.kind === 'slider', pw = o.w / 2 + 0.6, lh = tall - 1.4, m = leafM ?? (glass ? frameM : trim);
      for (const s of [-1, 1]) {
        const d = new Kit();
        if (glass) d.box(m, 2, lh, 1.2, -pw / 2 + 1, 0.6, 0).box(m, 2, lh, 1.2, pw / 2 - 1, 0.6, 0).box(m, pw, 2, 1.2, 0, 0.6, 0).box(m, pw, 2, 1.2, 0, lh - 1.4, 0).add(mats.glass(), new THREE.PlaneGeometry(pw - 3, lh - 3).translate(0, 2 + (lh - 3) / 2, 0));
        else if (option?.form) leafOf(d, option.form, m, seam, mats.glass(), 0, 0.6, pw, lh, 1).box(seam, 0.22, lh, 1.04, -s * (pw / 2 - 0.1), 0.6, 0).rod(mats.flat('hsl(41, 45%, 55%)', 0.3, 0.9), 1, [s * (pw / 2 - 3), 36, -0.55], [s * (pw / 2 - 3), 36, 0.55]);
        else d.box(m, pw, lh, 1, 0, 0.6, 0).box(seam, 0.22, lh, 1.04, -s * (pw / 2 - 0.1), 0.6, 0).rod(mats.flat('hsl(41, 45%, 55%)', 0.3, 0.9), 1, [s * (pw / 2 - 3), 36, -0.55], [s * (pw / 2 - 3), 36, 0.55]);
        const leaf = d.build(), home = s * (o.w / 4 - 0.35), z = s * 0.75;
        if (!flat) leaf.rotation.y = -Math.PI / 2;
        const go = (c: number) => leaf.position.set(flat ? x + c : line - z, 0, flat ? line + z : y + c);
        go(home);
        // Only one side slides, over the other.
        if (s > 0) { leaf.userData.target = target; this.doors.add(leaf); } else add(leaf, o.id, glass ? 60 : 34, (q) => go(home + q * (o.w / 2 - 1)));
      }
    } else if (o.kind === 'garage') {
      const d = new Kit(), m = leafM ?? mats.flat('hsl(24, 22%, 20%)', 0.7);
      for (let i = 0; i < 4; i++) d.box(m, o.w / 4 - 0.4, tall, 1.4, -o.w / 2 + (o.w / 4) * (i + 0.5), 0, 0);
      const leaf = d.build();
      leaf.position.set(x, 0, y); if (!flat) leaf.rotation.y = -Math.PI / 2;
      add(leaf, o.id, 90, (q) => { leaf.scale.y = 1 - q * 0.96; leaf.position.y = q * 0.96 * tall; });
    }
  }

  /** Everything that light bounces off, without the yard. */
  solid(): THREE.Object3D[] {
    // Window frames are too thin to matter, and would only leave streaks.
    const thin = new Set(this.was?.openings.filter((o) => o.kind === 'window' || o.kind === 'slider').map((o) => o.id));
    return [this.shell, this.lid, this.boards, ...this.doors.children.filter((c) => !thin.has((c.userData.target as { id?: string } | undefined)?.id ?? ''))];
  }

  shut() { if (!this.held) for (const l of this.leaves) if (!l.window) { l.open = l.want = 0; l.move(0); } }

  /** Hold every door open, or shut them all. */
  hold(open: boolean) { if (open !== this.held) for (const l of this.leaves) if (!l.window) l.want = open ? 1 : 0; this.held = open; }

  /** True for a door or window you could open or shut. */
  hinged(id: string) { return this.leaves.some((l) => l.node.userData.id === id && !this.gone(l)); }
  /** Open it, or shut it. */
  use(id: string) { for (const l of this.leaves) if (l.node.userData.id === id) l.want = l.want > 0.5 ? 0 : 1; }
  /** How far open a door or window is. Anything that doesn't move counts as shut. */
  openness(id: string) { const l = this.leaves.find((q) => q.node.userData.id === id); return !l ? 0 : this.gone(l) ? 1 : l.open; }
  /** Doors and windows move only when they are opened or shut by hand, or all held open. Returns true while something is moving. */
  swing(dt: number): boolean {
    let moving = false;
    for (const l of this.leaves) {
      if (Math.abs(l.want - l.open) < 0.001) continue;
      l.open = Math.abs(l.want - l.open) < 0.01 ? l.want : l.open + (l.want - l.open) * (1 - Math.exp(-dt * 7));
      l.move(l.open);
      moving = true;
    }
    return moving;
  }

  /* ---------- Outside ---------- */

  private roof(h: House) {
    const white = this.mats.flat('hsl(42, 10%, 90%)', 0.9, 0, { shadowSide: THREE.DoubleSide }, 'roof'), beam = this.mats.product(NOW_BEAM, {}, {}, undefined, 'roof'), cap = this.mats.product(NOW_FRAME_OUT, {}, {}, undefined, 'roof'), R = ROOFS.house, under = (x: number) => roofAt(h.roof, x);
    const all: (Slab & { of: THREE.Material; upright: boolean })[] = [];
    const slab = (x0: number, x1: number, y0: number, y1: number, low: (x: number) => number, thick: number, of: THREE.Material, upright = false) => { all.push({ x0, x1, y0, y1, low, thick, of, upright }); };
    // A little above the ceiling, so the two never fight for the same spot.
    const roof = (x: number) => under(x) + 0.4;
    slab(R.x0, R.x1, R.y0, R.y1, roof, R.thick - 1, white);
    slab(ROOFS.porch.x0, ROOFS.porch.x1, ROOFS.porch.y0, ROOFS.porch.y1, roof, R.thick - 1, white);
    // Timber along the edges under a thin cap.
    for (const [x0, x1, y0, y1] of [[R.x0 - 0.5, R.x1 + 0.5, R.y0 - 1.5, R.y0], [R.x0 - 1.5, R.x0, R.y0 - 1.5, R.y1], [R.x0 - 1.5, ROOFS.porch.x0, R.y1, R.y1 + 1.5], [ROOFS.porch.x0 - 1.5, ROOFS.porch.x0, R.y1, ROOFS.porch.y1 + 1.5], [ROOFS.porch.x0 - 1.5, ROOFS.porch.x1 + 1.5, ROOFS.porch.y1, ROOFS.porch.y1 + 1.5], [R.x1, R.x1 + 1.5, R.y0 - 1.5, ROOFS.porch.y1 + 1.5]] as const) {
      slab(x0, x1, y0, y1, (x) => roof(x) - 0.6, 7.6, beam); slab(x0 - 0.4, x1 + 0.4, y0 - 0.4, y1 + 0.4, (x) => roof(x) + 7, 4, cap);
    }
    // Short walls that hang from the roof at the ends of the porch, with timber down their front edges.
    for (const [x0, x1, y0] of [[102.5, 107.5, 360], [553, 560.5, 351]] as const) {
      slab(x0, x1, y0, 412, () => 80, under(x0) - 80, this.mats.product(NOW_STUCCO, {}));
      slab(x0 - 1, x1 + 1, 412, 415.4, () => 81, roof(x0) - 81, beam, true);
    }
    // The garage and laundry roof has the same cap, and so does the wall in front of the patio.
    const top = ROOFS.garageTop + 0.4, thick = ROOFS.garageThick;
    // Where the laundry roof runs in under the end of the house roof, stucco fills the space between them out to the roof's edge.
    const end = h.walls.find((w) => w.id === 'patio-side');
    if (end) { const x = wallLine(end) + end.t / 2 - 0.05; slab(x, R.x1 - 0.3, ROOFS.garage[0].y0, ROOFS.garage[0].y1, () => top - 2, roof(R.x1) - top + 2.2, this.mats.product(NOW_STUCCO, {}, {}, undefined, 'roof')); }
    for (const g of ROOFS.garage) slab(g.x0, g.x1, g.y0, g.y1, () => top, thick - 0.1, white);
    const [laundry, garage] = ROOFS.garage, trim = (x0: number, x1: number, y0: number, y1: number) => slab(x0, x1, y0, y1, () => top - 0.2, thick + 0.2, cap);
    trim(laundry.x0, garage.x1 + 0.8, garage.y0 - 0.8, garage.y0); trim(garage.x1, garage.x1 + 0.8, garage.y0, garage.y1); trim(garage.x0 - 0.8, garage.x1 + 0.8, garage.y1, garage.y1 + 0.8);
    trim(garage.x0 - 0.8, garage.x0, laundry.y1, garage.y1); trim(laundry.x0, garage.x0, laundry.y1, laundry.y1 + 0.8);
    const patio = h.walls.find((w) => w.id === 'patio-front');
    if (patio) slab(patio.a[0], garage.x0 - 0.8, wallLine(patio) - patio.t / 2 - 0.5, wallLine(patio) + patio.t / 2 + 0.5, () => patio.h ?? top, top + thick - (patio.h ?? top), cap);
    // All of one material together, less what is buried where two pieces meet.
    for (const of of new Set(all.map((q) => q.of))) {
      const pos: number[] = [], uv: number[] = [];
      for (const q of all) if (q.of === of) for (const { corners, run } of slabSides(q, h.roof.x, all, this.lights)) {
        // Pictures run along the edge, with their bottom at its bottom.
        const [a, b] = run ?? [0, 0], at: [number, number][] = !run ? [[0, 0], [1, 0], [1, 1], [0, 1]] : q.upright ? [[0, a], [0, b], [q.thick, b], [q.thick, a]] : [[a, 0], [b, 0], [b, q.thick], [a, q.thick]];
        quad(pos, uv, corners.map(([x, y, z]): [number, number, number] => [x, z, y]), at);
      }
      const mesh = new THREE.Mesh(geometry(pos, uv), of);
      mesh.castShadow = mesh.receiveShadow = true;
      this.lid.add(mesh);
    }
  }

  private ground() {
    const { mats } = this;
    const flat = (o: Option, x0: number, x1: number, z0: number, z1: number, y: number) => {
      const g = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2), mats.product(o, {})), uv = g.geometry.attributes.uv, p = g.geometry.attributes.position;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), -p.getZ(i));
      g.position.y = y; g.receiveShadow = true;
      this.yard.add(g);
    };
    flat(NOW_SAND, -4050, 4950, -4310, 4690, -4);
    // Gravel in front and along the end of the house. The strip of soil against the block has the shrubs.
    flat(NOW_GRAVEL, -190, 330, 355, 780, -2.4); flat(NOW_GRAVEL, 330, 692, 385, 780, -2.4); flat(NOW_GRAVEL, -190, 4, 40, 355, -2.4);
    // Walks, the drive, the garage floor and a strip behind the house.
    for (const [x0, x1, z0, z1, y] of [[278, 692, 385, 417, -0.6], [278, 340, 355, 385, -0.6], [279, 339, 417, 780, -0.8], [692, 942, 360, 780, -0.8], [0, 700, -41, 1, -0.6], [694, 940, 24, 360, -0.5]] as const) flat(NOW_FLOOR.concrete, x0, x1, z0, z1, y);
    // The edge of the slab, under the walls. Only its sides: a top just under the floors would show through them from far off.
    const k = new Kit(), pos: number[] = [], uv: number[] = [];
    for (const loop of outlineOf([[0.3, 553.7, 0.3, 354.9], [-16.7, 118.7, 345, 356.2], [331.3, 701, 345, 357.9]].map(([x0, x1, y0, y1]) => ({ x0, x1, y0, y1 })))) loop.forEach(([x0, z0], i) => {
      const [x1, z1] = loop[(i + 1) % loop.length];
      quad(pos, uv, [[x0, -4, z0], [x1, -4, z1], [x1, 0, z1], [x0, 0, z0]], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    });
    k.add(mats.flat('hsl(36, 7%, 74%)', 0.9), geometry(pos, uv));
    // A compressor, so the outside doesn't look unfinished.
    const box = mats.flat('hsl(42, 10%, 82%)', 0.6), dark = mats.flat('hsl(210, 4%, 34%)', 0.7);
    k.box(box, 38, 30, 34, 593, -0.5, -31).box(dark, 34, 0.4, 30, 593, 29.6, -31);
    // Shrubs along the front and back.
    for (const [x, z, r] of [[40, 404, 17], [72, 398, 13], [352, 370, 11], [392, 370, 12], [473, 370, 12], [618, 370, 13], [-70, 120, 24], [160, -90, 22], [700, -110, 30], [520, -150, 26]] as const) for (let i = 0; i < 3; i++) k.ball(mats.flat(['hsl(96, 18%, 36%)', 'hsl(104, 20%, 30%)', 'hsl(88, 20%, 40%)'][i], 1), r * 0.8, r * 0.7, r * 0.8, x + (i - 1) * r * 0.6, r * 0.5 - 4 + i * 2, z + ((i * 7) % 3) * 4);
    this.yard.add(k.build());
  }
}

/** One door leaf, centered on x and standing on y, as thick as t. Rails and stiles stand proud of recessed panels, glass sits in a frame, louvers slant. Forms: flush, shaker1, shaker2, shaker3, shaker5, panel6, louver, french, halfglass, barn, grooved. */
function leafOf(k: Kit, form: string, m: THREE.Material, seam: THREE.Material, glass: THREE.Material, x: number, y: number, w: number, h: number, t: number): Kit {
  const x0 = x - w / 2, core = t * 0.62, stile = Math.min(4.5, w * 0.16), top = 4.5, bottom = Math.min(9, h * 0.11);
  /** The frame around openings given as [from, to] up the door, from 0 at the bottom to 1 at the top, and split into columns. */
  const frame = (rows: [number, number][], cols = 1, fill?: (cx: number, cw: number, y0: number, y1: number) => void) => {
    k.box(m, stile, h, t, x0 + stile / 2, y, 0).box(m, stile, h, t, x0 + w - stile / 2, y, 0);
    const iw = w - stile * 2, cw = (iw - (cols - 1) * stile) / cols;
    for (let c = 1; c < cols; c++) k.box(m, stile, h, t, x0 + stile + c * cw + (c - 0.5) * stile, y, 0);
    let last = 0;
    const ih = h - top - bottom;
    rows.forEach(([a, b], i) => {
      const y0 = y + bottom + a * ih, y1 = y + bottom + b * ih;
      const under = i === 0 ? y : y + bottom + last * ih;
      if (y0 - under > 0.01) k.box(m, iw, y0 - under, t, x, under, 0);
      last = b;
      for (let c = 0; c < cols; c++) {
        const cx = x0 + stile + c * (cw + stile) + cw / 2;
        if (fill) fill(cx, cw, y0, y1);
        else k.box(m, cw, y1 - y0, core, cx, y0, 0).box(seam, cw, 0.3, core + 0.04, cx, y1 - 0.3, 0);
      }
    });
    k.box(m, iw, y + h - (y + bottom + last * ih), t, x, y + bottom + last * ih, 0);
  };
  /** Rows of equal panels with a rail between them. */
  const even = (n: number): [number, number][] => { const r = 4.5 / (h - top - bottom); return Array.from({ length: n }, (_, i) => [i / n + (i ? r / 2 : 0), (i + 1) / n - (i < n - 1 ? r / 2 : 0)]); };
  const lites = (cols: number, rows: number) => (cx: number, cw: number, y0: number, y1: number) => {
    k.box(glass, cw, y1 - y0, 0.2, cx, y0, 0);
    for (let c = 1; c < cols; c++) k.box(m, 0.75, y1 - y0, 0.9, cx - cw / 2 + (c * cw) / cols, y0, 0);
    for (let r = 1; r < rows; r++) k.box(m, cw, 0.75, 0.9, cx, y0 + (r * (y1 - y0)) / rows - 0.37, 0);
  };
  switch (form) {
    case 'shaker1': frame(even(1)); break;
    case 'shaker2': frame(even(2)); break;
    case 'shaker3': frame(even(3)); break;
    case 'shaker5': frame(even(5)); break;
    case 'panel6': frame([[0, 0.3], [0.36, 0.72], [0.78, 1]], 2); break;
    case 'french': frame([[0, 1]], 1, lites(3, 5)); break;
    case 'halfglass': frame([[0, 0.42], [0.5, 1]], 1, (cx, cw, y0, y1) => (y0 > y + h * 0.4 ? lites(2, 3)(cx, cw, y0, y1) : k.box(m, cw, y1 - y0, core, cx, y0, 0))); break;
    case 'louver': frame([[0, 1]], 1, (cx, cw, y0, y1) => { for (let q = y0 + 1; q < y1 - 1; q += 1.6) k.add(m, new THREE.BoxGeometry(cw, 1.9, 0.18).rotateX(0.75).translate(cx, q, 0)); }); break;
    case 'barn': {
      // Boards down the face, with a Z of braces across one side.
      k.box(m, w, h, core, x, y, 0);
      const n = Math.max(3, Math.round(w / 6));
      for (let i = 1; i < n; i++) for (const s of [-1, 1]) k.box(seam, 0.25, h, 0.06, x0 + (i * w) / n, y, s * (core / 2 + 0.02));
      for (const s of [-1, 1]) {
        k.box(m, w, 5, t - core, x, y + 4, s * (t / 2 - (t - core) / 4)).box(m, w, 5, t - core, x, y + h - 9, s * (t / 2 - (t - core) / 4));
        const len = Math.hypot(w - 2, h - 18), g = new THREE.BoxGeometry(len, 4.5, (t - core) / 2).rotateZ(Math.atan2(h - 18, w - 2) * (s > 0 ? 1 : -1)).translate(x, y + h / 2, s * (t / 2 - (t - core) / 4));
        k.add(m, g);
      }
      break;
    }
    case 'grooved': {
      // Mid-century: a plain slab with grooves across it.
      k.box(m, w, h, t, x, y, 0);
      for (let q = 0.18; q < 0.95; q += 0.11) for (const s of [-1, 1]) k.box(seam, w - 0.2, 0.3, 0.06, x, y + q * h, s * (t / 2 + 0.01));
      break;
    }
    default: k.box(m, w, h, t, x, y, 0);
  }
  return k;
}
