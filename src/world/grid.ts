import * as THREE from 'three';
import { CLEAR } from './lens';

/** Lines an inch apart with a stronger one each foot, on every floor and on the wall something is being hung on, to show where things land. */
export class Grid {
  private laid: THREE.Mesh[] = [];
  private hung?: THREE.Mesh;
  private on = false;
  private look = new THREE.ShaderMaterial({
    uniforms: { uAt: { value: new THREE.Vector3() }, uWide: { value: 1 } },
    vertexShader: 'attribute vec2 corner; varying vec3 vAt; varying vec2 vCorner; void main() { vAt = position; vCorner = corner; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // Each line is dark on one side and light on the other, so it shows on any floor. Lines too close together to tell apart fade out.
    fragmentShader: `varying vec3 vAt; varying vec2 vCorner; uniform vec3 uAt; uniform float uWide;
vec2 lines(vec2 p, float every, float strong) {
  vec2 q = p / every, w = max(fwidth(q) * uWide, 1e-6), d = (fract(q + 0.5) - 0.5) / w, seen = smoothstep(1.6, 4.6, 1.0 / w) * strong;
  vec2 dark = clamp(1.0 - abs(d), 0.0, 1.0) * seen, light = clamp(1.0 - abs(d - 1.0), 0.0, 1.0) * seen;
  return vec2(max(dark.x, dark.y), max(light.x, light.y));
}
void main() {
  vec3 n = abs(cross(dFdx(vAt), dFdy(vAt)));
  vec2 p = n.y > max(n.x, n.z) ? vAt.xz - mix(vCorner, uAt.xy, uAt.z) : vec2(n.z > n.x ? vAt.x - uAt.x : vAt.z - uAt.y, vAt.y);
  vec2 inch = lines(p, 1.0, 0.34), foot = lines(p, 12.0, 0.5), a = max(inch, foot);
  float all = max(a.x, a.y);
  if (all < 0.004) discard;
  gl_FragColor = vec4(a.x >= a.y ? vec3(0.004, 0.012, 0.014) : vec3(0.9), all);
  #include <colorspace_fragment>
}`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
  });

  private over(m: THREE.Mesh) {
    const g = new THREE.Mesh(m.geometry, this.look);
    g.raycast = () => {}; g.userData.unmarked = true; g.renderOrder = 3; g.visible = this.on;
    g.layers.set(CLEAR); m.add(g);
    return g;
  }

  /** The house was built again, so its floors are new. */
  lay(floors: THREE.Mesh[]) { for (const g of this.laid) g.removeFromParent(); this.hang(); this.laid = floors.map((m) => this.over(m)); }
  show(on: boolean) { this.on = on; for (const g of this.laid) g.visible = on; if (this.hung) this.hung.visible = on; }
  /** Count from here, as what is being moved does, or from the corner of each room. */
  from(at?: { x: number; y: number }) { this.look.uniforms.uAt.value.set(at?.x ?? 0, at?.y ?? 0, at ? 1 : 0); }
  /** The wall something is being hung on. */
  hang(wall?: THREE.Mesh) { if (this.hung?.parent === (wall ?? null)) return; this.hung?.removeFromParent(); this.hung = wall && this.over(wall); }
  resize(ratio: number) { this.look.uniforms.uWide.value = Math.max(1, ratio * 0.7); }
}
