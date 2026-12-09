import * as THREE from 'three';
import { blur, lightAtSpot, plan, powerOf, sees, solve, sunPatches, type Aim3, type Field, type Finish, type Plan, type Rgb, type Shell } from '../model/bounce';
import { inShape, shapeBox, type Box } from '../model/structure';
import type { House, Lookup } from '../model/types';
import { LAMPLIGHT } from './light';
import { NOW_CEILING, NOW_FLOOR, NOW_WALL } from './materials';
import { room } from './shade';

/** Light inside the house: how much there is of it in each spot, and the lamps near you. */

export interface Lamp { id: string; on: boolean; at: THREE.Vector3; color: THREE.Color; lumens: number; bulbs: THREE.MeshStandardMaterial[] }
interface Known { key: string; plan: Plan; field: Field }

/** What comes back off a color. Shade in the nap of a carpet or the bumps of a wall takes some of it, so it is paler and darker than the color itself. */
export const rgb = (color: string): Rgb => { const c = new THREE.Color(color), g = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722; return [c.r, c.g, c.b].map((v) => Math.min(0.76, v + (g - v) * 0.3)) as Rgb; };
const NONE: Rgb = [0, 0, 0], ONE: Rgb = [1, 1, 1];

/** Add one list of numbers onto another, or take it away. */
function plus(to: Float32Array, from: Float32Array, by = 1) { for (let i = 0; i < to.length; i++) to[i] += from[i] * by; }

export class Inside {
  /** Always the same number, so nothing has to be built again when you walk away from one. */
  readonly lights: THREE.PointLight[];
  private shell?: Shell;
  private lookup?: Lookup;
  private finish: Finish[] = [];
  plan?: Plan;
  /** Goes up each time the light changes. */
  version = 0;
  /** All the light in each square, with every lamp. */
  total = new Float32Array(0);
  private sky?: Field;
  private sun?: Field;
  private known = new Map<string, Known>();
  private lamps: Lamp[] = [];
  /** What the light was last added up from. */
  private mixed?: unknown[];
  private shown: (string | undefined)[];
  day = { out: ONE, toward: { x: 0, y: 0, z: 1 } as Aim3, sun: NONE };
  private job?: Generator<boolean, void>;
  /** Where you are, on the plan. */
  here = { x: 0, y: 0 };
  private field?: THREE.DataTexture;
  private mask?: THREE.DataTexture;

  constructor(count: number, size: number) {
    this.lights = Array.from({ length: count }, () => {
      const l = new THREE.PointLight(0xffffff, 0, 520, 2);
      l.castShadow = true;
      l.shadow.mapSize.setScalar(size); l.shadow.autoUpdate = false;
      l.shadow.camera.near = 2.5; l.shadow.normalBias = 0.4;
      // Inches across the part that lights up.
      l.shadow.radius = 4;
      return l;
    });
    this.shown = this.lights.map(() => undefined);
  }

  /** The house changed, or a door opened or shut. */
  setHouse(h: House, lookup: Lookup, roofs: Box[], skylights: Box[], open: (id: string) => number) {
    const now = new Map(h.openings.map((o) => [o.id, open(o.id)])), look = (id: string | null | undefined, today: string) => { const o = lookup(id); return rgb(o && !o.isNone ? o.swatch : today); };
    const was = this.shell, same = !!was && was.house.walls === h.walls && was.house.openings === h.openings && was.house.rooms === h.rooms && was.house.low === h.low && JSON.stringify(was.skylights) === JSON.stringify(skylights) && h.openings.every((o) => Math.abs(was.open(o.id) - now.get(o.id)!) < 0.02) && this.lookup === lookup;
    if (same) return;
    this.lookup = lookup;
    this.shell = { house: h, roofs, skylights, open: (id) => now.get(id) ?? 0 };
    this.finish = h.rooms.map((r) => ({ wall: look(r.cover.walls?.optionId, NOW_WALL.swatch), floor: look(r.cover.floor?.optionId, NOW_FLOOR[r.now].swatch), ceiling: look(r.cover.ceiling?.optionId, NOW_CEILING.swatch) }));
    this.job = this.all(true);
  }

  /** Light on an upright surface outside, and the sun or moon. */
  setDay(out: Rgb, toward: Aim3, sun: Rgb) {
    this.day = { out, toward, sun };
    if (!this.plan) return;
    this.sunlight(this.plan); this.mix();
  }

  setLamps(lamps: Lamp[]) {
    this.lamps = lamps; this.chosen = undefined;
    for (const l of lamps) for (const m of l.bulbs) m.emissiveIntensity = l.on ? (m.userData.lamp as number) * 4.5 : 0;
    this.lights.forEach((l, i) => { const lamp = lamps.find((q) => q.id === this.shown[i]); if (!lamp?.on) { this.shown[i] = undefined; l.intensity = 0; } else this.hang(l, lamp); });
    if (!this.plan || this.job) return;
    if (this.next()) this.job = this.all(false); else this.mix();
  }

  private keyOf(l: Lamp) { return [...l.at.toArray().map((v) => Math.round(v)), l.lumens, l.color.getHexString()].join(); }
  /** Lamplight, through whatever color the lamp is. */
  private colorOf(l: Lamp) { const c = l.color.clone(), most = Math.max(c.r, c.g, c.b), pale = Math.min(c.r, c.g, c.b) / most; return pale > 0.3 ? LAMPLIGHT.clone() : c.multiplyScalar(1 / most).lerp(LAMPLIGHT, 0.25); }

  private hang(l: THREE.PointLight, lamp: Lamp) {
    const c = this.colorOf(lamp), strong = powerOf(lamp.lumens) / (4 * Math.PI);
    if (!l.position.equals(lamp.at)) { l.position.copy(lamp.at); l.shadow.needsUpdate = true; }
    l.color.copy(c); l.intensity = strong;
  }

  /** Where the lamps were last chosen from. Seeing which lamps are in view takes a while, so it waits until you have gone a few inches. */
  private chosen?: { x: number; y: number };
  /** Give the nearest lamps that are on a light of their own. True when that changed. */
  choose(at: { x: number; y: number }): boolean {
    if (this.chosen && Math.hypot(at.x - this.chosen.x, at.y - this.chosen.y) < 6) return false;
    this.chosen = { x: at.x, y: at.y };
    const p = this.plan, on = this.lamps.filter((l) => l.on), far = (l: Lamp) => Math.hypot(l.at.x - at.x, l.at.z - at.y) * (p && sees(p, l.at.x, l.at.z, at.x, at.y) > 0.1 ? 0.5 : 1) * (this.shown.includes(l.id) ? 0.85 : 1);
    const best = on.length <= this.lights.length ? on : on.map((l) => ({ l, d: far(l) })).sort((a, b) => a.d - b.d).slice(0, this.lights.length).map((q) => q.l);
    const fresh = best.filter((l) => !this.shown.includes(l.id));
    if (!fresh.length && this.shown.every((id) => !id || best.some((l) => l.id === id))) return false;
    this.lights.forEach((l, i) => {
      if (best.some((b) => b.id === this.shown[i])) return;
      const next = fresh.shift();
      this.shown[i] = next?.id;
      if (next) { this.hang(l, next); l.shadow.needsUpdate = true; } else l.intensity = 0;
    });
    this.mix();
    return true;
  }

  /** The lamps that are on, as points of light. */
  points() { return this.lamps.filter((l) => l.on).map((l) => { const c = this.colorOf(l), k = powerOf(l.lumens) / (4 * Math.PI); return { at: l.at.toArray() as Rgb, light: [c.r * k, c.g * k, c.b * k] as Rgb, drawn: this.shown.includes(l.id) }; }); }

  cast() { for (const l of this.lights) if (l.intensity) l.shadow.needsUpdate = true; }

  /** Still working out where the light goes. */
  get busy() { return !!this.job; }

  /** Carries on for a few thousandths of a second, or until it is done. True when the light changed. */
  work(ms = Infinity): boolean {
    const until = performance.now() + ms;
    while (this.job) {
      const step = this.job.next();
      if (step.done) this.job = undefined;
      if (step.done || step.value) return true;
      if (performance.now() > until) break;
    }
    return false;
  }

  /** A lamp whose light isn't worked out yet, the nearest one first. */
  private next() { const far = (l: Lamp) => Math.hypot(l.at.x - this.here.x, l.at.z - this.here.y); return this.lamps.filter((l) => l.on && !this.ready(l)).sort((a, b) => far(a) - far(b))[0]; }
  private ready(l: Lamp) { const k = this.known.get(l.id); return k?.key === this.keyOf(l) && k.plan === this.plan; }

  /** Stops now and then, with true when there is something new to see. */
  private *all(moved: boolean): Generator<boolean, void> {
    if (moved || !this.plan) {
      const g = plan(this.shell!);
      let step = g.next();
      for (; !step.done; step = g.next()) yield false;
      const p = step.value, sky = solve(p, this.finish, { out: ONE, lamps: [], soft: [] });
      yield false;
      // Until a lamp's light is worked out again, it stays as it was, unless the house is another size now.
      if (this.plan?.nx !== p.nx || this.plan.ny !== p.ny) this.known.clear();
      this.plan = p; this.sky = sky; this.chosen = undefined;
      this.indoors(p); this.sunlight(p);
      yield false;
    }
    const p = this.plan!;
    for (let l = this.next(), done = 1; l; l = this.next(), done++) {
      const c = this.colorOf(l), power = powerOf(l.lumens);
      this.known.set(l.id, { key: this.keyOf(l), plan: p, field: solve(p, this.finish, { out: NONE, lamps: [{ x: l.at.x, y: l.at.z, z: l.at.y, power: [c.r * power, c.g * power, c.b * power] }], soft: [] }) });
      if (done % 4) yield false; else { this.mix(); yield true; }
    }
    this.mix();
  }

  private sunlight(p: Plan) { const soft = sunPatches(p, this.day.toward, this.day.sun); this.sun = soft.length ? solve(p, this.finish, { out: NONE, lamps: [], soft: soft.map((s) => this.lift(p, s)) }) : undefined; }
  /** What is left of a patch of sun after it lands on the floor. It all goes up and out, not into the floor. */
  private lift(p: Plan, s: { x: number; y: number; z: number; power: Rgb }) {
    const at = Math.floor((s.y - p.box.y0) / p.size) * p.nx + Math.floor((s.x - p.box.x0) / p.size), f = this.finish[p.room[at]], back = f ? (s.z < 3 ? f.floor : f.wall) : NONE;
    return { ...s, power: s.power.map((c, i) => c * back[i] * 2) as Rgb };
  }

  /** Add up the sky, the sun and every lamp that is on. */
  private mix() {
    const { plan: p, sky } = this;
    if (!p || !sky) return;
    // Moving a chair doesn't change the light, so it isn't added up again when nothing it is made of has changed.
    const from: unknown[] = [p, sky, this.sun, ...this.day.out, ...this.shown, ...this.lamps.flatMap((l) => [l.id, l.on && this.known.get(l.id)?.field])];
    if (this.mixed && this.mixed.length === from.length && this.mixed.every((v, i) => v === from[i])) return;
    this.mixed = from;
    const n = p.nx * p.ny;
    if (this.field?.image.width !== p.nx || this.field.image.height !== p.ny * 3) {
      this.field?.dispose();
      this.field = new THREE.DataTexture(new Uint16Array(n * 12), p.nx, p.ny * 3, THREE.RGBAFormat, THREE.HalfFloatType);
      this.field.minFilter = this.field.magFilter = THREE.LinearFilter;
      room.uField.value = this.field;
    }
    room.uFieldBox.value.set(p.box.x0, p.box.y0, p.box.x1 - p.box.x0, p.box.y1 - p.box.y0);
    const light = new Float32Array(n * 3), way = new Float32Array(n * 6), [r, g, b] = this.day.out;
    for (let i = 0; i < light.length; i += 3) { light[i] = sky.light[i] * r; light[i + 1] = sky.light[i + 1] * g; light[i + 2] = sky.light[i + 2] * b; }
    for (let i = 0; i < way.length; i += 3) { way[i] = sky.way[i] * r; way[i + 1] = sky.way[i + 1] * g; way[i + 2] = sky.way[i + 2] * b; }
    if (this.sun) { plus(light, this.sun.light); plus(way, this.sun.way); }
    this.daylight = light.slice();
    // Every lamp's light, all of it, is kept added up, since walking into another room only changes which few lamps are drawn on their own.
    const lamps = this.lampSum(p, n);
    plus(light, lamps.light); plus(way, lamps.way);
    for (const l of this.lamps) { const f = l.on && this.shown.includes(l.id) ? this.known.get(l.id)?.field : undefined; if (f) { plus(light, f.shown, -1); plus(way, f.shownWay, -1); } }
    // Even out the squares it was worked out in.
    blur(p, light, 3, 1.5); blur(p, way, 6, 1.5);
    this.total = light.slice(); this.version++;
    for (const l of this.lamps) { const f = l.on && this.shown.includes(l.id) ? this.known.get(l.id)?.field : undefined; if (f) for (let i = 0; i < light.length; i++) this.total[i] += f.shown[i]; }
    const out = this.field.image.data as Uint16Array, half = THREE.DataUtils.toHalfFloat, next = [1, -1, p.nx, -p.nx];
    for (let i = 0; i < n; i++) {
      // Just past an outside wall, carry on what is inside it, so nothing bleeds in.
      const from = p.room[i] >= 0 ? i : next.map((d) => i + d).find((q) => q >= 0 && q < n && p.room[q] >= 0) ?? i;
      // Night is never quite black once your eyes are used to it.
      for (let c = 0; c < 3; c++) { out[i * 4 + c] = half(light[from * 3 + c] + 0.0012); out[(n + i) * 4 + c] = half(way[from * 6 + c]); out[(n * 2 + i) * 4 + c] = half(way[from * 6 + 3 + c]); }
      out[i * 4 + 3] = half(p.cover[i]);
      out[(n + i) * 4 + 3] = half(p.room[from] < 0 ? 0 : p.zones[p.room[from]] + 1);
    }
    this.field.needsUpdate = true;
  }

  private summed?: { from: unknown[]; light: Float32Array; way: Float32Array };
  /** The light of every lamp that is on, as if none of them were drawn on its own. */
  private lampSum(p: Plan, n: number) {
    const from: unknown[] = [p, ...this.lamps.flatMap((l) => [l.id, l.on && this.known.get(l.id)?.field])], was = this.summed;
    if (was && was.from.length === from.length && was.from.every((v, i) => v === from[i])) return was;
    const light = new Float32Array(n * 3), way = new Float32Array(n * 6);
    for (const l of this.lamps) {
      const f = l.on ? this.known.get(l.id)?.field : undefined;
      if (f) { plus(light, f.light); plus(light, f.shown); plus(way, f.way); plus(way, f.shownWay); }
    }
    return (this.summed = { from, light, way });
  }

  /** The part of it that came from outside. */
  private daylight = new Float32Array(0);
  /** The color of the light around you, mostly as it was before it bounced off anything. A green floor makes a room greener, not the view out the window pinker. */
  at(x: number, y: number): Rgb {
    const p = this.plan, all = p && lightAtSpot(p, { light: this.total }, x, y), day = all && lightAtSpot(p, { light: this.daylight }, x, y), lum = (c: Rgb) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
    if (!all || !day) return this.day.out;
    const much = lum(all), from = lum(day), k = from / Math.max(1e-9, lum(this.day.out)), lamps = Math.max(0, much - from) / lum(LAMPLIGHT.toArray() as Rgb), lamp = LAMPLIGHT.toArray() as Rgb;
    return all.map((c, i) => c * 0.25 + (this.day.out[i] * k + lamp[i] * lamps) * 0.75) as Rgb;
  }

  /** A picture of which spots are indoors, and in which rooms, two inches at a time. */
  private indoors(p: Plan) {
    const rooms = p.shell.house.rooms.flatMap((r, i) => (r.shape.length && !r.sky ? [{ s: r.shape, zone: p.zones[i] + 1 }] : [])), all = shapeBox(rooms.flatMap((r) => r.s));
    if (!Number.isFinite(all.x0)) return;
    const x0 = all.x0 - 4, y0 = all.y0 - 4, w = Math.ceil((all.x1 - x0 + 4) / 2), d = Math.ceil((all.y1 - y0 + 4) / 2), data = new Uint8Array(w * d * 2);
    for (const { s, zone } of rooms) {
      const b = shapeBox(s);
      for (let j = Math.max(0, Math.floor((b.y0 - y0) / 2)); j <= Math.min(d - 1, (b.y1 - y0) / 2); j++) for (let i = Math.max(0, Math.floor((b.x0 - x0) / 2)); i <= Math.min(w - 1, (b.x1 - x0) / 2); i++) if (inShape(s, x0 + i * 2 + 1, y0 + j * 2 + 1)) { data[(j * w + i) * 2] = 255; data[(j * w + i) * 2 + 1] = zone; }
    }
    this.mask?.dispose();
    this.mask = new THREE.DataTexture(data, w, d, THREE.RGFormat);
    this.mask.unpackAlignment = 1; this.mask.minFilter = this.mask.magFilter = THREE.LinearFilter; this.mask.needsUpdate = true;
    room.uInside.value = this.mask; room.uInsideBox.value.set(x0, y0, w * 2, d * 2);
  }

  dispose() { this.field?.dispose(); this.mask?.dispose(); for (const l of this.lights) l.dispose(); }
}
