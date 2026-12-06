import * as THREE from 'three';
import { frame, type Kind, type Member } from '../model/framing';
import type { Box } from '../model/structure';
import type { House } from '../model/types';
import { discard } from './kit';
import { NOW_BLOCK, type Materials } from './materials';

/** The house with its finishes off: slab, studs, plates, headers, posts, beams and joists, each at its real size. */

/** Which look each piece gets: sawn lumber, treated lumber on the slab, heavier timber, block or concrete. */
const LOOK: Record<Kind, 'wood' | 'treated' | 'timber' | 'block' | 'concrete'> = {
  slab: 'concrete', footing: 'concrete', curb: 'concrete', 'sill-plate': 'treated', plate: 'wood', stud: 'wood', king: 'wood', jack: 'wood', cripple: 'wood', blocking: 'wood',
  header: 'timber', sill: 'wood', post: 'timber', beam: 'timber', cmu: 'block', lintel: 'block', joist: 'wood', rim: 'wood', outlooker: 'wood', 'ceiling-joist': 'wood', trimmer: 'timber',
};

/** Plan x, y and height z to the scene, where y is up. */
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, z, y);

function corners(m: Member): THREE.Vector3[] {
  if (m.up) {
    const [x, y, z0] = m.a, z1 = m.b[2], hx = m.s[0] / 2, hy = m.s[1] / 2;
    return [v(x - hx, y - hy, z0), v(x + hx, y - hy, z0), v(x + hx, y + hy, z0), v(x - hx, y + hy, z0), v(x - hx, y - hy, z1), v(x + hx, y - hy, z1), v(x + hx, y + hy, z1), v(x - hx, y + hy, z1)];
  }
  const [ax, ay, az] = m.a, [bx, by, bz] = m.b, len = Math.hypot(bx - ax, by - ay) || 1, nx = (-(by - ay) / len) * (m.s[0] / 2), ny = ((bx - ax) / len) * (m.s[0] / 2), d = m.s[1];
  return [v(ax - nx, ay - ny, az), v(bx - nx, by - ny, bz), v(bx + nx, by + ny, bz), v(ax + nx, ay + ny, az), v(ax - nx, ay - ny, az + d), v(bx - nx, by - ny, bz + d), v(bx + nx, by + ny, bz + d), v(ax + nx, ay + ny, az + d)];
}

/** Six sides, each as two triangles facing out. */
const SIDES = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];

function geometry(members: Member[]): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [];
  for (const m of members) {
    const c = corners(m);
    for (const [a, b, cc, d] of SIDES) {
      const q = [c[a], c[b], c[cc], c[d]];
      // Make sure the side faces away from the middle of the piece, whichever way round its corners came.
      const mid = c.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / 8), n = new THREE.Vector3().subVectors(q[1], q[0]).cross(new THREE.Vector3().subVectors(q[2], q[0]));
      const out = n.dot(new THREE.Vector3().subVectors(q[0], mid)) >= 0, order = out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      // Texture laid at real size across whichever two directions the side runs in.
      const along = Math.abs(n.y) > Math.max(Math.abs(n.x), Math.abs(n.z)) ? (p: THREE.Vector3) => [p.x, p.z] : Math.abs(n.x) > Math.abs(n.z) ? (p: THREE.Vector3) => [p.z, p.y] : (p: THREE.Vector3) => [p.x, p.y];
      for (const i of order) { pos.push(q[i].x, q[i].y, q[i].z); uv.push(...along(q[i])); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

export class FramingView {
  readonly group = new THREE.Group();
  private key = '';

  constructor(private mats: Materials) { this.group.visible = false; }

  /** Works the framing out again only when the walls, openings, ceilings, roof or skylights changed. */
  build(h: House, holes: Box[]) {
    const key = JSON.stringify([h.walls, h.openings, h.low, h.roof, holes]);
    if (key === this.key) return;
    this.key = key;
    this.group.children.slice().forEach(discard);
    this.group.clear();
    const all = frame(h, holes), by = new Map<string, Member[]>();
    for (const m of all) { const k = LOOK[m.kind]; by.set(k, [...(by.get(k) ?? []), m]); }
    const material = {
      wood: this.mats.flat('hsl(36, 46%, 70%)', 0.85), treated: this.mats.flat('hsl(86, 18%, 56%)', 0.85), timber: this.mats.flat('hsl(29, 40%, 56%)', 0.8),
      block: this.mats.product(NOW_BLOCK, {}), concrete: this.mats.flat('hsl(40, 6%, 74%)', 0.95),
    };
    for (const [k, list] of by) {
      const mesh = new THREE.Mesh(geometry(list), material[k as keyof typeof material]);
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }
}
