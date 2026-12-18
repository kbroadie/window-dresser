import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { adapt } from '../model/exposure';
import { cutaway } from '../model/cutaway';
import { makeLookup } from '../model/lookup';
import { alongOf, elevOf, frontOf, middle, mountOf, roomOf, shapeOf, thingSize, thingSolid, undermountBowl } from '../model/things';
import { pace, paced, SIZES } from '../model/pace';
import { EYE, FIELD, upright } from '../model/legs';
import { walkSolids, walkTo, type Aim, type Measure } from '../model/place';
import { ceilingAt, faces, formatIn, inShape, isFlat, middleOf, roomAt, roofAt, shapeBox, wallBox, wallLine, type Solid } from '../model/structure';
import { NORTH, ROOFS } from '../data/house';
import { moonAt } from '../model/moon';
import { clockAt, moment, sunAt, toSun } from '../model/sun';
import type { Lit, V3 } from '../model/bake';
import type { Lookup, Option, Project, Target, Textures, Thing } from '../model/types';
import { FramingView } from './framing';
import { HouseView } from './house';
import { RoomCameraController } from '../controls/RoomCameraController';
import type { CameraMode, CameraPose } from '../controls/types';
import { Inside, rgb, type Lamp } from './inside';
import { Stored } from './stored';
import { BACK, CLEAR, Lens, POINT, type Eye } from './lens';
import { lightAt, moonlight, Sky, skyAt } from './light';
import { room, made } from './shade';
import { discard, type Hole } from './kit';
import { Grid } from './grid';
import { Marks, type Mark } from './marks';
import { Materials, pictured } from './materials';
import { Files, letIn } from './files';
import { buildThing, openTo, opensUp, showGrounding, type Well } from './models';
import { allCounterParts, partsIn, surfaceOf } from '../model/counters';
import { VENT_HOLE } from '../model/categories';
/** Rid of what is left over from working out where a counter is cut, so it isn't drawn again for nothing. */
const snapIn = (v: number) => Math.round(v * 1024) / 1024;

/** On foot at eye height, free in the air, or looking down from a corner with the roof off and nothing smaller for being farther away. */
export type View = 'walk' | 'orbit' | 'over';
const VIEW: Record<CameraMode, View> = { WALK: 'walk', ORBIT: 'orbit', ISO: 'over' }, MODE: Record<View, CameraMode> = { walk: 'WALK', orbit: 'ORBIT', over: 'ISO' };
/** The house is drawn in inches, and the camera counts in meters. */
const METER = 39.3701;
/** As far as the camera goes: the lot, and high enough to see all of it. */
const LOT = new THREE.Box3(new THREE.Vector3(-600, 0, -700), new THREE.Vector3(1500, 1700, 1100));
/** The isometric view shows from 18 inches each way from the middle to all of the lot. Below this much it is of one room. */
const HALF: [number, number] = [18, 900], ONE_ROOM = 230;
/** Looking down more steeply than this, walls hide next to nothing. */
const STEEP = (-74 * Math.PI) / 180;

/** The 3D view: what is drawn, where you are, and what you are pointing at. It knows nothing about tools or menus. */

export interface Pose { x: number; y: number; yaw: number; pitch: number; /** How high you are, in inches, when you aren't on foot. */ z?: number }
/** What is under a point on the screen. */
export interface Hit { target?: Target; aim: Aim }

export interface WorldEvents {
  room: (id: string) => void;
  moved: (p: Pose) => void;
  /** The view changed, so whatever follows the pointer should look again. */
  view: () => void;
  /** The first picture is up. */
  opened: () => void;
  /** Degrees clockwise the plan is turned on the screen. */
  turned: (deg: number) => void;
  /** Whether every lamp in the house is on. */
  lit?: (all: boolean) => void;
  /** You went up over the house, onto your feet or off them. */
  went?: (view: View) => void;
  /** How fast you fly changed, in meters a second. */
  sped?: (speed: number) => void;
  /** What is picked, to frame. */
  picked?: () => Target | null;
  /** Until the first picture is up, what has been done and what is being done, one step a line. */
  loading?: (steps: Step[]) => void;
}

/** A step of opening the house, for the loading screen. */
export interface Step { text: string; done: boolean }

const TAU = Math.PI * 2;
/** Lamps come on when there is less light than this outside, in thousands of lux. */
const DUSK = 1.2;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const near = (a: number, b: number) => a + ((((b - a) % TAU) + TAU * 1.5) % TAU) - Math.PI;


interface Built { thing: Thing; key: string; node: THREE.Group; /** The parts that light up. */ bulbs: THREE.MeshStandardMaterial[]; /** Whether it has doors or drawers that open. */ moves: boolean }

/** What is lit up in a lamp, as its own copy so it can be turned off. */
function bulbsOf(node: THREE.Group): THREE.MeshStandardMaterial[] {
  const own = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  node.traverse((c) => {
    if (!(c instanceof THREE.Mesh) || Array.isArray(c.material) || !c.material.userData.lamp) return;
    const was = c.material as THREE.MeshStandardMaterial, m = own.get(was) ?? was.clone();
    m.onBeforeCompile = was.onBeforeCompile; m.customProgramCacheKey = was.customProgramCacheKey;
    own.set(was, m); c.material = m;
  });
  return [...own.values()];
}

/** About how much light each kind of lamp gives, in lumens. */
const LUMENS: Record<string, number> = { ceilingLight: 1700, ceilingFan: 1700, sconce: 900, heatLamp: 600, floorLamp: 1100, tableLamp: 800 };
function lampOf(node: THREE.Group, shape: string, count: number) {
  const box = new THREE.Box3(), color = new THREE.Color();
  node.traverse((c) => { if (c instanceof THREE.Mesh && !Array.isArray(c.material) && c.material.userData.lamp) { box.expandByObject(c); color.copy(c.material.emissive); } });
  return { at: box.getCenter(new THREE.Vector3()), color, lumens: (LUMENS[shape] ?? 900) * count };
}

/** How much of the light that reaches the ground outside comes back up, over sand and concrete. */
const SAND = new THREE.Color().setRGB(0.35, 0.315, 0.27);

export class World {
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(62, 1, 1.5, 9000);
  /** The isometric view is drawn with this one, which goes wherever the other does. */
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 8000);
  private get seen(): Eye { return this.controls?.isFlat ? this.flat : this.camera; }
  private sun = new THREE.DirectionalLight();
  private lens: Lens;
  private inside: Inside;
  private stored: Stored;
  /** How far the exposure still has to go, in stops. */
  private wants = 2;
  /** Rooms whose lamps were turned on or off by hand. */
  private switched = new Map<string, boolean>();
  /** Lamps turned on or off by themselves, which their switch overrules. */
  private lampOn = new Map<string, boolean>();
  private sky = new Sky();
  /** Where the sun is, on a clock in Palm Springs, and whether it makes light and dark sides. */
  private lit = { at: clockAt(new Date()), shade: true };
  private mats: Materials;
  private files: Files;
  private house: HouseView;
  private framing!: FramingView;
  /** The finishes are off, to see how it is built. */
  private framed = false;
  private things = new Map<string, Built>();
  /** How far open each cabinet is, and how far it is going. */
  private ajarThings = new Map<string, { open: number; want: number }>();
  private thingGroup = new THREE.Group();
  private ray = new THREE.Raycaster();

  private project?: Project;
  private catalog?: Option[];
  private textures: Textures = {};
  lookup: Lookup = () => undefined;
  private solids: Solid[] = [];

  walk: Pose = { x: 150, y: 290, yaw: 0.9, pitch: -0.06 };
  readonly controls: RoomCameraController;
  private readonly wasAt = new THREE.Vector3();
  private readonly wasTurned = new THREE.Quaternion();
  private wasFov = 0;
  /** What else needs the mouse, so the camera stays put. */
  private busy = new Set<string>();
  /** Up over the ceilings, so they are off. */
  private high = false;
  private roomId = '';

  private eye = EYE.start;
  private field = FIELD.start;

  private frame = 0;
  private last = 0;
  private dirty = true;
  /** Only the light changed. Nothing is moving, so there is time for every pixel. */
  private dim = false;
  private pace = pace();
  /** When the first picture was drawn. Things are still loading right after it. */
  private began = 0;
  /** Seconds since the last picture that something moved in. */
  private rest = 1;
  private marks = new Marks();
  private grid = new Grid();
  private labels: HTMLDivElement;
  private lines: THREE.LineSegments;
  private measured: Measure[] = [];
  /** Handles to pull on what is picked, where they are in the house. */
  private gripEls: HTMLDivElement;
  private gripped: { key: string; at: [number, number, number] }[] = [];
  private still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private stopped = false;
  /** Nothing to fly from until there has been a first picture. */
  private drawn = false;
  /** Waiting for materials. What is on the screen stays there until then. */
  private waiting = false;
  /** How many materials there were at the last look, or -1 if one of them got a picture since. */
  private made = -1;

  constructor(private host: HTMLElement, private on: WorldEvents, pose?: Pose) {
    const phone = matchMedia('(pointer: coarse)').matches;
    this.renderer = new THREE.WebGLRenderer({ antialias: false, depth: false, powerPreference: 'high-performance' });
    // Looking for mistakes in the materials holds up the first picture.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.canvas = this.renderer.domElement;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.75 : 2));
    this.renderer.toneMapping = THREE.CustomToneMapping;
    this.renderer.localClippingEnabled = true;
    this.renderer.shadowMap.enabled = true;
    // Plain depths, because the shadows are softened by how far away what casts them is.
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.lens = new Lens(this.renderer, phone);
    this.inside = new Inside(phone ? 2 : 4, phone ? 256 : 512);
    this.stored = new Stored(phone, () => { this.dim = true; });
    host.append(this.canvas);
    this.labels = document.createElement('div');
    this.labels.className = 'world-labels';
    this.labels.setAttribute('aria-hidden', 'true');
    host.append(this.labels);
    this.gripEls = document.createElement('div');
    this.gripEls.className = 'world-grips';
    this.gripEls.setAttribute('aria-hidden', 'true');
    host.append(this.gripEls);

    this.mats = new Materials(() => { this.made = -1; this.redraw(); }, Math.min(8, this.renderer.capabilities.getMaxAnisotropy()), phone ? 1024 : 2048, phone);
    this.files = new Files(() => { if (this.stopped || !this.project) return; this.furnish(this.project); this.cast(); this.redraw(); this.on.view(); }, this.mats);
    addEventListener('online', this.online);
    this.house = new HouseView(this.mats);
    this.framing = new FramingView(this.mats);
    this.scene.add(this.house.group, this.thingGroup, this.framing.group);
    const env = new THREE.PMREMGenerator(this.renderer), room = new RoomEnvironment();
    this.scene.environment = env.fromScene(room, 0.04).texture;
    env.dispose();
    this.sun.castShadow = true;
    this.sun.shadow.autoUpdate = false;
    this.sun.shadow.normalBias = 1;
    // Half as wide as the sun looks from here, for every inch a shadow falls.
    this.sun.shadow.radius = 0.0047;
    this.shadowMost = phone ? 2048 : 4096;
    this.scene.add(this.sun, this.sun.target, this.sky.mesh, ...this.inside.lights);
    this.light();
    this.lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 'hsl(42, 95%, 60%)', depthTest: false, transparent: true, toneMapped: false }));
    this.lines.layers.set(CLEAR); this.ray.layers.enable(CLEAR); this.ray.layers.enable(POINT);
    this.lines.renderOrder = 10; this.lines.frustumCulled = false;
    this.scene.add(this.lines);
    this.camera.rotation.order = 'YXZ';
    if (pose && [pose.x, pose.y, pose.yaw, pose.pitch].every(Number.isFinite)) this.walk = { ...pose };
    this.controls = new RoomCameraController({
      camera: this.camera, domElement: this.canvas, raycastTargets: [this.house.group, this.thingGroup, this.framing.group], raycastLayers: [POINT], roomBounds: LOT, unitsPerMeter: METER, eyeHeight: this.eye / METER,
      transitionSeconds: this.still ? 0 : 0.35, northYaw: (-NORTH * Math.PI) / 180, isoFrame: (yaw, pitch) => this.allOf(yaw, pitch), isoHalf: HALF, frameTarget: () => this.toFrame(), clearSpot: (spot) => this.clear(spot),
      onModeChange: (mode) => { this.on.went?.(VIEW[mode]); this.redraw(); }, onSpeedChange: (speed) => this.on.sped?.(speed),
    });
    this.controls.restoreState({ ...this.looking(this.walk), mode: 'WALK' });
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private online = () => { this.files.retry(); if (this.project) this.furnish(this.project); };

  dispose() {
    this.stopped = true;
    this.controls.dispose();
    removeEventListener('online', this.online);
    this.files.dispose();
    cancelAnimationFrame(this.frame);
    this.mats.dispose();
    this.lens.dispose(); this.inside.dispose(); this.stored.dispose();
    this.renderer.dispose();
    this.canvas.remove();
    this.labels.remove();
  }

  /* ---------- Light ---------- */

  /** How high your eyes are, and how much they take in. */
  setBody(eye: number, field: number) { this.eye = eye; this.field = field; this.controls.setEyeHeight(eye / METER); this.controls.setFov(upright(field, this.camera.aspect)); this.redraw(); }

  /** Draw with fewer pixels for a slower computer, from a half to all of them. */
  setDetail(k: number) {
    const top = Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.75 : 2), r = Math.max(0.5, top * k);
    if (r === this.renderer.getPixelRatio()) return;
    this.renderer.setPixelRatio(r);
    this.resize();
    this.changed();
  }

  /** Put the sun and moon where they are at a time in Palm Springs, or light everything evenly. */
  setLight(at: string, shade: boolean) {
    if (at === this.lit.at && shade === this.lit.shade) return;
    this.lit = { at, shade };
    this.light();
    this.redraw();
  }

  /** Where the sun and moon are, and what that does to the light. */
  private light() {
    // The framing is lit evenly, so every piece shows.
    const { sun } = this, lit = { ...this.lit, shade: this.lit.shade && !this.framed }, when = moment(lit.at), where = sunAt(when), moon = moonAt(when), way = (s: typeof where) => { const d = toSun(s, NORTH); return new THREE.Vector3(d.x, d.z, d.y); }, toward = way(where), toMoon = way(moon), day = lightAt(lit.shade ? where.altitude : 60);
    this.sky.set(day, toward, toMoon, lit.shade);
    this.lens.even = !lit.shade;
    showGrounding(lit.shade);
    room.uEven.value = lit.shade ? 0 : 1;
    room.uOpen.value = this.house.lid.visible ? 0 : 1;
    this.mats.setDay(lit.shade ? skyAt(where.altitude) : 4);
    // After dark the same light is the moon's.
    const night = where.altitude < -0.8, from = night ? toMoon : toward;
    sun.color.copy(night ? moonlight(where.altitude, moon.altitude, moon.lit) : day.sun);
    sun.intensity = lit.shade && sun.color.g > 0.0001 ? 1 : 0;
    if (sun.intensity) this.aimShadow(from);
    const all = sun.color.clone().multiplyScalar(sun.intensity * Math.max(0, from.y)).add(day.sky), ground = all.multiply(SAND);
    room.uSkyE.value.set(day.sky.r, day.sky.g, day.sky.b); room.uGroundE.value.set(ground.r, ground.g, ground.b);
    room.uSkyTop.value.set(day.top.r, day.top.g, day.top.b); room.uSkyLow.value.set(day.low.r, day.low.g, day.low.b);
    this.inside.setDay([day.sky.r + ground.r, day.sky.g + ground.g, day.sky.b + ground.b].map((c) => c / 2) as [number, number, number], { x: from.x, y: from.z, z: from.y }, sun.intensity ? [sun.color.r, sun.color.g, sun.color.b] : [0, 0, 0]);
    this.dark = skyAt(where.altitude) < DUSK;
    if (this.project) this.wire(this.project);
    this.sun.shadow.needsUpdate = this.renderer.shadowMap.needsUpdate = true;
  }

  private dark = false;
  /** Doors were moving in the last picture. */
  private ajar = false;
  private shadowMost = 4096;

  /** Something moved, so its shadows have to be drawn again. */
  private cast(later = false) {
    this.sun.shadow.needsUpdate = this.renderer.shadowMap.needsUpdate = true;
    // A lamp's shadows take six pictures each, so while something is being dragged or a door swings they wait until it stops.
    if (later) this.lampsDue = performance.now() + 250; else { this.lampsDue = 0; this.inside.cast(); }
  }
  /** When the lamps' shadows are drawn again, or 0. */
  private lampsDue = 0;

  /** Follow the light through the house again. */
  private trace() {
    const p = this.project;
    if (p) this.inside.setHouse(p, this.lookup, [ROOFS.house, ROOFS.porch, ...ROOFS.garage], this.house.lights, (id) => this.house.openness(id));
    this.due = performance.now() + 1;
  }

  /** When to look at where everything in the house is, and the light it was last worked out with. */
  private due = 0;
  private used = -1;
  /** Keep the stored light the way things are now. */
  private store(now: number) {
    const p = this.project, plan = this.inside.plan;
    if (!p || !plan || !this.lit.shade || !this.drawn) return;
    if (this.due && now > this.due && !this.inside.busy) { this.due = 0; this.used = this.inside.version; const { tris, paint } = this.solidsIn(); this.stored.setScene(p, plan, (id) => this.house.openness(id), tris, paint, this.lighting(), this.walk); }
    else if (!this.due && this.used !== this.inside.version) { this.used = this.inside.version; this.stored.setLight(this.lighting(), this.walk); }
  }

  /** The light there is now, for working out where it goes. */
  private lighting(): Lit {
    const { out, toward, sun } = this.inside.day, gray = (c: readonly number[]) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
    // Eyes and cameras even out the blue of the sky and the tan of the ground, so use less of each.
    const v = (u: { value: THREE.Vector3 }) => { const c = u.value.toArray(), k = gray(c) / Math.max(1e-9, gray(out)); return c.map((q, i) => q + (out[i] * k - q) * 0.6) as V3; }, paints = new Float32Array(this.stored.inks.size * 3);
    for (const [color, i] of this.stored.inks) paints.set(rgb(color), i * 3);
    return { paints, top: v(room.uSkyTop), low: v(room.uSkyLow), ground: v(room.uGroundE), out, far: this.inside.total, sun: { toward: [toward.x, toward.z, toward.y], light: sun }, lamps: this.inside.points() };
  }

  /** Every triangle of the house and what is in it. Glass and lamps let light by. */
  private solidsIn() {
    const tris: number[] = [], paint: number[] = [], side = new THREE.Vector3(), to = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
    const add = (o: THREE.Object3D) => {
      o.updateWorldMatrix(true, true);
      o.traverse((c) => {
        if (!(c instanceof THREE.Mesh) || c.userData.twin) return;
        const g = c.geometry as THREE.BufferGeometry, pos = g.attributes.position, ix = g.index, n = ix ? ix.count : pos.count;
        for (const { start, count, materialIndex } of g.groups.length && Array.isArray(c.material) ? g.groups : [{ start: 0, count: n, materialIndex: 0 }]) {
          const m = (Array.isArray(c.material) ? c.material[materialIndex ?? 0] : c.material) as THREE.MeshStandardMaterial;
          if (!m || m.transparent || m.userData.lamp) continue;
          const ink = this.stored.ink((m.userData.swatch as string | undefined) ?? m.color?.getStyle() ?? 'hsl(0, 0%, 60%)');
          for (let i = start; i + 2 < Math.min(n, start + count); i += 3) {
            a.fromBufferAttribute(pos, ix ? ix.getX(i) : i).applyMatrix4(c.matrixWorld);
            b.fromBufferAttribute(pos, ix ? ix.getX(i + 1) : i + 1).applyMatrix4(c.matrixWorld);
            d.fromBufferAttribute(pos, ix ? ix.getX(i + 2) : i + 2).applyMatrix4(c.matrixWorld);
            // A bit of a doorknob makes no difference.
            if (side.subVectors(b, a).cross(to.subVectors(d, a)).length() < 0.6) continue;
            tris.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z); paint.push(ink);
          }
        }
      });
    };
    this.house.solid().forEach(add);
    for (const t of this.things.values()) if (!t.bulbs.length) add(t.node);
    return { tris: Float32Array.from(tris), paint: Uint16Array.from(paint) };
  }

  /** Every lamp, and whether it is on. */
  private lamps: Lamp[] = [];
  private wire(p: Project) {
    this.lamps = [...this.things.values()].flatMap((b): Lamp[] => {
      if (!b.bulbs.length) return [];
      b.node.updateMatrixWorld(true);
      const id = roomOf(p, b.thing, this.lookup) ?? '', on = this.lit.shade && (this.lampOn.get(b.thing.id) ?? this.switched.get(id) ?? this.dark);
      return [{ id: b.thing.id, on, ...lampOf(b.node, shapeOf(b.thing), b.thing.repeat?.count ?? 1), bulbs: b.bulbs }];
    });
    this.inside.setLamps(this.lamps);
    this.nearby();
    this.on.lit?.(this.lamps.length > 0 && this.lamps.every((l) => l.on));
  }

  /** The lamps that matter most from here get their own light and shadows. */
  private nearby() { if (this.inside.choose(this.spot())) this.renderer.shadowMap.needsUpdate = true; }

  /** The room whose lamps a switch works. */
  private wired(id: string) { const b = this.things.get(id), p = this.project; return p && b && (shapeOf(b.thing) === 'switch' || /switch/i.test(b.thing.name ?? '')) ? roomOf(p, b.thing, this.lookup) : undefined; }
  /** True for a lamp, or a switch in a room with lamps. */
  works(id: string) { const r = this.wired(id), p = this.project; return !!this.things.get(id)?.bulbs.length || (!!r && !!p && [...this.things.values()].some((b) => b.bulbs.length && roomOf(p, b.thing, this.lookup) === r)); }
  /** A switch turns every lamp in its room on or off together. */
  private flip(id: string) {
    const r = this.wired(id), p = this.project;
    if (!r || !p) return;
    this.switched.set(r, !(this.switched.get(r) ?? this.dark));
    for (const b of this.things.values()) if (b.bulbs.length && roomOf(p, b.thing, this.lookup) === r) this.lampOn.delete(b.thing.id);
    this.wire(p); this.redraw();
  }
  /** Turn one lamp on or off by itself. */
  private lamp(id: string) { if (!this.project) return; this.lampOn.set(id, !this.lamps.find((l) => l.id === id)?.on); this.wire(this.project); this.redraw(); }
  /** Turn every lamp in the house on or off. */
  allLights(on: boolean) {
    const p = this.project;
    if (!p) return;
    this.lampOn.clear();
    for (const b of this.things.values()) if (b.bulbs.length) this.switched.set(roomOf(p, b.thing, this.lookup) ?? '', on);
    this.wire(p); this.redraw();
  }

  /** A camera takes most of the color out of the light, so white walls look white under a lamp and by a window. */
  private balance(dt: number) {
    const p = this.spot(), [r, g, b] = this.lit.shade ? (!this.high || this.dark ? this.inside.at(p.x, p.y) : this.inside.day.out) : [1, 1, 1], k = 1 - Math.exp(-dt * 3), w = room.uWhite.value;
    const to = new THREE.Vector3((g / Math.max(1e-6, r)) ** 0.8, 1, (g / Math.max(1e-6, b)) ** 0.8);
    to.clampScalar(0.45, 2.4); to.multiplyScalar(1 / (to.x * 0.2126 + to.y * 0.7152 + to.z * 0.0722));
    if (w.distanceTo(to) > 0.01) { w.lerp(to, this.still ? 1 : k); this.dim = true; }
  }

  /** Fit the shadows closely around the house from where the sun is, so they stay sharp. */
  private aimShadow(toward: THREE.Vector3) {
    const { sun } = this, box = shapeBox(this.project?.walls.flatMap((w) => [w.a, w.b]) ?? []), [x0, y0, x1, y1] = Number.isFinite(box.x0) ? [box.x0 - 60, box.y0 - 60, box.x1 + 60, box.y1 + 80] : [-60, -60, 1000, 440], away = 1500;
    sun.target.position.set((x0 + x1) / 2, 0, (y0 + y1) / 2);
    sun.position.copy(sun.target.position).addScaledVector(toward, away);
    sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
    const cam = sun.shadow.camera, side = new THREE.Vector3(0, 1, 0).cross(toward).normalize(), up = toward.clone().cross(side), p = new THREE.Vector3();
    let w = 0, h = 0, near = 1e9;
    for (const x of [x0, x1]) for (const z of [y0, y1]) for (const y of [-5, 150]) { p.set(x, y, z).sub(sun.target.position); w = Math.max(w, Math.abs(p.dot(side))); h = Math.max(h, Math.abs(p.dot(up))); near = Math.min(near, away - p.dot(toward)); }
    // Long evening shadows reach far past the house.
    Object.assign(cam, { left: -w, right: w, top: h, bottom: -h, near: near - 20, far: away + Math.min(5000, 900 + 150 / Math.max(0.02, toward.y)) });
    cam.updateProjectionMatrix();
    sun.shadow.mapSize.setScalar(this.shadowMost);
    sun.shadow.bias = -0.6 / (cam.far - cam.near);
    room.uSunSpan.value.set(w * 2, h * 2, cam.far - cam.near);
  }

  /* ---------- What is drawn ---------- */

  /** Show a project, or a preview of one. Only what changed is rebuilt. */
  show(p: Project, textures: Textures) {
    const changed = p.catalog !== this.catalog || textures !== this.textures;
    if (changed) { this.lookup = makeLookup(p.catalog); this.catalog = p.catalog; }
    if (p === this.project && !changed) return;
    const was = this.project;
    this.project = p;
    this.textures = textures;
    const built = this.house.update(p, this.lookup, textures, changed);
    if (this.framed) this.framing.build(p, this.house.lights);
    if (was?.things !== p.things || built || changed) { this.furnish(p); this.solids = walkSolids(p, this.lookup); }
    if (built) { this.grid.lay(this.house.slabs); this.trace(); this.light(); }
    // Wait until whatever is being moved stays put.
    this.due = performance.now() + (was ? 300 : 1);
    this.cast(!!was);
    this.redraw();
  }

  private furnish(p: Project) {
    const seen = new Set<string>(), cut = allCounterParts(p, this.lookup);
    for (const t of p.things) {
      seen.add(t.id);
      const duct = this.duct(p, t), parts = cut.get(t.id), tops = parts && partsIn(t, parts).map((q) => ({ x: snapIn(q.x), z: snapIn(q.z), w: snapIn(q.w), d: snapIn(q.d) }));
      const option = this.lookup(t.optionId), top = this.lookup(t.topId), size = thingSize(t, option), holes = this.holes(p, t, size), bays = this.bays(p, t, size), well = this.well(p, t, size), gap = this.gap(p, t), outer = this.outer(p, t);
      const shape = shapeOf(t), tall = shape === 'panel' ? Math.min(size.h, Math.max(1, (this.ceiling(t) ?? size.h + t.elev) - t.elev)) : size.h + (well?.up ?? 0), real = { ...size, w: shape === 'tubDoor' ? Math.min(size.w, this.tubOf(p, t)?.w ?? size.w) : size.w, h: tall };
      const look = (o?: Option) => o && [o.id, o.name, o.swatch, o.gen, o.textureId, o.textureWidthIn, o.textureHeightIn, o.textureMode, o.halfDrop, o.sizeIn, o.isNone, o.form, o.bedding, o.look, this.files.state(o.look), o.textureId ? this.textures[o.textureId]?.src.length : 0];
      const key = JSON.stringify([t.category, real, t.repeat, t.flip, t.corner, t.piece, t.leg, t.boxes, t.deep, t.over, t.now, look(option), look(top), holes, tops, duct, bays, well, gap, outer]);
      let b = this.things.get(t.id);
      if (!b || b.key !== key) {
        if (b) this.drop(b);
        const node = buildThing(t, real, { mats: this.mats, files: this.files, textures: this.textures, lookup: this.lookup, option, top, holes, tops, duct, bays, well, gap, outer });
        node.userData.target = { kind: 'thing', id: t.id } satisfies Target;
        this.thingGroup.add(node);
        this.things.set(t.id, b = { thing: t, key, node, bulbs: bulbsOf(node), moves: opensUp(node) });
        // Built again, it stays as open as it was.
        const ajar = this.ajarThings.get(t.id);
        if (ajar) openTo(node, ajar.open);
      }
      b.thing = t;
      // Taps go on the front of what covers the wall.
      const out = shape === 'trim' ? gap : 0, f = frontOf(t.rot);
      b.node.position.set(t.x + f.x * out, elevOf(p, t, size) + (t.category === 'Rug' ? 0.05 : 0), t.y + f.y * out);
      b.node.rotation.y = (-t.rot * Math.PI) / 180;
      letIn(b.node, holes[0], real.h);
    }
    for (const [id, b] of this.things) if (!seen.has(id)) { this.drop(b); this.things.delete(id); this.ajarThings.delete(id); }
    this.wire(p);
  }

  private drop(b: Built) { discard(b.node); for (const m of b.bulbs) m.dispose(); }

  private ceiling(t: Thing) {
    const p = this.project!, r = roomAt(p.rooms, t.x - Math.sin((t.rot * Math.PI) / 180) * 2, t.y + Math.cos((t.rot * Math.PI) / 180) * 2);
    if (!r || r.sky) return undefined;
    const low = p.low.find((l) => t.x >= l.x0 && t.x <= l.x1 && t.y >= l.y0 && t.y <= l.y1);
    return low?.h ?? p.roof.low + Math.abs(t.x - p.roof.x) * (t.x < p.roof.x ? p.roof.left : p.roof.right);
  }

  private tubOf(p: Project, t: Thing) {
    const tub = t.on ? p.things.find((x) => x.id === t.on && shapeOf(x) === 'tub') : undefined;
    return tub && { ...thingSize(tub, this.lookup(tub.optionId)), rot: tub.rot };
  }

  /** How thick a tub surround is at each end, to close in on a tub that is shorter than its alcove. */
  private gap(p: Project, t: Thing): number {
    const shape = shapeOf(t), tub = shape === 'surround' || shape === 'trim' ? this.tubOf(p, t) : undefined;
    if (!tub || (shape === 'trim' && (t.rot - tub.rot) % 180 === 0)) return 0;
    const s = shape === 'surround' ? t : p.things.find((x) => x.on === t.on && shapeOf(x) === 'surround'), left = s ? (thingSize(s, this.lookup(s.optionId)).w - tub.w) / 2 : 0;
    return left > 0.4 && left < 4 ? left : 0;
  }

  /** A cooler has a box outside when it is on an outside wall. */
  private outer(p: Project, t: Thing): number {
    if (shapeOf(t) !== 'cooler') return 0;
    const f = frontOf(t.rot), x = t.x - f.x, y = t.y - f.y, wall = p.walls.find((w) => { const b = wallBox(w, p.walls); return x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1; });
    const past = wall && roomAt(p.rooms, t.x - f.x * (wall.t + 2), t.y - f.y * (wall.t + 2));
    return wall && (!past || past.sky) ? wall.t : 0;
  }

  /** How a skylight's shaft meets the ceiling: how far it has to go past a lowered one, and the slope along and across it. */
  private well(p: Project, t: Thing, size: { d: number }): Well | undefined {
    if (shapeOf(t) !== 'skylight') return undefined;
    const m = middle(t, size.d), at = ceilingAt(p, m.x, m.y), roof = roofAt(p.roof, m.x);
    if (at === null || m.x > ROOFS.house.x1) return { up: 0, along: 0, across: 0 };
    const low = Math.abs(roof - at) > 0.01, slope = low ? 0 : m.x < p.roof.x ? -p.roof.left : p.roof.right;
    return { up: low ? roof - at : 0, along: slope * alongOf(t.rot).x, across: slope * frontOf(t.rot).x };
  }

  /** Where a hood's duct goes out: the vent hole in the wall behind it, if there is one over it. */
  private duct(p: Project, t: Thing): { x: number; up: number; r: number } | undefined {
    if (shapeOf(t) !== 'hood') return undefined;
    const a = alongOf(t.rot), f = frontOf(t.rot), w = thingSize(t, this.lookup(t.optionId)).w;
    for (const o of p.things) {
      if (o.category !== VENT_HOLE || o.rot !== t.rot) continue;
      const u = (o.x - t.x) * a.x + (o.y - t.y) * a.y, v = (o.x - t.x) * f.x + (o.y - t.y) * f.y, s = thingSize(o, this.lookup(o.optionId));
      if (Math.abs(v) < 3 && Math.abs(u) < w / 2) return { x: u, up: o.elev + s.h / 2 - t.elev, r: Math.min(3, s.h / 2, s.w / 2) };
    }
    return undefined;
  }

  /** Sinks let into a counter. */
  private holes(p: Project, t: Thing, size: { w: number; d: number }): Hole[] {
    if (shapeOf(t) !== 'cabinetBase') return [];
    const r = (-t.rot * Math.PI) / 180;
    return p.things.filter((s) => s.on === t.id && shapeOf(s) === 'sink').map((s) => {
      const o = this.lookup(s.optionId), z = thingSize(s, o), dx = s.x - t.x, dy = s.y - t.y, u = dx * Math.cos(r) - dy * Math.sin(r), v = dx * Math.sin(r) + dy * Math.cos(r) + z.d / 2;
      // An undermount sink's counter is cut to its bowl, and covers its flange.
      if (o?.form === 'undermount') { const b = undermountBowl(z.w, z.d); return { x: u, z: v, w: Math.min(b.w, size.w - 2), d: Math.min(b.d, size.d - 2), r: b.r }; }
      return { x: u, z: v, w: Math.min(z.w - 1.4, size.w - 2), d: Math.min(z.d - 1.4, size.d - 2), r: 2.5 };
    });
  }

  /** Gaps in a run of cabinets for the dishwashers under its counter, from left to right. */
  private bays(p: Project, t: Thing, size: { w: number; d: number }): [number, number][] {
    if (shapeOf(t) !== 'cabinetBase') return [];
    const r = (-t.rot * Math.PI) / 180;
    return p.things.filter((s) => shapeOf(s) === 'dishwasher' && s.rot === t.rot).flatMap((s): [number, number][] => {
      const w = thingSize(s, this.lookup(s.optionId)).w, dx = s.x - t.x, dy = s.y - t.y, u = dx * Math.cos(r) - dy * Math.sin(r), v = dx * Math.sin(r) + dy * Math.cos(r);
      return Math.abs(v) < size.d / 2 && Math.abs(u) < size.w / 2 ? [[u - w / 2, u + w / 2]] : [];
    }).sort((a, b) => a[0] - b[0]);
  }

  redraw() { this.dirty = true; }

  /* ---------- Marking things ---------- */

  clearMarks() { if (!this.marks.any) return; this.marks.clear(); this.redraw(); }

  mark(targets: Target[], how: Mark) {
    // The house floor is in every room on it, and is outlined once.
    const done = new Set<THREE.Object3D>();
    for (const t of targets) {
      if (t.kind === 'thing') { const n = this.things.get(t.id)?.node; if (n) this.marks.around(n, how); }
      // A counter is outlined with every counter it makes one surface with.
      else if (t.kind === 'top') for (const id of surfaceOf(this.project!, t.id, this.lookup)) { const n = this.things.get(id)?.node.getObjectByName('counter'); if (n && !done.has(n)) { done.add(n); this.marks.around(n, how); } }
      else if (t.kind === 'opening') for (const n of this.house.opening(t.id)) { if (n) this.marks.around(n, how, true); }
      else { const n = this.house.mesh(t); if (n && !done.has(n)) { done.add(n); this.marks.edge(n, how); } }
    }
    this.redraw();
  }

  /** The inches things move in, drawn on the floors while editing. */
  setGrid(on: boolean) { this.grid.show(on); this.redraw(); }
  /** Count those inches from here, and draw them on this wall too, for as long as something is being moved. */
  gridFrom(at?: { x: number; y: number }, wall?: Target) { this.grid.from(at); this.grid.hang(wall && this.house.mesh(wall)); this.redraw(); }

  /** Distances, drawn as lines with their lengths on them. */
  measure(list: Measure[]) {
    this.measured = list;
    const pos: number[] = [];
    for (const m of list) { const [a, b] = [m.from, m.to].map(([x, y, z]) => [x, z + 0.3, y]); pos.push(...a, ...b); }
    this.lines.geometry.dispose();
    this.lines.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    while (this.labels.children.length < list.length) this.labels.append(document.createElement('span'));
    while (this.labels.children.length > list.length) this.labels.lastChild!.remove();
    list.forEach((m, i) => { (this.labels.children[i] as HTMLElement).textContent = formatIn(m.length); });
    this.redraw();
  }

  /** Show handles at these places, to drag. */
  grips(list: { key: string; at: [number, number, number] }[]) {
    if (JSON.stringify(list) === JSON.stringify(this.gripped)) return;
    this.gripped = list;
    this.gripEls.replaceChildren(...list.map((g) => Object.assign(document.createElement('span'), { className: `grip grip-${g.key}` })));
    this.redraw();
  }

  /** The handle under a point on the screen, if there is one near enough to take hold of. */
  gripAt(x: number, y: number, reach = 16): string | undefined {
    let best: string | undefined, far = reach;
    for (const g of this.gripped) { const at = this.screen(...g.at), d = at ? Math.hypot(at.x - x, at.y - y) : Infinity; if (d < far) { far = d; best = g.key; } }
    return best;
  }

  /** Where you are looking from, on the plan. */
  standing(): { x: number; y: number } {
    const c = this.controls;
    // From above, everything is seen from the same way off.
    if (c.isFlat) { const p = c.targetPivot, yaw = c.getYaw(); return { x: p.x + Math.sin(yaw) * BACK, y: p.z + Math.cos(yaw) * BACK }; }
    return { x: this.camera.position.x, y: this.camera.position.z };
  }

  /* ---------- Pointing ---------- */

  private ndc(x: number, y: number) { const r = this.canvas.getBoundingClientRect(); return new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1); }

  private aimRay(x: number, y: number) { this.line(); const { seen } = this; seen.updateMatrixWorld(); this.ray.setFromCamera(this.ndc(x, y), seen); }

  private hits(x: number, y: number, skip?: Set<string>, things = true): { hit: THREE.Intersection; target?: Target }[] {
    this.aimRay(x, y);
    const from: THREE.Object3D[] = [...this.house.group.children.filter((c) => c.visible)];
    if (things) from.push(this.thingGroup);
    const shown = (o: THREE.Object3D | null) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    return this.ray.intersectObjects(from, true).filter((hit) => shown(hit.object)).flatMap((hit) => {
      let o: THREE.Object3D | null = hit.object;
      while (o && !o.userData.target) o = o.parent;
      let target = o?.userData.target as Target | undefined;
      // What is cut away to see past it can be pointed through too.
      if (target?.kind === 'wall') { const id = target.face.slice(0, -1), w = this.project!.walls.find((q) => q.id === id); if (w && this.house.cutAt(w, hit.point.x, hit.point.z, hit.point.y)) return []; }
      const room = o && this.house.floorRoom(o, hit.faceIndex);
      if (room) target = { kind: 'floor', room };
      return (target?.kind === 'thing' || target?.kind === 'top') && skip?.has(target.id) ? [] : [{ hit, target }];
    });
  }

  /** What is at a point on the screen. Anything in `skip` is seen through. */
  at(x: number, y: number, skip?: Set<string>, things = true): Hit | null {
    const list = this.hits(x, y, skip, things), first = list.find((h) => h.target) ?? list[0], open = skip && this.throughSkylight(skip);
    if (open) return open;
    if (!first) return null;
    const { point } = first.hit, t = first.target, aim: Aim = { x: point.x, y: point.z, z: point.y };
    if (t?.kind === 'wall') aim.face = faces(this.project!).find((f) => f.id === t.face && f.room === t.room);
    // Pointing at something hung on a wall counts as pointing at the wall.
    else if (t && (t.kind === 'opening' || (t.kind === 'thing' && mountOf(this.things.get(t.id)!.thing) === 'wall'))) {
      const wall = list.find((h) => h.target?.kind === 'wall' && h.hit.distance - first.hit.distance < 30)?.target;
      if (wall?.kind === 'wall') aim.face = faces(this.project!).find((f) => f.id === wall.face && f.room === wall.room);
      if (!aim.face && t.kind === 'opening') { const o = this.project!.openings.find((q) => q.id === t.id); aim.face = this.facing(faces(this.project!).filter((f) => f.wall.id === o?.wall)); }
    }
    // Pointing at a counter is pointing at the cabinet under it, for setting something on it.
    if (t?.kind === 'thing' || t?.kind === 'top') aim.thing = t.id;
    return { target: t, aim };
  }

  /** A skylight being moved leaves a hole behind it. Pointing through that still counts as pointing at the ceiling. */
  private throughSkylight(skip: Set<string>): Hit | undefined {
    const p = this.project!, { origin: o, direction: d } = this.ray.ray;
    for (const id of skip) {
      const t = p.things.find((q) => q.id === id);
      if (!t || shapeOf(t) !== 'skylight') continue;
      const s = thingSolid(p, t, this.lookup), z = elevOf(p, t, thingSize(t, this.lookup(t.optionId))), k = (z - o.y) / d.y, x = o.x + d.x * k, y = o.z + d.z * k, room = roomAt(p.rooms, x, y);
      if (k > 0 && z > o.y && room && x > s.x0 && x < s.x1 && y > s.y0 && y < s.y1) return { target: { kind: 'ceiling', room: room.id }, aim: { x, y, z } };
    }
    return undefined;
  }

  /** The side of a wall you can see. */
  private facing(list: ReturnType<typeof faces>) {
    const c = this.standing();
    return list.find((f) => ((isFlat(f.wall) ? c.y : c.x) - f.at) * (f.side === '+' ? 1 : -1) > 0);
  }

  /** Where a point in the house is on the screen. */
  screen(x: number, y: number, z: number): { x: number; y: number } | null {
    this.line();
    const v = new THREE.Vector3(x, z, y).project(this.seen), r = this.canvas.getBoundingClientRect();
    return v.z > 1 ? null : { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  /* ---------- Moving around ---------- */

  /** How you are getting around. */
  get view(): View { return VIEW[this.controls.getMode()]; }

  /** Keep the camera still while something else needs the mouse or the keys: a thing being dragged, or a dialog. */
  hold(why: 'drag' | 'dialog', on: boolean) { if (on) this.busy.add(why); else this.busy.delete(why); this.controls.setEnabled(!this.busy.size); }

  /** Where you are on the plan: what you are looking at from over the house, and otherwise where you stand. */
  private here = { x: 0, y: 0 };
  private spot() {
    const at = this.high ? this.controls.targetPivot : this.camera.position;
    this.here.x = at.x; this.here.y = at.z;
    return this.here;
  }

  /** A place on the plan and the way you face there, as a point to be at and one to look at. */
  private looking(w: Pose): { position: [number, number, number]; target: [number, number, number] } {
    const z = w.z ?? this.eye, c = Math.cos(w.pitch) * 2 * METER;
    return { position: [w.x, z, w.y], target: [w.x + Math.sin(w.yaw) * c, z + Math.sin(w.pitch) * 2 * METER, w.y - Math.cos(w.yaw) * c] };
  }

  /** Go and look from a place, at once when `cut`, or before there has been a picture to go from. */
  private go(w: Pose, cut = false) {
    const { position, target } = this.looking(w);
    this.controls.moveTo(new THREE.Vector3(...position), new THREE.Vector3(...target), cut || !this.drawn || this.still ? 0 : 0.6);
    this.redraw();
  }

  /** The middle of some rooms, or of the whole house, and how much the isometric view has to show to take them in. */
  private allOf(yaw: number, pitch: number, rooms = this.project?.rooms ?? []) {
    const b = shapeBox(rooms.flatMap((r) => r.shape)), c = Math.cos(yaw), s = Math.sin(yaw), down = -Math.sin(pitch), level = Math.cos(pitch);
    if (!Number.isFinite(b.x0)) return { center: new THREE.Vector3(), half: 6 * METER };
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2;
    for (const x of [b.x0 - mx, b.x1 - mx]) for (const y of [b.y0 - my, b.y1 - my]) for (const z of [0, 100]) {
      const across = x * c - y * s, up = z * level - (x * s + y * c) * down;
      x0 = Math.min(x0, across); x1 = Math.max(x1, across); y0 = Math.min(y0, up); y1 = Math.max(y1, up);
    }
    const right = (x0 + x1) / 2, along = (y0 + y1) / 2 / Math.max(0.2, down);
    return { center: new THREE.Vector3(mx + c * right - s * along, 0, my - s * right - c * along), half: Math.max((y1 - y0) / 2, (x1 - x0) / 2 / this.camera.aspect) * 1.06 };
  }

  /** Put the camera that draws the isometric view where the other one looks. */
  private line() {
    const c = this.controls, { flat } = this;
    if (!c?.isFlat) return;
    const half = c.getHalf(), wide = half * this.camera.aspect;
    if (flat.top !== half || flat.right !== wide) { Object.assign(flat, { left: -wide, right: wide, top: half, bottom: -half }); flat.updateProjectionMatrix(); }
    flat.quaternion.copy(this.camera.quaternion);
    flat.position.set(0, 0, BACK).applyQuaternion(flat.quaternion).add(c.targetPivot);
    flat.updateMatrixWorld();
  }

  /** What F frames: what is picked, or the room you are in. On foot that is the best place to see it from, and in the air it is from up over it. */
  private toFrame(): THREE.Object3D | THREE.Box3 | CameraPose | null {
    const p = this.project, t = this.on.picked?.();
    if (!p) return null;
    if (t) {
      const nodes = t.kind === 'thing' ? [this.things.get(t.id)?.node] : t.kind === 'opening' ? this.house.opening(t.id) : [this.house.mesh(t)], box = new THREE.Box3();
      for (const n of nodes) if (n) { n.updateWorldMatrix(true, true); box.expandByObject(n); }
      if (!box.isEmpty()) return box;
    }
    const at = this.spot(), r = roomAt(p.rooms, at.x, at.y), b = shapeBox(r?.shape ?? p.rooms.flatMap((q) => q.shape));
    if (this.view === 'over') { const c = this.controls, all = this.allOf(c.getYaw(), c.getPitch(), r?.shape.length ? [r] : undefined); c.isoTo(all.center, Math.max(60, all.half)); return null; }
    if (this.view === 'walk' && r) { const { position, target } = this.looking(this.lookout(p, r)); return { position: new THREE.Vector3(...position), target: new THREE.Vector3(...target) }; }
    const box = new THREE.Box3(new THREE.Vector3(b.x0, 0, b.y0), new THREE.Vector3(b.x1, 60, b.y1));
    const s = box.getBoundingSphere(new THREE.Sphere()), yaw = this.controls.getYaw(), pitch = Math.min(this.controls.getPitch(), -0.95), c = Math.cos(pitch);
    const d = (s.radius / Math.sin((this.camera.fov * Math.PI) / 360)) * Math.max(1, 1 / this.camera.aspect) * 1.1;
    return { target: s.center, position: new THREE.Vector3(s.center.x + Math.sin(yaw) * c * d, s.center.y - Math.sin(pitch) * d, s.center.z + Math.cos(yaw) * c * d) };
  }

  /** Off the top of anything you would be standing in. */
  private clear(spot: THREE.Vector3) {
    const p = this.project, r = p && roomAt(p.rooms, spot.x, spot.z);
    if (p && r?.shape.length) [spot.x, spot.z] = walkTo(this.solids, middleOf(p, r), [spot.x, spot.z]);
  }

  /** True for a door or window that moves. */
  opens(id: string) { return this.house.hinged(id); }
  /** The door, window or light switch you are pointing at, if you can reach it. */
  door(hit: Hit | null): string | undefined {
    // On foot it has to be in reach. In the air, whatever you point at will do.
    const t = hit?.target, near = (x: number, y: number) => this.view !== 'walk' || Math.hypot(x - this.walk.x, y - this.walk.y) < 84;
    if (t?.kind === 'opening' && this.house.hinged(t.id) && near(hit!.aim.x, hit!.aim.y)) return t.id;
    if (t?.kind === 'thing' && near(hit!.aim.x, hit!.aim.y) && (this.works(t.id) || this.things.get(t.id)?.moves)) return t.id;
    // The panes of an open window are out of the way, so pointing through it counts.
    const p = this.project, { origin: o, direction: d } = this.ray.ray;
    return p?.openings.find((q) => {
      const w = p.walls.find((x) => x.id === q.wall);
      if (!w || q.kind !== 'window' || !this.house.hinged(q.id) || this.house.cutAt(w, q.at + q.w / 2, q.at + q.w / 2, q.sill + q.h)) return false;
      const flat = isFlat(w), k = (wallLine(w) - (flat ? o.z : o.x)) / (flat ? d.z : d.x), x = o.x + d.x * k, y = o.z + d.z * k, up = o.y + d.y * k, along = flat ? x : y;
      return k > 0 && along > q.at && along < q.at + q.w && up > q.sill && up < q.sill + q.h && near(x, y) && (!hit || Math.hypot(hit.aim.x - o.x, hit.aim.y - o.z, hit.aim.z - o.y) > k);
    })?.id;
  }
  /** Open or shut it, turn a lamp on or off, or the lights a switch works. */
  use(id: string) {
    const b = this.things.get(id);
    // Something with doors opens, even with a light on it, like a range's clock.
    if (b?.moves) { const a = this.ajarThings.get(id) ?? { open: 0, want: 0 }; a.want = a.want > 0.5 ? 0 : 1; this.ajarThings.set(id, a); }
    else if (b?.bulbs.length) this.lamp(id);
    else if (b) this.flip(id); else this.house.use(id);
    this.redraw();
  }
  /** Shut every cabinet. */
  shutCabinets() { for (const a of this.ajarThings.values()) a.want = 0; this.redraw(); }
  /** Cabinets open and shut the way doors do. Returns true while one is moving. */
  private swingThings(dt: number): boolean {
    let moving = false;
    for (const [id, a] of this.ajarThings) {
      if (Math.abs(a.want - a.open) < 0.001) continue;
      a.open = Math.abs(a.want - a.open) < 0.01 ? a.want : a.open + (a.want - a.open) * (1 - Math.exp(-dt * 7));
      const b = this.things.get(id);
      if (b) openTo(b.node, a.open);
      moving = true;
    }
    return moving;
  }

  private ground(x: number, y: number): THREE.Vector3 | null {
    this.aimRay(x, y);
    return this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
  }

  /** The spot on the floor at a point on the screen, through everything. */
  floorAt(x: number, y: number) { const g = this.ground(x, y); return g && { x: g.x, y: g.z }; }

  /** Turn the plan so it sits this many degrees clockwise on the screen from above. */
  turn(deg: number) {
    const c = this.controls;
    c.isoYaw = (deg * Math.PI) / 180;
    if (this.view === 'over') c.setYaw(c.isoYaw, this.still || !this.drawn ? 0 : 0.25);
    this.on.turned(deg); this.redraw();
  }

  setView(v: View) {
    if (v === this.view) return;
    this.controls.setMode(MODE[v]);
    if (!this.drawn) this.controls.finish();
    this.redraw();
  }

  /** Look toward something without going anywhere, unless it is out of sight. */
  face(t: Target) {
    const p = this.project;
    if (!p) return;
    let at: [number, number, number] | undefined, room: string | undefined;
    if (t.kind === 'thing' || t.kind === 'top') { const b = this.things.get(t.id); if (b) { const c = thingSolid(p, b.thing, this.lookup); at = [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, (c.z0 + c.z1) / 2]; room = roomOf(p, b.thing, this.lookup); } }
    else if (t.kind === 'opening') { const o = p.openings.find((q) => q.id === t.id), w = p.walls.find((q) => q.id === o?.wall); if (o && w) at = isFlat(w) ? [o.at + o.w / 2, w.a[1], o.sill + o.h / 2] : [w.a[0], o.at + o.w / 2, o.sill + o.h / 2]; }
    else if (t.kind === 'wall') { const f = faces(p).find((q) => q.id === t.face && q.room === t.room); if (f) { const s = f.strips.reduce((m, q) => (q.c1 - q.c0 > m.c1 - m.c0 ? q : m)), c = (s.c0 + s.c1) / 2; at = isFlat(f.wall) ? [c, f.at, 50] : [f.at, c, 50]; } room = t.room; }
    else { const r = p.rooms.find((q) => q.id === t.room); if (r?.shape.length) at = [...middleOf(p, r), t.kind === 'floor' ? 0 : 96]; room = t.room; }
    if (!at) return;
    const c = this.controls;
    if (this.view === 'over') { c.setOrbitPivot(new THREE.Vector3(at[0], 0, at[1]), !this.still); return; }
    let from: Pose = this.walk;
    if (room && roomAt(p.rooms, this.walk.x, this.walk.y)?.id !== room) { const r = p.rooms.find((q) => q.id === room); if (r?.shape.length) from = this.lookout(p, r); }
    c.moveTo(new THREE.Vector3(from.x, from.z ?? this.eye, from.y), new THREE.Vector3(at[0], at[2], at[1]), this.still ? 0 : 0.4);
    this.redraw();
  }

  /** The way that is forward on the plan, to the nearest quarter turn. */
  ahead(): { x: number; y: number } {
    // From a corner it is a tie, which always goes the same way.
    const yaw = Math.round(-this.controls.getYaw() / (Math.PI / 2) + 0.01) * (Math.PI / 2);
    return { x: Math.round(Math.sin(yaw)), y: -Math.round(Math.cos(yaw)) };
  }

  /** Take the finishes, doors, windows and furniture off, and show the framing instead. */
  setFraming(on: boolean) {
    if (on === this.framed) return;
    this.framed = on;
    if (on && this.project) this.framing.build(this.project, this.house.lights);
    this.framing.group.visible = on;
    this.house.dress(!on);
    this.thingGroup.visible = !on;
    this.house.lid.visible = !on && !this.high;
    this.light();
    this.redraw();
  }

  setDoors(open: boolean) { this.house.hold(open); this.redraw(); }
  /** Take every door off its hinges, or hang them again. */
  setBare(off: boolean) { this.house.unhang(off); this.cast(true); this.redraw(); }

  /** Go to the best place to see a room from, flying there, or at once when `cut`. */
  goto(roomId: string, cut = false) {
    const p = this.project, r = p?.rooms.find((q) => q.id === roomId);
    if (!p || !r) return;
    const [mx, my] = r.shape.length ? middleOf(p, r) : [290, 560];
    this.house.shut();
    if (this.view === 'over') { const { yaw, pitch } = this.controls.getGoal(), all = this.allOf(yaw, pitch, r.shape.length ? [r] : undefined); this.controls.isoTo(all.center, Math.max(60, all.half), cut || !this.drawn || this.still ? 0 : 0.6); this.redraw(); return; }
    this.go(r.shape.length ? this.lookout(p, r) : { x: mx, y: my, yaw: 0, pitch: 0.02 }, cut);
  }

  /** Where to stand so the most of what is in a room is in front of you. */
  private lookout(p: Project, r: Project['rooms'][number]): Pose {
    const b = shapeBox(r.shape), things = p.things.filter((t) => !t.on && roomOf(p, t, this.lookup) === r.id && mountOf(t) !== 'ceiling' && !['switch', 'outlet', 'vent', 'ventHole'].includes(shapeOf(t))).map((t) => { const s = thingSize(t, this.lookup(t.optionId)), m = middle(t, s.d); return { ...m, size: Math.min(60, Math.hypot(s.w, s.h)) }; });
    const glass = p.openings.filter((o) => o.kind === 'window' || o.kind === 'slider').flatMap((o) => { const w = p.walls.find((q) => q.id === o.wall); return w ? [isFlat(w) ? { x: o.at + o.w / 2, y: w.a[1], size: o.w / 2 } : { x: w.a[0], y: o.at + o.w / 2, size: o.w / 2 }] : []; });
    // Doors are shut, so nothing shows through them, and a closet is no place to stand.
    const shut = p.openings.filter((o) => ['door', 'closet', 'garage'].includes(o.kind)).flatMap((o) => { const w = p.walls.find((q) => q.id === o.wall), n = w && wallLine(w); return w && n !== undefined ? [isFlat(w) ? { x0: o.at, x1: o.at + o.w, y0: n - 3, y1: n + 3 } : { x0: n - 3, x1: n + 3, y0: o.at, y1: o.at + o.w }] : []; });
    const walls = [...this.solids.filter((q) => q.kind === 'wall' && q.z1 > 62), ...shut], [mx, my] = middleOf(p, r);
    const clear = (x: number, y: number, gap = 9) => inShape(r.shape, x, y) && !this.solids.some((s) => x > s.x0 - gap && x < s.x1 + gap && y > s.y0 - gap && y < s.y1 + gap);
    const sees = (x0: number, y0: number, x1: number, y1: number) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 5); for (let i = 1; i < n; i++) { const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n; if (walls.some((s) => x > s.x0 && x < s.x1 && y > s.y0 && y < s.y1)) return false; } return true; };
    const spots: [number, number][] = [], grid = Math.max(12, Math.sqrt((b.x1 - b.x0) * (b.y1 - b.y0)) / 10);
    for (let x = b.x0 + grid / 2; x < b.x1; x += grid) for (let y = b.y0 + grid / 2; y < b.y1; y += grid) if (inShape(r.shape, x, y)) spots.push([x, y]);
    // Half the width of what the camera takes in.
    const wide = Math.min(0.75, Math.atan(Math.tan((upright(this.field, this.camera.aspect) * Math.PI) / 360) * this.camera.aspect)), tight = (x: number, y: number) => this.solids.reduce((d, s) => Math.min(d, Math.hypot(Math.max(s.x0 - x, 0, x - s.x1), Math.max(s.y0 - y, 0, y - s.y1))), 99);
    let best = { x: mx, y: my, yaw: 0, pitch: -0.13 }, most = -Infinity;
    const step = Math.max(6, grid * 0.6);
    for (let x = b.x0 + 12; x < b.x1; x += step) for (let y = b.y0 + 12; y < b.y1; y += step) {
      if (!clear(x, y)) continue;
      const floor = spots.filter(([px, py]) => sees(x, y, px, py)), inView = [...things, ...glass].filter((t) => sees(x, y, t.x + (mx - t.x) * 0.06, t.y + (my - t.y) * 0.06)), room = Math.min(24, tight(x, y)) / 24;
      for (let i = 0; i < 24; i++) {
        const yaw = (i / 24) * TAU, off = (px: number, py: number) => Math.abs(near(0, Math.atan2(px - x, y - py) - yaw));
        let score = 0, seen = 0, far = 0;
        // Far enough away to be in the picture, and not off at the edge of it.
        for (const [px, py] of floor) { const d = Math.hypot(px - x, py - y), o = off(px, py); if (o < wide && d > 30) score += (1 - (o / wide) * 0.4) * Math.min(1, d / 90); }
        score = (score / spots.length) * 400;
        for (const t of inView) { const d = Math.hypot(t.x - x, t.y - y), o = off(t.x, t.y); if (o > wide) continue; const s = t.size * (1 - o * 0.5) * Math.min(1, d / 60) * (things.includes(t) ? 1 : 1.3); score += s; if (things.includes(t)) { seen += s; far += s * d; } }
        score *= 0.6 + 0.4 * room;
        if (score > most) { most = score; best = { x, y, yaw, pitch: seen ? -clamp((24 * seen) / Math.max(far, seen), 0.14, 0.55) : -0.13 }; }
      }
    }
    return best;
  }

  private settle?: ReturnType<typeof setTimeout>;
  private changed() {
    this.redraw();
    const at = this.spot(), id = this.project && (roomAt(this.project.rooms, at.x, at.y)?.id ?? 'outside');
    if (id && id !== this.roomId) { this.roomId = id; this.on.room(id); }
    clearTimeout(this.settle);
    this.settle = setTimeout(() => this.on.moved({ ...this.walk }), 400);
  }

  /** Move the camera, and say whether it went anywhere. */
  private step(dt: number): boolean {
    const c = this.controls, { position, quaternion } = this.camera;
    c.update(dt);
    if (position.equals(this.wasAt) && quaternion.equals(this.wasTurned) && this.camera.fov === this.wasFov) return false;
    this.wasAt.copy(position); this.wasTurned.copy(quaternion); this.wasFov = this.camera.fov;
    // From above, where you stood is kept for coming back, and the plan stays turned the way you leave it.
    if (this.view === 'over') { if (c.getState() !== 'TRANSITION') { c.isoYaw = c.getYaw(); this.on.turned((c.getYaw() * 180) / Math.PI); } } else {
      this.walk = { x: position.x, y: position.z, yaw: -c.getYaw(), pitch: c.getPitch() };
      if (this.view === 'orbit') this.walk.z = position.y;
    }
    return true;
  }

  private place() {
    const { camera } = this;
    // Over the ceilings they come off, with the roof, to see in.
    const above = this.high = this.view === 'over' || camera.position.y > ((this.project && ceilingAt(this.project, camera.position.x, camera.position.z)) ?? 96);
    if (this.house.lid.visible === (above || this.framed)) {
      this.house.lid.visible = !above && !this.framed;
      this.light(); this.inside.cast();
    }
    // On the way up it is all a long way off, so what is near and far goes along.
    const far = this.view === 'over' || this.controls.getState() === 'TRANSITION' ? this.controls.getDistance() : 0;
    camera.near = Math.max(1.5, far - BACK); camera.far = far + 9000; camera.updateProjectionMatrix();
    this.line();
    this.sky.mesh.visible = this.seen === camera;
    this.open();
  }

  /** What the walls were last cut for. */
  private cutFor = '';
  private cutOf?: Project;
  /** In the isometric view, take down the walls that are in the way. */
  private open() {
    const p = this.project;
    if (!p) return;
    const over = this.view === 'over' && !this.framed, { yaw, pitch, pivot, half } = this.controls.getGoal(), cutting = over && pitch > STEEP, r = cutting && half < ONE_ROOM ? roomAt(p.rooms, pivot.x, pivot.z)?.id : undefined;
    const toward = { x: -Math.sin(yaw), y: -Math.cos(yaw) }, side = (n: number) => (Math.abs(n) < 0.08 ? 0 : Math.sign(n)), key = cutting ? `${side(toward.x)} ${side(toward.y)} ${r}` : '', same = this.cutOf?.walls === p.walls && this.cutOf.openings === p.openings && this.cutOf.rooms === p.rooms;
    if (key !== this.cutFor || !same) {
      this.cutFor = key;
      if (this.house.cut(p, cutting ? cutaway(p, toward, r) : {})) { this.cast(true); this.cutOf = undefined; }
    }
    if (this.cutOf === p && this.lidWas === this.house.lid.visible) return;
    this.cutOf = p; this.lidWas = this.house.lid.visible;
    // What hangs on a wall goes with it, and skylights go with the roof.
    for (const b of this.things.values()) b.node.visible = !(shapeOf(b.thing) === 'skylight' && !this.lidWas) && !this.hung(p, b.thing);
  }
  private lidWas = true;
  /** True for something on a part of a wall that is cut away. */
  private hung(p: Project, t: Thing): boolean {
    if (mountOf(t) !== 'wall') return false;
    const f = frontOf(t.rot), x = t.x - f.x * 2, y = t.y - f.y * 2, w = p.walls.find((q) => { const b = wallBox(q, p.walls); return x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1 && isFlat(q) === (Math.abs(f.y) > 0.5); });
    return !!w && this.house.cutAt(w, t.x, t.y, Infinity);
  }

  private tick = (now: number) => {
    if (this.stopped) return;
    this.frame = requestAnimationFrame(this.tick);
    if (!this.drawn) this.report();
    const took = (now - this.last) / 1000, dt = Math.min(0.05, took);
    this.last = now;
    const moved = this.step(dt);
    if (moved) this.changed();
    const swung = this.house.swing(dt), cabinets = this.swingThings(dt), doors = swung || cabinets;
    if (doors) this.cast(true); else if (this.ajar) this.trace();
    if (this.lampsDue && now > this.lampsDue) { this.lampsDue = 0; this.inside.cast(); this.renderer.shadowMap.needsUpdate = true; this.dim = true; }
    this.ajar = doors;
    // A little of the light is worked out between pictures.
    this.inside.here = this.spot();
    const working = this.inside.busy;
    if (this.inside.work(moved || doors ? 5 : 12)) this.dim = true;
    this.store(now);
    if (this.drawn && this.stored.fade(dt)) this.dim = true;
    if (this.drawn && this.lens.stops !== this.wants) { this.lens.stops = this.still ? this.wants : adapt(this.lens.stops, this.wants, dt); this.dim = true; }
    if (!this.dirty && !moved && !doors) {
      this.rest += took;
      // Once things stop, the picture is drawn again with every pixel.
      const sharpen = this.lens.share !== 1 && this.rest >= 0.15;
      if (sharpen) this.lens.share = 1;
      if (!sharpen && !this.dim) return;
    } else {
      // The first picture after a rest still gets every pixel, so a single change never looks blurred.
      if (this.drawn && !this.rest) { if (!working && now > this.began + 3000) this.pace = paced(this.pace, took); this.lens.share = SIZES[this.pace.level]; }
      this.rest = 0;
    }
    if (this.waiting) return;
    if (this.made !== made.count) {
      this.made = made.count;
      const wait = this.lens.prepare(this.scene, this.seen);
      if (wait) { this.waiting = true; void wait.then(() => { this.waiting = false; this.redraw(); }); return; }
    }
    if (!this.drawn) this.inside.work();
    this.dirty = this.dim = false;
    this.place();
    this.nearby();
    if (moved || doors) this.on.view();
    this.balance(this.drawn ? dt : 99);
    const held = this.drawn && !this.still ? this.spreadShadows() : [];
    this.lens.draw(this.scene, this.seen);
    // The shadows held back are drawn with the next pictures.
    if (held.length) { for (const l of held) l.shadow.needsUpdate = true; this.renderer.shadowMap.needsUpdate = true; this.dim = true; }
    // The first picture, and the first one after a jump, is exposed right away.
    if (!this.drawn && !this.lens.even) { for (let i = 0; i < 2; i++) { const s = this.lens.meterNow(); if (Number.isFinite(s)) this.lens.stops = this.wants = s; this.lens.draw(this.scene, this.seen); } }
    else this.lens.meter((stops) => { if (!Number.isFinite(stops) || Math.abs(stops - this.wants) < 0.04 || this.stopped) return; this.wants = stops; });
    if (!this.drawn) { this.began = now; this.on.opened(); }
    this.drawn = true;
    this.tag();
  };

  /**
   * Draw at most one shadow again in a picture: four lamps at once take two pictures' time, which shows as a stutter on walking into another room.
   * A lamp that moved goes first, since its old shadow is from somewhere else. Gives back the ones held for later.
   */
  private spreadShadows(): (THREE.PointLight | THREE.DirectionalLight)[] {
    if (!this.renderer.shadowMap.needsUpdate) return [];
    const due = [...this.inside.lights, this.sun].filter((l) => l.castShadow && l.shadow?.needsUpdate);
    if (due.length < 2) return [];
    const first = due.find((l) => l instanceof THREE.PointLight && l.shadow.camera.position.distanceToSquared(l.position) > 0.25) ?? due[0], held = due.filter((l) => l !== first);
    for (const l of held) l.shadow.needsUpdate = false;
    return held;
  }

  private told = '';
  private gpu?: string;
  /** Say what opening the house has got to, while there is still nothing to see. */
  private report() {
    const p = this.project, r = this.renderer, gl = r.getContext(), models = this.files.count(), shading = this.waiting || this.made !== made.count;
    if (this.gpu === undefined) { const x = gl.getExtension('WEBGL_debug_renderer_info'); this.gpu = String((x && gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || 'the graphics card').replace(/^ANGLE \((.*)\)$/, '$1').split(', ').find((_, i, all) => i === Math.min(1, all.length - 1))!.replace(/\s*\(0x[0-9a-f]+\).*$/i, '').replace(/\s+(Direct3D|vs_|ps_).*$/, ''); }
    const steps: Step[] = [
      { text: `Graphics: ${this.gpu}, at ${this.canvas.width} by ${this.canvas.height} pixels`, done: true },
      p ? { text: `Built ${p.walls.length} walls around ${p.rooms.filter((q) => q.shape.length).length} rooms, with ${p.openings.length} doors and windows`, done: true } : { text: 'Building the walls, floors and roof', done: false },
    ];
    if (p) steps.push({ text: `Placed ${p.things.length} thing${p.things.length === 1 ? '' : 's'}`, done: true });
    if (pictured.asked) steps.push({ text: `Pictures for finishes: ${pictured.done} of ${pictured.asked}`, done: pictured.done >= pictured.asked });
    if (models.asked) steps.push({ text: `Your own models: ${models.done} of ${models.asked}`, done: models.done >= models.asked });
    if (p) steps.push({ text: shading ? `Getting materials ready for the graphics card, ${r.info.programs?.length ?? 0} so far` : `Got ${r.info.programs?.length ?? 0} materials ready for the graphics card`, done: !shading });
    if (p && this.lit.shade) steps.push({ text: this.inside.busy || !this.inside.plan ? 'Working out how the light bounces around each room' : 'Worked out how the light bounces around each room', done: !this.inside.busy && !!this.inside.plan });
    if (p) steps.push({ text: 'Taking the first picture', done: false });
    const key = JSON.stringify(steps);
    if (key !== this.told) { this.told = key; this.on.loading?.(steps); }
  }

  private tag() {
    const r = this.canvas.getBoundingClientRect();
    this.measured.forEach((m, i) => {
      const el = this.labels.children[i] as HTMLElement, at = this.screen((m.from[0] + m.to[0]) / 2, (m.from[1] + m.to[1]) / 2, (m.from[2] + m.to[2]) / 2 + 0.3);
      el.hidden = !at;
      if (at) el.style.transform = `translate(${Math.round(at.x - r.left)}px, ${Math.round(at.y - r.top)}px) translate(-50%, -50%)`;
    });
    this.gripped.forEach((g, i) => {
      const el = this.gripEls.children[i] as HTMLElement, at = this.screen(...g.at);
      el.hidden = !at;
      if (at) el.style.transform = `translate(${Math.round(at.x - r.left)}px, ${Math.round(at.y - r.top)}px) translate(-50%, -50%)`;
    });
  }

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.lens.resize(this.canvas.width, this.canvas.height);
    this.marks.resize(w, h); this.grid.resize(this.canvas.width / w);
    this.frameView(w, h);
    this.redraw();
  }

  private frameView(w: number, h: number) {
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.controls.setFov(upright(this.field, this.camera.aspect));
  }
}
