import * as THREE from 'three';

/** How bright and what color daylight is, for any height of the sun. */

/** From night to full day. `fill` is the light that comes from everywhere, as a share of midday. */
const STOPS: { up: number; fill: number; top: string; low: string; sky: string; ground: string }[] = [
  { up: -14, fill: 0.36, top: 'hsl(224, 46%, 9%)', low: 'hsl(220, 34%, 17%)', sky: 'hsl(220, 60%, 86%)', ground: 'hsl(224, 26%, 80%)' },
  { up: -6, fill: 0.46, top: 'hsl(221, 46%, 24%)', low: 'hsl(250, 22%, 46%)', sky: 'hsl(222, 60%, 88%)', ground: 'hsl(250, 18%, 84%)' },
  { up: 0, fill: 0.66, top: 'hsl(215, 40%, 46%)', low: 'hsl(24, 62%, 74%)', sky: 'hsl(215, 50%, 92%)', ground: 'hsl(28, 46%, 88%)' },
  { up: 8, fill: 0.84, top: 'hsl(210, 52%, 58%)', low: 'hsl(36, 58%, 84%)', sky: 'hsl(208, 50%, 95%)', ground: 'hsl(36, 36%, 91%)' },
  { up: 24, fill: 1, top: 'hsl(208, 62%, 62%)', low: 'hsl(200, 40%, 88%)', sky: 'hsl(205, 50%, 97%)', ground: 'hsl(40, 22%, 93%)' },
];
const COLORS = ['top', 'low', 'sky', 'ground'] as const;
const PARSED = STOPS.map((s) => Object.fromEntries(COLORS.map((k) => [k, new THREE.Color(s[k])])) as Record<(typeof COLORS)[number], THREE.Color>);

export interface Daylight { fill: number; top: THREE.Color; low: THREE.Color; sky: THREE.Color; ground: THREE.Color; /** The sun itself, against what it is on a clear afternoon. */ sun: number; warm: THREE.Color }

const WHITE = new THREE.Color('hsl(40, 100%, 94%)');

export function lightAt(up: number): Daylight {
  let i = STOPS.findIndex((s) => s.up > up);
  if (i < 0) i = STOPS.length - 1;
  i = Math.max(1, i);
  const a = STOPS[i - 1], b = STOPS[i], t = THREE.MathUtils.clamp((up - a.up) / (b.up - a.up), 0, 1), mix = (k: (typeof COLORS)[number]) => PARSED[i - 1][k].clone().lerp(PARSED[i][k], t);
  // How much more air the light comes through than on a clear afternoon. It takes out blue first.
  const h = Math.max(0, up), air = Math.max(-0.5, 1 / (Math.sin((h * Math.PI) / 180) + 0.50572 * (h + 6.07995) ** -1.6364) - 1.5);
  const warm = new THREE.Color(WHITE.r * Math.exp(-0.012 * air), WHITE.g * Math.exp(-0.06 * air), WHITE.b * Math.exp(-0.15 * air));
  return { fill: a.fill + (b.fill - a.fill) * t, top: mix('top'), low: mix('low'), sky: mix('sky'), ground: mix('ground'), sun: Math.exp(-0.07 * air) * THREE.MathUtils.smoothstep(up, -0.8, 2.5), warm };
}

/** The sky all the way around, with the sun in it. */
export class Sky {
  private at = { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, warm: { value: new THREE.Color() }, toward: { value: new THREE.Vector3(0, 1, 0) }, disc: { value: 1 } };
  readonly mesh = new THREE.Mesh(new THREE.SphereGeometry(6000, 24, 16), new THREE.ShaderMaterial({
    uniforms: this.at, side: THREE.BackSide, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec3 vAt;\nvoid main() { vec4 p = modelMatrix * vec4(position, 1.0); vAt = p.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform vec3 top, low, warm, toward;
uniform float disc;
varying vec3 vAt;
void main() {
  vec3 d = normalize(vAt);
  float c = max(dot(d, toward), 0.0), flat_ = 1.0 - clamp(toward.y * 2.2, 0.0, 1.0);
  vec3 sky = mix(low, top, pow(clamp(d.y / 0.55, 0.0, 1.0), 0.6));
  // Haze lights up around the sun, and more of it when the sun is low.
  float glow = 0.5 * pow(c, 220.0) + 0.22 * pow(c, 24.0) + 0.4 * flat_ * pow(c, 5.0) * (1.0 - clamp(d.y * 2.0, 0.0, 1.0));
  sky = mix(sky, warm, clamp(glow * disc, 0.0, 1.0));
  sky = mix(sky, mix(warm, vec3(1.0), 0.6), disc * smoothstep(0.99988, 0.99993, c));
  gl_FragColor = vec4(sky, 1.0);
  #include <colorspace_fragment>
}`,
  }));

  constructor() { this.mesh.raycast = () => {}; }

  set(l: Daylight, toward: THREE.Vector3, disc: boolean) {
    this.at.top.value.copy(l.top); this.at.low.value.copy(l.low);
    const m = Math.max(l.warm.r, l.warm.g, l.warm.b);
    this.at.warm.value.copy(l.warm).multiplyScalar(1 / m);
    this.at.toward.value.copy(toward);
    this.at.disc.value = disc ? THREE.MathUtils.smoothstep(toward.y, -0.16, 0.01) : 0;
  }
}
