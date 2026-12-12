import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { metered } from '../model/exposure';
import { room, TONE } from './shade';

/** Takes the picture: finds where things are close together, draws the scene, and measures how bright it came out. */

/** Things that are see-through, the sky, and lines drawn over the picture. They are left out when looking for corners. */
export const CLEAR = 1;
/** Things that are only there to be pointed at. What you see in their place is drawn all at once. */
export const POINT = 2;
/** What the house is seen with: things get smaller farther away, or in the isometric view they don't. */
export type Eye = THREE.PerspectiveCamera | THREE.OrthographicCamera;
/** In the isometric view, how many inches back the camera is from what it looks at. */
export const BACK = 3000;

const FLAT = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, defines: Record<string, string | number> = {}) =>
  new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: FLAT, fragmentShader, defines, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending }));
const W = 32, H = 18;

export class Lens {
  /** Stops brighter than it really is. */
  stops = 2;
  /** Draws every color as it is, with no light on it. */
  even = false;
  private size = new THREE.Vector2();
  private full = new THREE.Vector2(1, 1);
  private part = 0;
  private picture: THREE.WebGLRenderTarget;
  private shape: THREE.WebGLRenderTarget;
  private near: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private small: THREE.WebGLRenderTarget;
  private facing = new THREE.MeshNormalMaterial();
  private hollow = new THREE.MeshBasicMaterial({ colorWrite: false });
  private look = { tNormal: { value: null as THREE.Texture | null }, tDepth: { value: null as THREE.Texture | null }, uSize: { value: new THREE.Vector2() }, uLens: { value: new THREE.Vector4() }, uFlat: room.uFlat };
  private find: FullScreenQuad;
  private soften: FullScreenQuad;
  private finish: FullScreenQuad;
  private measure: FullScreenQuad;
  private busy = false;

  constructor(private renderer: THREE.WebGLRenderer, quick: boolean) {
    const half = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.picture = new THREE.WebGLRenderTarget(1, 1, { ...half, samples: 4, stencilBuffer: true, resolveDepthBuffer: false, resolveStencilBuffer: false, colorSpace: THREE.LinearSRGBColorSpace });
    // Colors go through the camera's curve as they are drawn, so edges against a bright window stay smooth.
    (this.picture as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
    this.shape = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    const pair = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    this.near = [pair(), pair()];
    this.small = new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    this.look.tNormal.value = this.shape.texture; this.look.tDepth.value = this.shape.depthTexture;

    // How much of the space above each spot is open, from the highest thing on either side of it in a few directions.
    this.find = pass(this.look, `#include <common>
uniform sampler2D tNormal, tDepth; uniform vec2 uSize; uniform vec4 uLens; uniform float uFlat;
varying vec2 vUv;
// With nothing smaller for being farther away, depths are counted from what the camera looks at, which keeps them exact.
float deep(vec2 uv) { if (uFlat > 0.0) return uLens.z + textureLod(tDepth, uv, 0.0).r * (uLens.w - uLens.z) - uFlat; return uLens.z * uLens.w / (uLens.w - textureLod(tDepth, uv, 0.0).r * (uLens.w - uLens.z)); }
vec3 spot(vec2 uv) { float z = deep(uv); return vec3((uv * 2.0 - 1.0) * uLens.xy * (uFlat > 0.0 ? 1.0 : z), -z); }
void main() {
  vec3 p = spot(vUv), n = normalize(texture2D(tNormal, vUv).xyz * 2.0 - 1.0), v = uFlat > 0.0 ? vec3(0.0, 0.0, 1.0) : normalize(-p);
  float z = -p.z, by = uFlat > 0.0 ? 1.0 : z;
  if (z > 1600.0 || (uFlat > 0.0 && uLens.y > 700.0)) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
  p += n * by * (uFlat > 0.0 ? uLens.y / uSize.y : 0.002);
  // Up to this many inches away, and never more than a third of the picture.
  float wide = min(RADIUS / (by * uLens.y * 2.0), 0.35), seen = 0.0;
  vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), jump = (mod(cell.x * 5.0 + cell.y * 3.0, 16.0) + 0.5) / 16.0;
  for (int s = 0; s < SLICES; s ++) {
    float a = (float(s) + turn) / float(SLICES) * PI;
    vec2 d = vec2(cos(a), sin(a)), step_ = d * vec2(uSize.y / uSize.x, 1.0) * wide;
    vec3 dir = vec3(d, 0.0), ortho = dir - dot(dir, v) * v, axis = normalize(cross(ortho, v)), pn = n - axis * dot(n, axis);
    float len = max(1e-4, length(pn)), c = clamp(dot(pn, v) / len, -1.0, 1.0), g = sign(dot(ortho, pn)) * acos(c);
    float lo0 = cos(g + PI_HALF), lo1 = cos(g - PI_HALF), h0 = lo0, h1 = lo1;
    for (int k = 0; k < STEPS; k ++) {
      float t = (float(k) + jump) / float(STEPS); t = t * t + 1.5 / (uSize.y * wide);
      vec3 q0 = spot(vUv + step_ * t) - p, q1 = spot(vUv - step_ * t) - p;
      float l0 = length(q0), l1 = length(q1);
      h0 = max(h0, mix(lo0, dot(q0 / l0, v), clamp(1.6 - 1.6 * l0 / RADIUS, 0.0, 1.0)));
      h1 = max(h1, mix(lo1, dot(q1 / l1, v), clamp(1.6 - 1.6 * l1 / RADIUS, 0.0, 1.0)));
    }
    float b0 = -acos(clamp(h1, -1.0, 1.0)), b1 = acos(clamp(h0, -1.0, 1.0));
    seen += len * ((c + 2.0 * b0 * sin(g) - cos(2.0 * b0 - g)) + (c + 2.0 * b1 * sin(g) - cos(2.0 * b1 - g))) * 0.25;
  }
  gl_FragColor = vec4(clamp(seen / float(SLICES), 0.03, 1.0), z, 0.0, 1.0);
}`, { RADIUS: '26.0', SLICES: quick ? 2 : 3, STEPS: quick ? 4 : 6 });
    this.soften = pass({ tAo: { value: null }, uBy: { value: new THREE.Vector2() }, uFlat: room.uFlat }, `uniform sampler2D tAo; uniform vec2 uBy; uniform float uFlat; varying vec2 vUv;
void main() {
  vec2 mid = texture2D(tAo, vUv).rg, a = texture2D(tAo, vUv - uBy).rg, b = texture2D(tAo, vUv + uBy).rg;
  float sum = mid.r, all = 1.0;
  // The slope of what is here, so a floor that runs away from you still counts as one thing.
  float slope = abs(a.g - mid.g) < abs(b.g - mid.g) ? mid.g - a.g : b.g - mid.g;
  for (int i = -3; i <= 3; i ++) {
    if (i == 0) continue;
    vec2 s = texture2D(tAo, vUv + uBy * float(i)).rg;
    float w = exp(-float(i * i) / 7.0) * max(0.0, 1.0 - abs(s.g - mid.g - slope * float(i)) / (uFlat > 0.0 ? 1.0 + abs(mid.g) * 0.001 : mid.g * 0.004 + 0.15));
    sum += s.r * w; all += w;
  }
  gl_FragColor = vec4(sum / all, mid.g, 0.0, 1.0);
}`);
    this.finish = pass({ tPicture: { value: this.picture.texture } }, `#include <common>
uniform sampler2D tPicture; varying vec2 vUv;
void main() {
  gl_FragColor = vec4(texture2D(tPicture, vUv).rgb, 1.0);
  #include <colorspace_fragment>
  // A little grain, so a smooth wall has no bands in it.
  gl_FragColor.rgb += (rand(gl_FragCoord.xy) + rand(gl_FragCoord.xy + 17.0) - 1.0) / 255.0;
}`);
    this.measure = pass({ tPicture: { value: this.picture.texture } }, `${TONE}
uniform sampler2D tPicture; varying vec2 vUv;
void main() {
  float sum = 0.0, n = 0.0;
  for (int i = 0; i < 16; i ++) {
    vec3 c = texture2D(tPicture, vUv + (vec2(i & 3, i >> 2) / 4.0 - 0.375) / vec2(${W}.0, ${H}.0)).rgb;
    n += 1.0;
    float peak = max(c.r, max(c.g, c.b));
    sum += log2(max(1e-5, dot(c, vec3(0.2126, 0.7152, 0.0722)) * unbend(min(peak, 0.9999)) / max(peak, 1e-5)));
  }
  gl_FragColor = vec4(n > 0.0 ? (sum / n + 18.0) / 25.0 : 0.0, 0.0, 0.0, 1.0);
}`);
  }

  /** Pixels, not inches. */
  resize(w: number, h: number) { this.full.set(w, h); this.part = 0; this.share = 1; }

  /** The share of the pixels across that get drawn. The picture is stretched to fill the rest. */
  set share(part: number) {
    if (part === this.part) return;
    this.part = part;
    const w = Math.max(1, Math.round(this.full.x * part)), h = Math.max(1, Math.round(this.full.y * part));
    this.picture.setSize(w, h);
    const x = Math.ceil(w / 2), y = Math.ceil(h / 2);
    this.shape.setSize(x, y); for (const t of this.near) t.setSize(x, y);
    this.size.set(x, y); this.look.uSize.value.set(x, y); room.uScreen.value.set(w, h);
  }

  get share() { return this.part; }

  private newest = 0;
  /** Get every material ready on the side, all at once, so the page never freezes for it. Gives back something to wait for if any of them are new. */
  prepare(scene: THREE.Scene, camera: Eye): Promise<unknown> | undefined {
    const r = this.renderer;
    r.setRenderTarget(this.picture);
    camera.layers.enable(CLEAR);
    const done = r.compileAsync(scene, camera), newest = Math.max(0, ...r.info.programs!.map((p) => (p as unknown as { id: number }).id));
    r.setRenderTarget(null);
    if (newest <= this.newest) return undefined;
    this.newest = newest;
    return done;
  }

  draw(scene: THREE.Scene, camera: Eye) {
    const { renderer: r, near } = this;
    room.uAoSize.value.set(0, 0);
    room.uFlat.value = camera instanceof THREE.OrthographicCamera ? BACK : 0;
    if (!this.even) {
      if (camera instanceof THREE.OrthographicCamera) this.look.uLens.value.set(camera.right, camera.top, camera.near, camera.far);
      else { const tall = Math.tan((camera.fov * Math.PI) / 360); this.look.uLens.value.set(tall * camera.aspect, tall, camera.near, camera.far); }
      camera.layers.set(0);
      scene.overrideMaterial = this.facing;
      r.setRenderTarget(this.shape); r.render(scene, camera);
      scene.overrideMaterial = null;
      r.setRenderTarget(near[0]); this.find.render(r);
      const { uniforms: u } = this.soften.material as THREE.ShaderMaterial;
      u.tAo.value = near[0].texture; u.uBy.value.set(1 / this.size.x, 0); r.setRenderTarget(near[1]); this.soften.render(r);
      u.tAo.value = near[1].texture; u.uBy.value.set(0, 1 / this.size.y); r.setRenderTarget(near[0]); this.soften.render(r);
      room.uAo.value = near[0].texture; room.uAoSize.value.copy(this.size);
    }
    // First only how far away everything is, so nothing that is hidden gets lit.
    r.setRenderTarget(this.picture);
    camera.layers.set(0);
    scene.overrideMaterial = this.hollow; r.render(scene, camera); scene.overrideMaterial = null;
    r.autoClear = false;
    camera.layers.enable(CLEAR);
    r.toneMappingExposure = this.even ? -1 : 2 ** this.stops;
    r.render(scene, camera);
    r.autoClear = true;
    r.setRenderTarget(null); this.finish.render(r);
  }

  private read(raw: Uint8Array, by: number) { return metered(Float32Array.from({ length: W * H }, (_, i) => (raw[i * 4] ? (raw[i * 4] / 255) * 25 - 18 - by : NaN)), W, H); }

  private shrink() { const r = this.renderer; r.setRenderTarget(this.small); this.measure.render(r); r.setRenderTarget(null); }

  /** The right number of stops for the last picture, now. */
  meterNow(): number {
    const raw = new Uint8Array(W * H * 4);
    this.shrink(); this.renderer.readRenderTargetPixels(this.small, 0, 0, W, H, raw);
    return this.read(raw, this.stops);
  }

  /** The same, without holding up the next picture. */
  meter(then: (stops: number) => void) {
    if (this.busy || this.even) return;
    this.busy = true;
    const raw = new Uint8Array(W * H * 4), by = this.stops;
    this.shrink();
    void this.renderer.readRenderTargetPixelsAsync(this.small, 0, 0, W, H, raw).then(() => then(this.read(raw, by)), () => { /* try again with the next picture */ }).finally(() => { this.busy = false; });
  }

  dispose() {
    for (const t of [this.picture, this.shape, ...this.near, this.small]) t.dispose();
    for (const q of [this.find, this.soften, this.finish, this.measure]) { q.material.dispose(); q.dispose(); }
    this.facing.dispose(); this.hollow.dispose();
  }
}
