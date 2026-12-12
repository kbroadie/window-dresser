import * as THREE from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { CLEAR } from './lens';

/** Outlines around what you point at and pick, drawn so the finish itself keeps its own color. */

export type Mark = 'hover' | 'pick' | 'good' | 'bad';
const LOOK: Record<Mark, { color: string; fill: number; width: number }> = {
  // What you point at is only outlined, so its finish shows as it is.
  hover: { color: 'hsl(0, 0%, 100%)', fill: 0, width: 1 },
  pick: { color: 'hsl(42, 95%, 58%)', fill: 0, width: 1.5 },
  good: { color: 'hsl(150, 85%, 45%)', fill: 0.16, width: 1.5 },
  bad: { color: 'hsl(6, 95%, 55%)', fill: 0.4, width: 1.5 },
};
const AROUND = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)] as const);

export class Marks {
  private shown: THREE.Object3D[] = [];
  private fills = new Map<Mark, THREE.Material>();
  private rings = new Map<string, THREE.Material[]>();
  private lines = new Map<Mark, LineMaterial>();
  private edges = new WeakMap<THREE.BufferGeometry, LineSegmentsGeometry>();
  private size = { value: new THREE.Vector2(1, 1) };

  resize(w: number, h: number) { this.size.value.set(w, h); for (const m of this.lines.values()) m.resolution.set(w, h); }
  get any() { return this.shown.length > 0; }
  clear() { for (const m of this.shown) m.removeFromParent(); this.shown = []; }

  private put(on: THREE.Object3D, m: THREE.Object3D, order: number) { m.raycast = () => {}; m.renderOrder = order; m.layers.set(CLEAR); on.add(m); this.shown.push(m); }

  /** A line around the whole shape of a thing, with none inside it. */
  around(node: THREE.Object3D, how: Mark, inWall = false) {
    for (const m of this.meshes(node)) {
      this.put(m, new THREE.Mesh(m.geometry, inWall ? this.ring(how, true)[8] : this.fill(how)), 4);
      for (const ring of this.ring(how, inWall).slice(0, 8)) this.put(m, new THREE.Mesh(m.geometry, ring), 5);
    }
  }

  /** A line along the edges of a wall, floor or ceiling. */
  edge(node: THREE.Object3D, how: Mark) {
    for (const m of this.meshes(node)) {
      if (LOOK[how].fill) this.put(m, new THREE.Mesh(m.geometry, this.fill(how)), 4);
      // A floor is made of many pieces and brings the line around all of them.
      const edge = m.userData.edge as THREE.BufferGeometry | undefined, key = edge ?? m.geometry;
      let g = this.edges.get(key);
      if (!g) this.edges.set(key, g = new LineSegmentsGeometry().fromEdgesGeometry((edge ?? new THREE.EdgesGeometry(m.geometry, 32)) as THREE.EdgesGeometry));
      const line = new LineSegments2(g, this.line(how));
      line.frustumCulled = false;
      this.put(m, line, 5);
    }
  }

  private meshes(node: THREE.Object3D) { const all: THREE.Mesh[] = []; node.traverse((c) => { if (c instanceof THREE.Mesh && c.visible && !c.userData.unmarked && !this.shown.includes(c)) all.push(c); }); return all; }

  private fill(how: Mark) {
    let m = this.fills.get(how);
    if (!m) {
      const { color, fill } = LOOK[how];
      this.fills.set(how, m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: fill, colorWrite: fill > 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, side: THREE.DoubleSide, toneMapped: false, stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp }));
    }
    return m;
  }

  /** Frames sit back inside their wall, so their line is drawn a little nearer to you. */
  private ring(how: Mark, inWall: boolean) {
    const key = how + inWall;
    let all = this.rings.get(key);
    if (!all) {
      const { color, width, fill } = LOOK[how];
      // The ninth is the shape itself, which keeps the line off it.
      this.rings.set(key, all = [...AROUND, [0, 0]].map(([x, y], i) => new THREE.ShaderMaterial({
        uniforms: { opacity: { value: i === 8 ? fill : 1 }, color: { value: new THREE.Color(color) }, by: { value: new THREE.Vector2(x * width, y * width) }, size: this.size, pull: { value: inWall ? 7 : 0 } },
        vertexShader: 'uniform vec2 by; uniform vec2 size; uniform float pull; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); if (projectionMatrix[3][3] == 1.0) p.z += pull; else p.xyz *= 1.0 - min(0.9, pull / length(p.xyz)); gl_Position = projectionMatrix * p; gl_Position.xy += (by * 2.0 / size) * gl_Position.w; }',
        fragmentShader: 'uniform vec3 color; uniform float opacity; void main() { gl_FragColor = vec4(color, opacity); \n#include <colorspace_fragment>\n }',
        transparent: true, depthWrite: false, colorWrite: i !== 8 || fill > 0, side: THREE.DoubleSide, toneMapped: false, stencilWrite: true, stencilRef: 1, ...(i === 8 ? { stencilZPass: THREE.ReplaceStencilOp } : { stencilFunc: THREE.NotEqualStencilFunc }),
      })));
    }
    return all;
  }

  private line(how: Mark) {
    let m = this.lines.get(how);
    if (!m) {
      const { color, width } = LOOK[how];
      this.lines.set(how, m = new LineMaterial({ color, linewidth: width + 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40, toneMapped: false }));
      m.resolution.copy(this.size.value);
    }
    return m;
  }
}
