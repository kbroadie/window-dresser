import * as THREE from 'three';
import { NORTH } from '../data/house';
import { LAT, toSun } from '../model/sun';
import { CLEAR } from './lens';
import { room } from './shade';

/** How bright and what color daylight is, for any height of the sun. Light is in thousands of lux, and brightness in thousands of nits. */

/** The color of the sky overhead and at the horizon, and of the light it all adds up to. */
const STOPS: { up: number; top: string; low: string; sky: string }[] = [
  { up: -14, top: 'hsl(222, 30%, 38%)', low: 'hsl(220, 22%, 50%)', sky: 'hsl(220, 60%, 84%)' },
  { up: -6, top: 'hsl(219, 38%, 46%)', low: 'hsl(238, 18%, 64%)', sky: 'hsl(224, 60%, 86%)' },
  { up: 0, top: 'hsl(215, 46%, 50%)', low: 'hsl(24, 66%, 70%)', sky: 'hsl(215, 46%, 90%)' },
  { up: 8, top: 'hsl(211, 58%, 52%)', low: 'hsl(36, 50%, 80%)', sky: 'hsl(209, 48%, 92%)' },
  { up: 24, top: 'hsl(209, 64%, 52%)', low: 'hsl(204, 44%, 82%)', sky: 'hsl(206, 50%, 93%)' },
];
const COLORS = ['top', 'low', 'sky'] as const;
const PARSED = STOPS.map((s) => Object.fromEntries(COLORS.map((k) => [k, new THREE.Color(s[k])])) as Record<(typeof COLORS)[number], THREE.Color>);

/**
 * Light from the whole sky on flat ground, by the height of the sun. The night is about a hundred times brighter than it really is,
 * because your eyes get used to the dark and a screen doesn't.
 */
const SKY: [number, number][] = [[-18, 0.004], [-12, 0.005], [-8, 0.012], [-6, 0.03], [-4, 0.09], [-2, 0.25], [0, 0.7], [5, 3.2], [15, 7.5], [30, 11], [60, 15], [90, 16]];
export function skyAt(up: number): number {
  const i = SKY.findIndex(([a]) => a > up);
  if (i <= 0) return SKY[i < 0 ? SKY.length - 1 : 0][1];
  const [a, x] = SKY[i - 1], [b, y] = SKY[i];
  return x * (y / x) ** ((up - a) / (b - a));
}

const luma = (c: THREE.Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
/** The same color, this bright. */
const scaled = (c: THREE.Color, to: number) => c.clone().multiplyScalar(to / luma(c));

export interface Daylight {
  /** Light on flat ground from the sky, and on a surface that faces the sun. */
  sky: THREE.Color; sun: THREE.Color;
  /** How bright the sky is overhead and at the horizon. */
  top: THREE.Color; low: THREE.Color;
}

const WHITE = new THREE.Color('hsl(40, 100%, 94%)');

export function lightAt(up: number): Daylight {
  let i = STOPS.findIndex((s) => s.up > up);
  if (i < 0) i = STOPS.length - 1;
  i = Math.max(1, i);
  const a = STOPS[i - 1], b = STOPS[i], t = THREE.MathUtils.clamp((up - a.up) / (b.up - a.up), 0, 1), mix = (k: (typeof COLORS)[number]) => PARSED[i - 1][k].clone().lerp(PARSED[i][k], t);
  // How much more air the light comes through than from straight up. It takes out blue first.
  const h = Math.max(0, up), air = 1 / (Math.sin((h * Math.PI) / 180) + 0.50572 * (h + 6.07995) ** -1.6364), more = Math.max(-0.5, air - 1.5);
  const warm = new THREE.Color(WHITE.r * Math.exp(-0.012 * more), WHITE.g * Math.exp(-0.06 * more), WHITE.b * Math.exp(-0.15 * more));
  const sky = skyAt(up), mean = sky / Math.PI;
  return { sky: scaled(mix('sky'), sky), sun: scaled(warm, 127 * Math.exp(-0.21 * air) * THREE.MathUtils.smoothstep(up, -0.8, 1.2)), top: scaled(mix('top'), mean * 0.72), low: scaled(mix('low'), mean * 1.5) };
}

const MOON = new THREE.Color('hsl(214, 60%, 84%)');
/** Moonlight on a surface that faces the moon, brightened as much as the rest of the night. */
export const moonlight = (sunUp: number, moonUp: number, lit: number) => scaled(MOON, Math.max(1e-6, 0.03 * lit ** 1.5 * (1 - THREE.MathUtils.smoothstep(sunUp, -10, -4)) * THREE.MathUtils.smoothstep(moonUp, 0, 10)));

/** What lamps give off, next to daylight. */
export const LAMPLIGHT = scaled(new THREE.Color('hsl(31, 100%, 84%)'), 1);

/** Toward the celestial pole, which the moon's own north is always close to. */
const POLE = toSun({ azimuth: 0, altitude: LAT }, NORTH);

/** The sky all the way around, with the sun and moon in it. They are drawn three times as big as they look outside, so you can see the phase. */
export class Sky {
  private at = { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, warm: { value: new THREE.Color() }, toward: { value: new THREE.Vector3(0, 1, 0) }, disc: { value: 1 }, moon: { value: new THREE.Vector3(0, -1, 0) }, pole: { value: new THREE.Vector3(POLE.x, POLE.z, POLE.y) }, dark: { value: 0 }, moonUp: { value: 0 } };
  readonly mesh = new THREE.Mesh(new THREE.SphereGeometry(6000, 24, 16), new THREE.ShaderMaterial({
    uniforms: { ...this.at, uWhite: room.uWhite }, defines: { RADIUS: '0.0142' }, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vAt;\nvoid main() { vec4 p = modelMatrix * vec4(position, 1.0); vAt = p.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `uniform vec3 uWhite, top, low, warm, toward, moon, pole;
uniform float disc, dark, moonUp;
varying vec3 vAt;
float spot(vec2 p, vec2 at, vec2 size) { vec2 q = (p - at) / size; return exp(-dot(q, q)); }
void main() {
  vec3 d = normalize(vAt);
  float c = max(dot(d, toward), 0.0), flat_ = 1.0 - clamp(toward.y * 2.2, 0.0, 1.0);
  vec3 sky = mix(low, top, pow(clamp(d.y / 0.55, 0.0, 1.0), 0.6));
  // Haze lights up around the sun, and more of it when the sun is low.
  float glow = 0.5 * pow(c, 220.0) + 0.22 * pow(c, 24.0) + 0.4 * flat_ * pow(c, 5.0) * (1.0 - clamp(d.y * 2.0, 0.0, 1.0));
  sky += warm * glow * disc;
  sky += warm * 900.0 * disc * smoothstep(0.99988, 0.99993, c);
  float m = dot(d, moon);
  if (moonUp > 0.0 && m > 0.0) {
    // Moonlight in the air around it.
    float full = 0.5 - 0.5 * dot(toward, moon);
    sky += vec3(0.5, 0.62, 0.85) * 0.02 * dark * moonUp * full * full * (0.16 * pow(m, 1200.0) + 0.07 * pow(m, 90.0));
    // The near side of a ball, lit from wherever the sun is.
    vec3 p = (d - moon * m) / RADIUS;
    float r = dot(p, p);
    if (r < 1.0) {
      vec3 n = p - moon * sqrt(1.0 - r), east = normalize(cross(moon, pole)), north = cross(east, moon);
      vec2 q = vec2(dot(p, east), dot(p, north));
      float seas = spot(q, vec2(-0.35, 0.45), vec2(0.28, 0.24)) + spot(q, vec2(-0.6, 0.1), vec2(0.26, 0.42)) + spot(q, vec2(0.2, 0.42), vec2(0.2, 0.18)) + spot(q, vec2(0.42, 0.14), vec2(0.22, 0.18)) + spot(q, vec2(0.76, 0.3), vec2(0.1, 0.13)) + spot(q, vec2(0.6, -0.12), vec2(0.17, 0.2)) + spot(q, vec2(-0.22, -0.32), vec2(0.24, 0.18));
      float sun = smoothstep(-0.02, 0.22, dot(n, toward)), edge = 1.0 - smoothstep(0.9, 1.0, r);
      vec3 rock = mix(vec3(0.9, 0.89, 0.84), vec3(0.5, 0.52, 0.56), clamp(seas, 0.0, 1.0) * 0.75);
      // By day it is only a little brighter than the sky in front of it.
      sky += rock * (0.016 + 0.75 * low.g) * sun * edge * moonUp;
      sky += vec3(0.012, 0.015, 0.02) * 0.012 * (1.0 - sun) * edge * dark * moonUp;
    }
  }
  gl_FragColor = vec4(sky * uWhite, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  }));

  constructor() { this.mesh.raycast = () => {}; this.mesh.layers.set(CLEAR); }

  set(l: Daylight, toward: THREE.Vector3, moon: THREE.Vector3, disc: boolean) {
    // Lit evenly, there is no camera to turn the sky down.
    const k = disc ? 1 : 0.09;
    this.at.top.value.copy(l.top).multiplyScalar(k); this.at.low.value.copy(l.low).multiplyScalar(k);
    this.at.warm.value.copy(l.sun).multiplyScalar(0.16).add(l.low);
    this.at.toward.value.copy(toward);
    this.at.moon.value.copy(moon);
    this.at.moonUp.value = disc ? THREE.MathUtils.smoothstep(moon.y, -0.03, 0.02) : 0;
    this.at.dark.value = 1 - THREE.MathUtils.smoothstep(toward.y, -0.14, 0.02);
    this.at.disc.value = disc ? THREE.MathUtils.smoothstep(toward.y, -0.16, 0.01) : 0;
  }
}
