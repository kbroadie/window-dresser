import * as THREE from 'three';
import { CLEAR } from './lens';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Builds a model out of simple shapes, in inches, and joins everything made of the same stuff into one mesh. */

/** Lay a picture over a shape by the inch, from whichever side is closest to flat on. */
export function inchUV(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // Grain runs up a front and along a top.
    const [u, v] = ny > nx && ny > nz ? [z, x] : nx > nz ? [z, y] : [x, y];
    uv[i * 2] = u; uv[i * 2 + 1] = v;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** A rectangle with round corners, around 0,0. */
export function roundRect<T extends THREE.Path>(path: T, w: number, d: number, r: number, x = 0, y = 0): T {
  r = Math.min(r, w / 2, d / 2);
  const x0 = x - w / 2, x1 = x + w / 2, y0 = y - d / 2, y1 = y + d / 2;
  path.moveTo(x0 + r, y0); path.lineTo(x1 - r, y0); path.quadraticCurveTo(x1, y0, x1, y0 + r); path.lineTo(x1, y1 - r); path.quadraticCurveTo(x1, y1, x1 - r, y1);
  path.lineTo(x0 + r, y1); path.quadraticCurveTo(x0, y1, x0, y1 - r); path.lineTo(x0, y0 + r); path.quadraticCurveTo(x0, y0, x0 + r, y0);
  return path;
}

export interface Hole { x: number; z: number; w: number; d: number; r: number }

export class Kit {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(m: THREE.Material, g: THREE.BufferGeometry) {
    const flat = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(flat.attributes)) if (!['position', 'normal', 'uv'].includes(k)) flat.deleteAttribute(k);
    inchUV(flat);
    const list = this.parts.get(m);
    if (list) list.push(flat); else this.parts.set(m, [flat]);
    return this;
  }

  /** x and z are the middle and y is the bottom, for this and everything below. */
  box(m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) {
    return this.add(m, new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z));
  }
  soft(m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, r = 1.5, tilt = 0) {
    const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01));
    if (tilt) g.rotateX(tilt);
    return this.add(m, g.translate(x, y + h / 2, z));
  }
  /** Straight up, wider or narrower at the bottom. */
  post(m: THREE.Material, top: number, bottom: number, h: number, x: number, y: number, z: number, sides = 20) {
    return this.add(m, new THREE.CylinderGeometry(top, bottom, h, sides).translate(x, y + h / 2, z));
  }
  /** Between two points. */
  rod(m: THREE.Material, r: number, a: [number, number, number], b: [number, number, number], r2 = r) {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), along = to.clone().sub(from);
    const g = new THREE.CylinderGeometry(r2, r, along.length(), 12);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.clone().normalize()));
    return this.add(m, g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2));
  }
  pipe(m: THREE.Material, r: number, points: [number, number, number][]) {
    return this.add(m, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 24, r, 10));
  }
  ball(m: THREE.Material, rx: number, ry: number, rz: number, x: number, y: number, z: number) {
    const g = new THREE.SphereGeometry(1, 24, 16).scale(rx, ry, rz);
    g.computeVertexNormals();
    return this.add(m, g.translate(x, y, z));
  }
  /** Turned on a lathe, from the bottom up, as radius and height. */
  turned(m: THREE.Material, profile: [number, number][], x: number, y: number, z: number, squash = 1) {
    const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), 32).scale(1, 1, squash);
    g.computeVertexNormals();
    return this.add(m, g.translate(x, y, z));
  }
  /** A flat slab with round corners and holes through it. */
  slab(m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.2, holes: Hole[] = []) {
    const s = roundRect(new THREE.Shape(), w, d, Math.max(0.01, r));
    for (const o of holes) s.holes.push(roundRect(new THREE.Path(), o.w, o.d, o.r, o.x - x, o.z - z));
    return this.add(m, new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 8 }).rotateX(Math.PI / 2).translate(x, y + h, z));
  }
  /** A flat panel standing against a wall, with round corners. z is its back. */
  slabUp(m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.2) {
    return this.add(m, new THREE.ExtrudeGeometry(roundRect(new THREE.Shape(), w, h, r), { depth: d, bevelEnabled: false, curveSegments: 8 }).translate(x, y + h / 2, z));
  }
  /** The inside of a tub or sink, down from the rim. */
  bowl(m: THREE.Material, hole: Hole, rim: number, deep: number, taper = 0.8) {
    const ring = (k: number) => roundRect(new THREE.Path(), hole.w * k, hole.d * k, hole.r * k).getSpacedPoints(48);
    const steps = [[1, 0], [0.97, 0.35], [0.5 + taper / 2, 0.78], [taper, 0.95], [taper * 0.86, 1]].map(([k, y]) => ring(k).map((p) => new THREE.Vector3(hole.x + p.x, rim - deep * y, hole.z + p.y)));
    const pos: number[] = [], tri = (...v: THREE.Vector3[]) => v.forEach((p) => pos.push(p.x, p.y, p.z));
    for (let i = 0; i + 1 < steps.length; i++) for (let j = 0; j + 1 < steps[i].length; j++) {
      const [a, b, c, d] = [steps[i][j], steps[i][j + 1], steps[i + 1][j], steps[i + 1][j + 1]];
      tri(a, b, c); tri(b, d, c);
    }
    const last = steps[steps.length - 1], mid = new THREE.Vector3(hole.x, rim - deep, hole.z);
    for (let j = 0; j + 1 < last.length; j++) tri(last[j], last[j + 1], mid);
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return this.add(m, g);
  }

  build(shadows = true): THREE.Group {
    const out = new THREE.Group();
    for (const [m, list] of this.parts) {
      const mesh = new THREE.Mesh(list.length > 1 ? mergeGeometries(list) : list[0], m), clear = (m as THREE.MeshStandardMaterial).transparent;
      mesh.castShadow = shadows && !clear;
      mesh.receiveShadow = !clear;
      if (clear) { mesh.renderOrder = 2; mesh.layers.set(CLEAR); }
      // The bulb is inside, so its shade doesn't block it.
      if (m.userData.lamp) mesh.castShadow = false;
      out.add(mesh);
      if (list.length > 1) list.forEach((g) => g.dispose());
    }
    this.parts.clear();
    return out;
  }
}

/** Free what a model used. Materials are shared, so they stay, and so do the shapes of models from a file. */
export function discard(o: THREE.Object3D) {
  o.removeFromParent();
  for (const m of (o.userData.cut as Map<THREE.Material, THREE.Material> | undefined)?.values() ?? []) m.dispose();
  o.traverse((c) => { if ((c instanceof THREE.Mesh || c instanceof THREE.LineSegments) && !c.userData.shared) c.geometry.dispose(); });
}
