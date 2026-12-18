import * as THREE from 'three';
import type { CameraMode, CameraPose, CameraState, RoomCameraConfig, SavedCamera } from './types';

/**
 * One camera for a room editor: orbit, pan and zoom, looking around with the right button held, flying and walking with W A S D, an isometric view from above, fingers, and a game controller.
 * The left button alone never moves it, so that is free for picking and dragging things. In the isometric view it slides the plan along, unless something else takes it.
 *
 * The camera is always kept as a point it looks at (`targetPivot`), which way it faces and how far back it is, so the three can't drift apart.
 * Every gesture moves either that or a goal it eases toward. Nothing is made anew while it moves.
 */

const { clamp, degToRad } = THREE.MathUtils;
const TAU = Math.PI * 2, HALF = Math.PI / 2;
const LOOK_LIMIT = degToRad(85), POLE = 0.05, TOP = 0.001;
/**
 * From above, the camera is far back and takes in so little that it is all but flat, so it can change places with one that is.
 * It looks down at the angle that shows three sides of a cube alike, and tips between nearly level and straight down.
 */
const ISO = { fov: 8, pitch: -Math.asin(Math.tan(Math.PI / 6)), least: degToRad(-20), most: TOP - HALF, half: [0.5, 25], speed: 0.9 };
/** How far from eye level to the sky, in eye heights, still counts as standing somewhere rather than up over the house. */
const HIGH = 2;
const SPRINT = 2.5, NOTCH = 0.88, FLY_SPEED = { least: 0.5, most: 25 };
/** The farthest one event can say the mouse went. Browsers send a wild one now and then while they hold the pointer. */
const SPIKE = 150;
const DEADZONE = 0.15;
/** Pixels before a press counts as a drag, for a mouse and for a finger. */
const DRAG = { mouse: 3, touch: 8 };
const DOUBLE_TAP = { ms: 320, px: 30 };
/** Radians a second, with a stick all the way over. */
const STICK_TURN = { yaw: 2.6, pitch: 1.7 };
/** How close to the edge of the bounds and to the floor the camera gets, in meters. */
const PADDING = 0.1, FLOOR_PADDING = 0.15;
const MOVES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight']);
const CARDINALS = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];

/** The same direction as `to`, in the turn nearest `from`. */
const nearest = (from: number, to: number) => from + ((((to - from + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
/** Keep a value in its range, without a jump when it is already outside. */
const hold = (next: number, now: number, lo: number, hi: number) => clamp(next, Math.min(lo, now), Math.max(hi, now));
const ease = (t: number) => t * t * (3 - 2 * t);
const isPose = (x: THREE.Object3D | THREE.Box3 | CameraPose): x is CameraPose => !(x instanceof THREE.Box3) && !(x instanceof THREE.Object3D);

interface Finger { id: number; x: number; y: number }
interface Saved { pivot: THREE.Vector3; yaw: number; pitch: number; dist: number; mode: CameraMode }

export class RoomCameraController {
  /** The point the camera looks at and goes around. */
  readonly targetPivot = new THREE.Vector3();
  /** Number keys 1 to 4 face north, east, south and west. Off where the numbers do something else. */
  cardinalKeys = true;
  /** Q and E go down and up without the right button. Off where they do something else, and then they need it. */
  liftKeys = true;
  /** The way the isometric view faces, in radians around the Y axis. Null is the corner nearest the way you were facing. */
  isoYaw: number | null = null;
  private isoPitch = ISO.pitch;

  private readonly camera: THREE.PerspectiveCamera;
  private readonly dom: HTMLElement;
  private readonly doc: Document;
  private readonly win: Window;
  private readonly config: RoomCameraConfig;
  private targets: THREE.Object3D[];
  private readonly bounds = new THREE.Box3();
  private bounded = false;

  private readonly unit: number;
  private readonly floorY: number;
  private readonly damping: number;
  private readonly least: number;
  private readonly most: number;
  private readonly lookSpeed: number;
  private readonly glideSecs: number;
  private eye: number;
  private flySpeed: number;
  private fov: number;

  private state: CameraState = 'IDLE';
  private mode: CameraMode = 'ORBIT';
  private enabled = true;

  /* Where the camera is, and where it is easing to. */
  private yaw = 0;
  private pitch = 0;
  private dist = 1;
  private readonly goalPivot = new THREE.Vector3();
  private goalYaw = 0;
  private goalPitch = 0;
  private goalDist = 1;
  private readonly velocity = new THREE.Vector3();
  /** How fast your eyes are coming up or down to their height. */
  private rise = 0;
  /** You have moved since the pivot was last on something, so an orbit should first find what is ahead. */
  private stale = true;

  /* A glide from one place to another. */
  private readonly fromPos = new THREE.Vector3();
  private readonly toPos = new THREE.Vector3();
  private fromYaw = 0;
  private fromPitch = 0;
  private fromDist = 1;
  private fromFov = 0;
  private readonly fromPivot = new THREE.Vector3();
  /** Into or out of the isometric view, where how far back the camera is says nothing about how big things look. */
  private swing = false;
  private toYaw = 0;
  private toPitch = 0;
  private toDist = 1;
  private t = 0;
  private secs = 0;
  /** Where you were before the isometric view. */
  private readonly snapshot: Saved = { pivot: new THREE.Vector3(), yaw: 0, pitch: 0, dist: 1, mode: 'WALK' };
  private hasSnapshot = false;

  /* What is held down. */
  private readonly keys = new Set<string>();
  private looking = false;
  private travel = 0;
  private flown = false;
  /** The mouse button moving the camera, as a bit of `PointerEvent.buttons`. */
  private button = 0;
  private prevX = 0;
  private prevY = 0;
  private locked = false;
  private skipMove = false;
  private usedAlt = false;
  private readonly fingers: [Finger, Finger] = [{ id: -1, x: 0, y: 0 }, { id: -1, x: 0, y: 0 }];
  private dragged = false;
  private downX = 0;
  private downY = 0;
  private gap = 0;
  private midX = 0;
  private midY = 0;
  private tapAt = -Infinity;
  private tapX = 0;
  private tapY = 0;
  private moveX = 0;
  private moveY = 0;
  private turnX = 0;
  private turnY = 0;
  /** Sticks and arrow keys, rather than the mouse, are what is flying. */
  private steering = false;
  private padSprint = false;
  private padLift = 0;

  /* Scratch, made once. */
  private readonly forward = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly wish = new THREE.Vector3();
  private readonly pos = new THREE.Vector3();
  private readonly held = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private readonly way = new THREE.Vector3();
  private readonly ndc = new THREE.Vector2();
  private readonly stick = new THREE.Vector2();
  private readonly lookStick = new THREE.Vector2();
  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly ray = new THREE.Raycaster();
  private readonly hits: THREE.Intersection[] = [];
  private readonly box = new THREE.Box3();
  private readonly sphere = new THREE.Sphere();

  constructor(config: RoomCameraConfig) {
    this.config = config;
    this.camera = config.camera; this.dom = config.domElement; this.targets = config.raycastTargets;
    for (const l of config.raycastLayers ?? []) this.ray.layers.enable(l);
    this.doc = this.dom.ownerDocument; this.win = this.doc.defaultView as Window;
    this.unit = config.unitsPerMeter ?? 1;
    this.floorY = config.floorY ?? 0;
    this.eye = (config.eyeHeight ?? 1.65) * this.unit;
    this.flySpeed = clamp(config.baseFlySpeed ?? 4, FLY_SPEED.least, FLY_SPEED.most);
    this.damping = config.dampingFactor ?? 12;
    this.least = (config.minZoomDistance ?? 0.3) * this.unit;
    this.most = (config.maxZoomDistance ?? 40) * this.unit;
    this.lookSpeed = config.lookSpeed ?? 0.002;
    this.glideSecs = config.transitionSeconds ?? 0.35;
    this.fov = this.camera.fov;
    if (config.roomBounds) this.setRoomBounds(config.roomBounds);
    // Start from wherever the camera is, looking a couple of meters ahead.
    this.euler.setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.yaw = this.euler.y; this.pitch = clamp(this.euler.x, TOP - HALF, HALF - TOP); this.dist = 2 * this.unit;
    this.aimFrom(this.camera.position);
    this.settle();

    const { dom, doc, win } = this;
    dom.style.touchAction = 'none';
    dom.addEventListener('pointerdown', this.onDown);
    dom.addEventListener('pointermove', this.onMove);
    dom.addEventListener('pointerup', this.onUp);
    dom.addEventListener('pointercancel', this.onUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('mousedown', this.onMouseDown);
    dom.addEventListener('contextmenu', this.onMenu);
    doc.addEventListener('pointerlockchange', this.onLock);
    win.addEventListener('keydown', this.onKey);
    win.addEventListener('keyup', this.onKeyUp);
    win.addEventListener('blur', this.letGo);
  }

  dispose(): void {
    const { dom, doc, win } = this;
    this.letGo();
    dom.removeEventListener('pointerdown', this.onDown);
    dom.removeEventListener('pointermove', this.onMove);
    dom.removeEventListener('pointerup', this.onUp);
    dom.removeEventListener('pointercancel', this.onUp);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('mousedown', this.onMouseDown);
    dom.removeEventListener('contextmenu', this.onMenu);
    doc.removeEventListener('pointerlockchange', this.onLock);
    win.removeEventListener('keydown', this.onKey);
    win.removeEventListener('keyup', this.onKeyUp);
    win.removeEventListener('blur', this.letGo);
  }

  /* ---------- What it can be asked ---------- */

  getMode(): CameraMode { return this.mode; }
  getState(): CameraState { return this.state; }
  /** In meters a second. */
  getFlySpeed(): number { return this.flySpeed; }
  /** Radians around the Y axis. */
  getYaw(): number { return this.yaw; }
  /** The way it faces and what it looks at, or will once it gets where it is going. */
  getGoal(): { yaw: number; pitch: number; pivot: THREE.Vector3; half: number } {
    const going = this.state === 'TRANSITION', yaw = going ? this.toYaw : this.goalYaw, pitch = going ? this.toPitch : this.goalPitch, dist = going ? this.toDist : this.goalDist;
    const pivot = going ? this.held.copy(this.toPos).addScaledVector(this.facing(yaw, pitch), dist) : this.held.copy(this.goalPivot);
    return { yaw, pitch, pivot, half: dist * Math.tan(degToRad(this.mode === 'ISO' ? ISO.fov : this.fov) / 2) };
  }
  /** Radians up from level. */
  getPitch(): number { return this.pitch; }
  /** The browser is holding the pointer, so it doesn't run into the edge of the screen. */
  get isPointerLocked(): boolean { return this.locked; }
  /** The right button's last press looked around or flew, so letting go of it isn't a right click. */
  get flew(): boolean { return this.flown; }

  /* ---------- What it can be told ---------- */

  setEnabled(enabled: boolean): void {
    if (enabled === this.enabled) return;
    this.enabled = enabled;
    if (enabled) return;
    this.endDrag(); this.keys.clear();
    this.moveX = this.moveY = this.turnX = this.turnY = 0;
    this.velocity.set(0, 0, 0);
    if (this.state === 'TOUCH') this.state = 'IDLE';
  }

  setRoomBounds(bounds: THREE.Box3): void { this.bounds.copy(bounds); this.bounded = !bounds.isEmpty(); }
  setRaycastTargets(targets: THREE.Object3D[]): void { this.targets = targets; }
  /** In meters. */
  setEyeHeight(height: number): void { this.eye = height * this.unit; }
  /** In meters a second. */
  setFlySpeed(speed: number): void { this.flySpeed = clamp(speed, FLY_SPEED.least, FLY_SPEED.most); }
  /** How much the camera takes in from top to bottom, in degrees, everywhere but in the isometric view. */
  setFov(fov: number): void { this.fov = fov; if (this.mode !== 'ISO' && this.state !== 'TRANSITION') this.lens(fov); }
  /** Half of how much shows from top to bottom, in the scene's units, at what it looks at. */
  getHalf(): number { return this.dist * Math.tan(degToRad(this.camera.fov) / 2); }
  /** How far the camera is from what it looks at. */
  getDistance(): number { return this.dist; }
  /** The isometric view is up, and not still on its way there. */
  get isFlat(): boolean { return this.mode === 'ISO' && this.state !== 'TRANSITION'; }
  /** Push right and forward, from -1 to 1, the way a stick does. */
  setMoveInput(right: number, ahead: number): void { this.moveX = right; this.moveY = ahead; }
  /** Turn right and look up, from -1 to 1. */
  setTurnInput(right: number, upward: number): void { this.turnX = right; this.turnY = upward; }

  setMode(mode: CameraMode): void {
    if (mode === this.mode) return;
    if (mode === 'ISO') this.goAbove();
    else if (this.mode === 'ISO' && this.hasSnapshot && this.snapshot.mode === mode) this.comeBack();
    else if (mode === 'WALK') this.goWalking();
    else this.goFree();
  }

  /** T: up over the house, or back to where you were. */
  toggleIso(): void { this.setMode(this.mode !== 'ISO' ? 'ISO' : this.hasSnapshot ? this.snapshot.mode : 'WALK'); }
  /** G: onto your feet, or off them. */
  toggleWalk(): void { if (this.mode === 'WALK') this.goFree(); else this.goWalking(); }

  setOrbitPivot(point: THREE.Vector3, smooth = true): void {
    if (this.mode === 'ISO') { this.isoTo(point, undefined, smooth ? this.glideSecs : 0); return; }
    this.held.copy(this.where());
    this.moveTo(this.held, point, smooth ? this.glideSecs : 0);
    this.stale = false;
  }

  /** Go and look at a point from a place. 0 seconds cuts straight there. */
  moveTo(position: THREE.Vector3, target: THREE.Vector3, secs = this.glideSecs): void {
    if (this.mode === 'ISO') { this.isoTo(target, undefined, secs); return; }
    this.way.subVectors(target, position);
    const d = this.way.length();
    this.toYaw = this.yaw; this.toPitch = this.pitch;
    if (d > 1e-6) { this.toYaw = nearest(this.yaw, Math.atan2(-this.way.x, -this.way.z)); this.toPitch = clamp(Math.asin(clamp(this.way.y / d, -1, 1)), TOP - HALF, HALF - TOP); }
    this.toPos.copy(position); this.toDist = clamp(d, this.least, this.most);
    this.glide(secs);
    this.stale = true;
  }

  /** In the isometric view, put a spot in the middle, with this much showing from the middle up. The way it faces stays the same, unless it is given. */
  isoTo(center: THREE.Vector3, half?: number, secs = this.glideSecs, yaw?: number): void {
    this.toYaw = yaw === undefined ? this.goalYaw : nearest(this.yaw, yaw); this.toPitch = this.goalPitch;
    this.toDist = half === undefined ? this.goalDist : this.isoDist(half);
    this.spot.set(center.x, this.floorY, center.z);
    this.toPos.copy(this.spot).addScaledVector(this.facing(this.toYaw, this.toPitch), -this.toDist);
    this.glide(secs);
    this.stale = false;
  }

  /** Turn to face a way, around the pivot, or where you stand on foot. */
  setYaw(yaw: number, secs = this.glideSecs): void {
    this.toYaw = nearest(this.yaw, yaw); this.toPitch = this.pitch; this.toDist = this.dist;
    if (this.mode === 'WALK') this.toPos.copy(this.where());
    else this.toPos.copy(this.targetPivot).addScaledVector(this.facing(this.toYaw, this.toPitch), -this.toDist);
    if (this.mode === 'ISO') this.isoYaw = this.toYaw;
    this.glide(secs);
  }

  /** Back up from something, the way you are facing, until all of it is in view. Null is the whole of the bounds. */
  frameObject(object: THREE.Object3D | null): void {
    if (object) { object.updateWorldMatrix(true, true); this.frameBox(this.box.setFromObject(object)); } else if (this.bounded) this.frameBox(this.bounds);
  }

  frameBox(box: THREE.Box3): void {
    if (box.isEmpty()) return;
    box.getBoundingSphere(this.sphere);
    // On a tall screen the sides run out first.
    if (this.mode === 'ISO') { this.isoTo(this.sphere.center, (this.sphere.radius * 1.35) / Math.min(1, this.camera.aspect)); return; }
    const fov = degToRad(this.fov), across = 2 * Math.atan(Math.tan(fov / 2) * this.camera.aspect), walk = this.mode === 'WALK';
    const d = clamp((this.sphere.radius / Math.sin(Math.min(fov, across) / 2)) * 1.35, this.least, this.most);
    this.held.copy(this.sphere.center).addScaledVector(this.facing(this.yaw, walk ? 0 : this.pitch), -d);
    if (walk) this.held.y = this.floorY + this.eye;
    this.moveTo(this.held, this.sphere.center);
    this.stale = false;
  }

  serializeState(): SavedCamera {
    const p = this.camera.position, t = this.targetPivot;
    return { position: [p.x, p.y, p.z], target: [t.x, t.y, t.z], mode: this.mode };
  }

  restoreState(state: { position: [number, number, number]; target: [number, number, number]; mode?: CameraMode }): void {
    this.hasSnapshot = false;
    if (state.mode) this.become(state.mode);
    this.moveTo(this.held.fromArray(state.position), this.spot.fromArray(state.target), 0);
  }

  /* ---------- Every frame ---------- */

  update(deltaTime: number): void {
    const dt = Math.min(deltaTime, 0.1), k = 1 - Math.exp(-this.damping * dt);
    this.steer();
    if (this.state === 'TRANSITION') { this.step(dt); this.place(); return; }
    if (this.steering) {
      const s = this.lookStick, x = this.turnX + s.x * Math.abs(s.x), y = this.turnY - s.y * Math.abs(s.y);
      if (x || y) this.turnHead(-x * STICK_TURN.yaw * dt, y * STICK_TURN.pitch * dt);
    }
    this.travelBy(dt, k);
    if (this.mode === 'WALK') this.spring(dt);
    this.targetPivot.lerp(this.goalPivot, k);
    this.yaw += (this.goalYaw - this.yaw) * k; this.pitch += (this.goalPitch - this.pitch) * k; this.dist += (this.goalDist - this.dist) * k;
    const close = this.unit * 1e-4;
    if (this.targetPivot.distanceToSquared(this.goalPivot) < close * close && Math.abs(this.yaw - this.goalYaw) + Math.abs(this.pitch - this.goalPitch) < 1e-5 && Math.abs(this.dist - this.goalDist) < close) {
      this.targetPivot.copy(this.goalPivot); this.yaw = this.goalYaw; this.pitch = this.goalPitch; this.dist = this.goalDist;
    }
    this.confine(this.goalPivot, this.goalYaw, this.goalPitch, this.goalDist);
    this.confine(this.targetPivot, this.yaw, this.pitch, this.dist);
    const want = this.mode === 'ISO' ? ISO.fov : this.fov, off = want - this.camera.fov;
    if (off) this.lens(Math.abs(off) < 0.02 ? want : this.camera.fov + off * k);
    this.place();
  }

  /** What the sticks say, and whether anyone is pushing one. */
  private steer() {
    this.stick.set(0, 0); this.lookStick.set(0, 0); this.padLift = 0; this.padSprint = false;
    if (this.enabled && this.config.enableGamepad !== false) {
      const pads = this.win.navigator.getGamepads?.();
      if (pads) for (let i = 0; i < pads.length; i++) {
        const g = pads[i];
        if (!g || g.mapping !== 'standard') continue;
        this.push(this.stick, g.axes[0] ?? 0, g.axes[1] ?? 0); this.push(this.lookStick, g.axes[2] ?? 0, g.axes[3] ?? 0);
        this.padLift = (g.buttons[7]?.value ?? 0) - (g.buttons[6]?.value ?? 0);
        if (Math.abs(this.padLift) < 0.05) this.padLift = 0;
        this.padSprint = !!g.buttons[4]?.pressed;
        break;
      }
    }
    const pushed = this.enabled && (this.stick.lengthSq() > 0 || this.lookStick.lengthSq() > 0 || this.padLift !== 0 || this.moveX !== 0 || this.moveY !== 0 || this.turnX !== 0 || this.turnY !== 0);
    if (pushed) {
      this.interrupt();
      if (this.state === 'IDLE') this.state = 'FLY';
    } else if (this.steering && this.state === 'FLY' && !this.looking) this.state = 'IDLE';
    this.steering = pushed;
  }

  /** A stick, with the slack in its middle taken out. */
  private push(out: THREE.Vector2, x: number, y: number) {
    const far = Math.hypot(x, y);
    if (far < DEADZONE) out.set(0, 0); else out.set(x, y).multiplyScalar(Math.min(1, (far - DEADZONE) / (1 - DEADZONE)) / far);
  }

  private travelBy(dt: number, k: number) {
    // W A S D always move. Q and E need the button only where they do something else.
    const { keys, wish } = this, iso = this.mode === 'ISO', lifts = this.looking || this.liftKeys;
    const right = Number(keys.has('KeyD')) - Number(keys.has('KeyA')) + this.moveX + this.stick.x;
    const ahead = Number(keys.has('KeyW')) - Number(keys.has('KeyS')) + this.moveY - this.stick.y;
    const lift = this.mode !== 'ORBIT' ? 0 : (lifts ? Number(keys.has('KeyE')) - Number(keys.has('KeyQ')) : 0) + this.padLift;
    // On foot and from above, forward is level however far up or down you look.
    wish.copy(this.facing(this.yaw, this.mode === 'ORBIT' ? this.pitch : 0)).multiplyScalar(ahead).addScaledVector(this.right(this.yaw), right);
    wish.y += lift;
    if (wish.lengthSq() > 1) wish.normalize();
    const moving = wish.lengthSq() > 0, v = this.velocity;
    if (!moving && !v.lengthSq()) return;
    const fast = keys.has('ShiftLeft') || keys.has('ShiftRight') || this.padSprint;
    // Over the plan, as fast for how much of it shows.
    v.lerp(wish.multiplyScalar((iso ? this.getHalf() * ISO.speed : this.flySpeed * this.unit) * (fast ? SPRINT : 1)), k);
    if (!moving && v.lengthSq() < (0.01 * this.unit) ** 2) { v.set(0, 0, 0); return; }
    this.targetPivot.addScaledVector(v, dt); this.goalPivot.addScaledVector(v, dt);
    this.stale = !iso;
  }

  /** Bring your eyes to their height without overshooting it, however long the frame was. */
  private spring(dt: number) {
    const off = this.where().y - (this.floorY + this.eye);
    if (Math.abs(off) < 1e-4 * this.unit && Math.abs(this.rise) < 1e-3 * this.unit) { this.rise = 0; this.targetPivot.y -= off; this.goalPivot.y -= off; return; }
    const w = this.damping, fade = Math.exp(-w * dt), pull = (this.rise + w * off) * dt, by = (off + pull) * fade - off;
    this.rise = (this.rise - w * pull) * fade;
    this.targetPivot.y += by; this.goalPivot.y += by;
  }

  /** Slide along whatever is in the way: each direction is held by itself, and what you look at comes along. */
  private confine(pivot: THREE.Vector3, yaw: number, pitch: number, dist: number) {
    // From above the camera is far outside, so it is the middle of the picture that stays in, on the floor.
    if (this.mode === 'ISO') { if (this.bounded) this.bounds.clampPoint(pivot, pivot); pivot.y = this.floorY; return; }
    if (!this.bounded) return;
    const { min, max } = this.bounds, pad = PADDING * this.unit, p = this.pos.copy(pivot).addScaledVector(this.facing(yaw, pitch), -dist);
    pivot.x += clamp(p.x, min.x + pad, max.x - pad) - p.x;
    pivot.y += clamp(p.y, min.y + FLOOR_PADDING * this.unit, max.y - pad) - p.y;
    pivot.z += clamp(p.z, min.z + pad, max.z - pad) - p.z;
  }

  private place() {
    this.camera.position.copy(this.where());
    this.camera.quaternion.setFromEuler(this.euler.set(this.pitch, this.yaw, 0, 'YXZ'));
  }

  private lens(fov: number) { if (this.camera.fov === fov) return; this.camera.fov = fov; this.camera.updateProjectionMatrix(); }

  /* ---------- Directions ---------- */

  /** Where the camera is, from what it looks at. */
  private where() { return this.pos.copy(this.targetPivot).addScaledVector(this.facing(this.yaw, this.pitch), -this.dist); }
  private facing(yaw: number, pitch: number) { const c = Math.cos(pitch); return this.forward.set(-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c); }
  private right(yaw: number) { return this.side.set(Math.cos(yaw), 0, -Math.sin(yaw)); }
  /** Keep the camera at a point, and put the pivot ahead of it. */
  private aimFrom(at: THREE.Vector3) { this.targetPivot.copy(at).addScaledVector(this.facing(this.yaw, this.pitch), this.dist); }
  /** Stop easing: be where you are. */
  private settle() { this.goalPivot.copy(this.targetPivot); this.goalYaw = this.yaw; this.goalPitch = this.pitch; this.goalDist = this.dist; }

  /* ---------- Gliding ---------- */

  /** Off to `toPos`, facing `toYaw` and `toPitch`. */
  private glide(secs: number) {
    this.endDrag();
    this.velocity.set(0, 0, 0); this.rise = 0;
    this.swing = (this.camera.fov < ISO.fov * 1.5) !== (this.mode === 'ISO');
    this.fromPos.copy(this.where()); this.fromPivot.copy(this.targetPivot); this.fromYaw = this.yaw; this.fromPitch = this.pitch; this.fromDist = this.dist; this.fromFov = this.camera.fov;
    this.t = 0; this.secs = secs; this.state = 'TRANSITION';
    if (secs <= 0) { this.step(1); this.place(); }
  }

  /** Be at the end of a glide now. */
  finish(): void { if (this.state !== 'TRANSITION') return; this.secs = 0; this.step(1); this.place(); }

  private step(dt: number) {
    this.t = this.secs > 0 ? Math.min(1, this.t + dt / this.secs) : 1;
    const q = ease(this.t), want = this.mode === 'ISO' ? ISO.fov : this.fov;
    this.yaw = this.fromYaw + (this.toYaw - this.fromYaw) * q; this.pitch = this.fromPitch + (this.toPitch - this.fromPitch) * q; this.dist = this.fromDist + (this.toDist - this.fromDist) * q;
    if (this.swing || this.mode === 'ISO') {
      // What it looks at slides over, and the camera backs away by the same share of the way there at every moment, taking in less as it goes.
      const flat = (fov: number) => Math.tan(degToRad(fov) / 2), a = flat(this.fromFov), b = flat(want);
      this.dist = this.fromDist * (this.toDist / this.fromDist) ** q;
      this.targetPivot.copy(this.toPos).addScaledVector(this.facing(this.toYaw, this.toPitch), this.toDist);
      this.targetPivot.lerpVectors(this.fromPivot, this.targetPivot, q);
      this.lens(this.t >= 1 ? want : (2 * Math.atan(a * (b / a) ** q) * 180) / Math.PI);
    } else {
      this.aimFrom(this.pos.lerpVectors(this.fromPos, this.toPos, q));
      this.lens(this.fromFov + (want - this.fromFov) * q);
    }
    if (this.t >= 1) { this.settle(); this.state = 'IDLE'; }
  }

  /** You took over, so a glide stops where it is. Into or out of the isometric view there is no stopping halfway, so it is done at once. */
  private interrupt() {
    if (this.state !== 'TRANSITION') return;
    if (this.swing) { this.finish(); return; }
    this.state = 'IDLE'; this.settle(); this.stale = this.mode !== 'ISO';
  }

  /* ---------- Ways of getting around ---------- */

  private become(mode: CameraMode) { if (mode === this.mode) return; this.mode = mode; this.rise = 0; this.config.onModeChange?.(mode); }

  /** How far back the camera is to show this much. */
  private isoDist(half: number) { const [lo, hi] = this.isoLimits(); return clamp(half, lo, hi) / Math.tan(degToRad(ISO.fov) / 2); }
  private isoLimits() { return this.config.isoHalf ?? [ISO.half[0] * this.unit, ISO.half[1] * this.unit]; }

  /** Up over a corner of the house, looking down on all of it. Where you were is kept to come back to. */
  private goAbove() {
    this.interrupt();
    if (this.stale) this.findDepth();
    const s = this.snapshot;
    s.pivot.copy(this.targetPivot); s.yaw = this.yaw; s.pitch = this.pitch; s.dist = this.dist; s.mode = this.mode;
    this.hasSnapshot = true;
    this.become('ISO');
    // A corner is halfway between two quarter turns.
    this.toYaw = nearest(this.yaw, this.isoYaw ?? Math.round((this.yaw - HALF / 2) / HALF) * HALF + HALF / 2); this.toPitch = this.isoPitch;
    const start = this.config.isoFrame?.(this.toYaw, this.toPitch);
    if (start) this.spot.copy(start.center); else if (this.bounded) this.bounds.getCenter(this.spot); else this.spot.copy(this.targetPivot);
    this.spot.y = this.floorY;
    this.toDist = this.isoDist(start?.half ?? (this.bounded ? this.bounds.getSize(this.held).setY(0).length() / 2 / Math.min(1, this.camera.aspect) : 6 * this.unit));
    this.toPos.copy(this.spot).addScaledVector(this.facing(this.toYaw, this.toPitch), -this.toDist);
    this.glide(this.glideSecs);
    this.stale = false;
  }

  private comeBack() {
    const s = this.snapshot;
    this.hasSnapshot = false;
    this.become(s.mode);
    this.toYaw = nearest(this.yaw, s.yaw); this.toPitch = s.pitch; this.toDist = s.dist;
    this.toPos.copy(s.pivot).addScaledVector(this.facing(s.yaw, s.pitch), -s.dist);
    this.glide(this.glideSecs);
  }

  /** Onto your feet: where you are, or where you were looking when you are up over the house. */
  private goWalking() {
    this.interrupt();
    const high = this.mode === 'ISO' || this.where().y > this.floorY + this.eye * HIGH;
    this.hasSnapshot = false;
    this.become('WALK');
    if (!high) return;
    this.toPos.copy(this.targetPivot); this.toPos.y = this.floorY + this.eye;
    this.config.clearSpot?.(this.toPos);
    this.toYaw = this.yaw; this.toPitch = 0; this.toDist = 2 * this.unit;
    this.glide(this.glideSecs);
    this.stale = true;
  }

  /** Off your feet. From the isometric view, it is the same view with what is farther away smaller. */
  private goFree() {
    const above = this.mode === 'ISO', half = this.getHalf();
    this.interrupt();
    this.hasSnapshot = false;
    this.become('ORBIT');
    if (!above) return;
    this.toYaw = this.yaw; this.toPitch = this.pitch; this.toDist = clamp(half / Math.tan(degToRad(this.fov) / 2), this.least, this.most);
    this.toPos.copy(this.targetPivot).addScaledVector(this.facing(this.toYaw, this.toPitch), -this.toDist);
    this.glide(this.glideSecs);
  }

  private frame() {
    const what = this.config.frameTarget?.() ?? null;
    if (!what) this.frameObject(null);
    else if (isPose(what)) this.moveTo(what.position, what.target);
    else if (what instanceof THREE.Box3) this.frameBox(what);
    else this.frameObject(what);
  }

  /* ---------- Gestures ---------- */

  /** Turn your head where it is. From above, the plan turns about the middle of the picture. */
  private turnHead(yaw: number, pitch: number) {
    if (this.mode === 'ISO') { this.yaw += yaw; this.pitch = clamp(this.pitch + pitch, ISO.most, ISO.least); this.settle(); this.keepIso(); return; }
    this.held.copy(this.where());
    this.yaw += yaw;
    this.pitch = hold(this.pitch + pitch, this.pitch, -LOOK_LIMIT, LOOK_LIMIT);
    this.aimFrom(this.held);
    this.settle(); this.stale = true;
  }

  private orbit(dx: number, dy: number) {
    const k = TAU / (this.dom.clientHeight || 1);
    this.goalYaw -= dx * k;
    // On foot your eyes stay at their height, so that only goes around.
    if (this.mode === 'ISO') { this.goalPitch = clamp(this.goalPitch - dy * k, ISO.most, ISO.least); this.keepIso(); } else if (this.mode === 'ORBIT') this.goalPitch = hold(this.goalPitch - dy * k, this.goalPitch, POLE - HALF, (this.config.preventSubFloorOrbit ? Math.PI * 0.49 : Math.PI - POLE) - HALF);
  }

  /** The isometric view comes back the way it was turned. */
  private keepIso() { this.isoYaw = this.goalYaw; this.isoPitch = this.goalPitch; }

  /** Slide along with the pointer, so what is under it stays under it. */
  private pan(dx: number, dy: number) {
    const k = (2 * this.dist * Math.tan(degToRad(this.camera.fov) / 2)) / (this.dom.clientHeight || 1);
    this.way.copy(this.right(this.yaw)).multiplyScalar(-dx * k);
    // From above it slides along the floor, which is farther up the screen than it looks.
    if (this.mode === 'ISO') this.way.addScaledVector(this.facing(this.yaw, 0), (dy * k) / -Math.sin(this.pitch)); else if (this.mode !== 'WALK') this.way.addScaledVector(this.up.set(Math.sin(this.yaw) * Math.sin(this.pitch), Math.cos(this.pitch), Math.cos(this.yaw) * Math.sin(this.pitch)), dy * k);
    this.targetPivot.add(this.way); this.goalPivot.add(this.way);
  }

  /** Toward what is under the pointer, or away from it, by 12% of the way a notch. */
  private zoom(notches: number, x: number, y: number) {
    if (this.mode === 'ISO') { this.isoZoom(NOTCH ** notches, x, y); return; }
    if (this.stale) this.findDepth();
    const hit = this.cast(x, y), inward = notches > 0, f = this.facing(this.goalYaw, this.goalPitch), from = this.spot.copy(this.goalPivot).addScaledVector(f, -this.goalDist), way = this.way;
    let far = this.goalDist;
    if (hit && inward) { way.subVectors(hit.point, from); far = way.length(); way.divideScalar(far || 1); } else if (hit) { way.copy(this.ray.ray.direction); far = Math.max(far, hit.distance); } else way.copy(f);
    let step = far * (1 - NOTCH ** notches);
    step = inward ? clamp(step, 0, Math.max(0, far - this.least)) : Math.min(0, Math.max(step, far - this.most));
    const along = way.dot(f);
    this.goalDist = clamp(hit && inward ? along * (far - step) : this.goalDist - step * along, this.least, this.most);
    if (this.mode === 'WALK') way.y = 0;
    this.goalPivot.copy(from).addScaledVector(way, step).addScaledVector(f, this.goalDist);
  }

  /** Show more or less, keeping the spot on the floor under the pointer where it is. */
  private isoZoom(by: number, x: number, y: number) {
    const t = Math.tan(degToRad(ISO.fov) / 2), [lo, hi] = this.isoLimits(), was = this.goalDist * t, now = clamp(was * by, Math.min(lo, was), Math.max(hi, was));
    this.goalDist = now / t;
    this.goalPivot.add(this.fromMiddle(x, y, was - now));
  }

  /** How far along the floor a point on the screen is from the middle of the isometric view, when this much shows from the middle up. */
  private fromMiddle(x: number, y: number, half: number) {
    const r = this.dom.getBoundingClientRect(), across = (((x - r.left) / r.width) * 2 - 1) * this.camera.aspect * half, up = ((1 - ((y - r.top) / r.height) * 2) * half) / -Math.sin(this.goalPitch);
    return this.way.copy(this.right(this.goalYaw)).multiplyScalar(across).addScaledVector(this.facing(this.goalYaw, 0), up);
  }

  /** Two fingers apart or together: come closer to the pivot or back away. */
  private pinch(by: number) {
    if (this.mode === 'ISO') { this.isoZoom(by, this.midX, this.midY); this.targetPivot.copy(this.goalPivot); this.dist = this.goalDist; return; }
    const next = clamp(this.dist * by, this.least, this.most), step = this.dist - next;
    this.held.copy(this.where());
    this.way.copy(this.forward);
    if (this.mode === 'WALK') this.way.y = 0;
    this.held.addScaledVector(this.way, step);
    this.dist = next;
    this.aimFrom(this.held); this.settle();
  }

  /** Look at what was tapped, from 30% closer. */
  private doubleTap(x: number, y: number) {
    if (this.mode === 'ISO') {
      const half = this.getHalf();
      this.isoTo(this.fromMiddle(x, y, half).add(this.goalPivot), half * 0.7);
      return;
    }
    const hit = this.cast(x, y);
    if (!hit) return;
    this.spot.copy(hit.point);
    this.held.copy(this.where());
    const far = this.way.subVectors(this.spot, this.held).length();
    this.way.multiplyScalar(clamp(1 - this.least / (far || 1), 0, 0.3));
    if (this.mode === 'WALK') this.way.y = 0;
    this.held.add(this.way);
    this.moveTo(this.held, this.spot);
    this.stale = false;
  }

  /* ---------- What is there ---------- */

  /** The nearest thing showing under a point on the screen. */
  private cast(x: number, y: number): THREE.Intersection | undefined {
    const r = this.dom.getBoundingClientRect();
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(this.ndc.set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), this.camera);
    return this.first();
  }

  private first(): THREE.Intersection | undefined {
    this.hits.length = 0;
    this.ray.intersectObjects(this.targets, true, this.hits);
    for (const h of this.hits) { let o: THREE.Object3D | null = h.object; while (o?.visible) o = o.parent; if (!o) return h; }
    return undefined;
  }

  /** Put the pivot on whatever is straight ahead, without moving the camera. */
  private findDepth() {
    this.held.copy(this.where());
    this.ray.set(this.held, this.facing(this.yaw, this.pitch));
    const hit = this.first();
    if (hit) { this.dist = clamp(hit.distance, this.least, this.most); this.aimFrom(this.held); }
    this.settle(); this.stale = false;
  }

  /* ---------- The mouse ---------- */

  private readonly onMenu = (e: Event) => e.preventDefault();
  /** The middle button would start the browser's own scrolling. */
  private readonly onMouseDown = (e: MouseEvent) => { if (e.button === 1) e.preventDefault(); };

  private readonly onDown = (e: PointerEvent) => {
    if (e.pointerType === 'touch') { this.fingerDown(e); return; }
    if (!this.enabled) return;
    this.interrupt();
    this.prevX = e.clientX; this.prevY = e.clientY; this.travel = 0; this.skipMove = false;
    // From above, the left button slides the plan, and the right one goes around it.
    if (this.mode === 'ISO' && (e.button === 2 || (e.button === 0 && !e.altKey))) {
      this.settle(); this.velocity.set(0, 0, 0); this.flown = false;
      this.state = e.button === 2 ? 'ORBIT' : 'PAN'; this.button = e.button === 2 ? 2 : 1;
    } else if (e.button === 2) { this.settle(); this.looking = true; this.flown = false; this.state = 'FLY'; this.button = 2; } else if (e.button === 1 || (e.button === 0 && e.altKey)) {
      if (this.stale) this.findDepth();
      this.velocity.set(0, 0, 0);
      this.state = e.shiftKey ? 'PAN' : 'ORBIT'; this.button = e.button === 1 ? 4 : 1;
      if (e.button === 0) this.usedAlt = true;
    } else return;
    this.capture(e.pointerId);
  };

  private capture(id: number) { try { this.dom.setPointerCapture(id); } catch { /* The pointer is already gone, or the browser is holding it. */ } }

  private readonly onMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') { this.fingerMove(e); return; }
    if (!this.button) return;
    // With another button down too, letting go of this one only shows here.
    if (!(e.buttons & this.button)) { this.endDrag(); return; }
    const x = this.locked ? e.movementX : e.clientX - this.prevX, y = this.locked ? e.movementY : e.clientY - this.prevY;
    this.prevX = e.clientX; this.prevY = e.clientY;
    if (this.skipMove) { this.skipMove = false; return; }
    const dx = clamp(x, -SPIKE, SPIKE), dy = clamp(y, -SPIKE, SPIKE);
    if (this.state === 'ORBIT') {
      if (this.button === 2 && !this.flown) { this.travel += Math.hypot(dx, dy); if (this.travel < DRAG.mouse) return; this.flown = true; }
      this.orbit(dx, dy);
    } else if (this.state === 'PAN') this.pan(dx, dy);
    else if (this.looking) {
      this.travel += Math.hypot(dx, dy);
      // A right click that barely moved is still a click.
      if (!this.flown && this.travel < DRAG.mouse) return;
      this.startFlying();
      this.turnHead(-dx * this.lookSpeed, -dy * this.lookSpeed);
    }
  };

  private readonly onUp = (e: PointerEvent) => { if (e.pointerType === 'touch') this.fingerUp(e); else this.endDrag(); };

  /** Ask the browser to hold the pointer, so looking around never runs out of desk. Where it won't, the pointer's own moves do. */
  private startFlying() {
    if (this.flown) return;
    this.flown = true;
    if (this.locked || !this.dom.requestPointerLock) return;
    try { Promise.resolve(this.dom.requestPointerLock()).catch(() => {}); } catch { /* Not allowed here. */ }
  }

  private endDrag() {
    if (this.button) { this.button = 0; if (this.state !== 'TRANSITION') this.state = 'IDLE'; }
    this.looking = false;
    if (this.locked) this.doc.exitPointerLock();
  }

  private readonly onLock = () => {
    this.locked = this.doc.pointerLockElement === this.dom;
    this.skipMove = true;
    // The button was let go before the browser got around to it.
    if (this.locked && !this.looking) this.doc.exitPointerLock();
  };

  private readonly onWheel = (e: WheelEvent) => {
    if (e.defaultPrevented || !this.enabled) return;
    e.preventDefault();
    const d = e.deltaY || e.deltaX;
    if (!d) return;
    if (this.looking) {
      this.flown = true;
      this.setFlySpeed(this.flySpeed * (d < 0 ? 1.15 : 0.85));
      this.config.onSpeedChange?.(this.flySpeed);
      return;
    }
    this.interrupt();
    // One notch of a wheel is about 100 pixels or 3 lines. A trackpad sends many small parts of one.
    this.zoom(clamp(-d / (e.deltaMode === 1 ? 3 : e.deltaMode === 2 ? 1 : 100), -2, 2), e.clientX, e.clientY);
  };

  /* ---------- Keys ---------- */

  private typing() {
    const el = this.doc.activeElement as HTMLElement | null;
    return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  }

  private readonly onKey = (e: KeyboardEvent) => {
    if (!this.enabled || e.ctrlKey || e.metaKey || this.typing()) return;
    if (MOVES.has(e.code)) {
      this.keys.add(e.code);
      if (/^Key[WASD]$/.test(e.code) || (this.liftKeys && /^Key[QE]$/.test(e.code))) this.interrupt();
      if (this.looking) { e.preventDefault(); if (e.code.startsWith('Key')) this.startFlying(); }
      return;
    }
    if (e.altKey || e.repeat || e.defaultPrevented) return;
    const way = this.cardinalKeys ? CARDINALS.indexOf(e.code) : -1;
    if (e.code === 'KeyF') this.frame();
    else if (e.code === 'KeyG') this.toggleWalk();
    else if (e.code === 'KeyT') this.toggleIso();
    // Yaw goes counterclockwise, and north, east, south and west go clockwise.
    else if (way >= 0) this.setYaw((this.config.northYaw ?? 0) - way * HALF);
    else return;
    e.preventDefault();
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    // Letting go of Alt after an orbit would open the browser's menu.
    if (e.key === 'Alt' && this.usedAlt) { this.usedAlt = false; e.preventDefault(); }
  };

  /** The window lost the keyboard, so nothing is held any more. */
  private readonly letGo = () => {
    this.keys.clear(); this.endDrag();
    this.moveX = this.moveY = this.turnX = this.turnY = 0;
    this.fingers[0].id = this.fingers[1].id = -1;
    if (this.state === 'TOUCH') this.state = 'IDLE';
  };

  /* ---------- Fingers ---------- */

  private get touching() { return Number(this.fingers[0].id >= 0) + Number(this.fingers[1].id >= 0); }
  private finger(id: number) { const [a, b] = this.fingers; return a.id === id ? a : b.id === id ? b : undefined; }

  /** Fingers are followed even while something else has hold of them, so a second one can start a pinch. */
  private fingerDown(e: PointerEvent) {
    const f = this.finger(-1);
    if (!f) return;
    f.id = e.pointerId; f.x = e.clientX; f.y = e.clientY;
    if (this.touching === 1) { this.dragged = false; this.downX = e.clientX; this.downY = e.clientY; } else { this.dragged = true; this.spread(); }
    if (!this.enabled) return;
    this.interrupt();
    if (this.stale) this.findDepth(); else this.settle();
    this.state = 'TOUCH';
    this.capture(e.pointerId);
  }

  private spread() {
    const [a, b] = this.fingers;
    this.gap = Math.hypot(a.x - b.x, a.y - b.y); this.midX = (a.x + b.x) / 2; this.midY = (a.y + b.y) / 2;
  }

  private fingerMove(e: PointerEvent) {
    const f = this.finger(e.pointerId);
    if (!f) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y, two = this.touching === 2;
    if (!two && !this.dragged && Math.hypot(e.clientX - this.downX, e.clientY - this.downY) < DRAG.touch) return;
    f.x = e.clientX; f.y = e.clientY;
    // The drag starts from here, so it doesn't jump by as far as it took to count as one.
    if (!this.dragged) { this.dragged = true; return; }
    if (!this.enabled) return;
    if (two) {
      const gap = this.gap, x = this.midX, y = this.midY;
      this.spread();
      if (gap > 10 && this.gap > 10) this.pinch(gap / this.gap);
      this.pan(this.midX - x, this.midY - y);
    } else if (this.mode === 'WALK') {
      // The room comes along with your finger.
      const k = (degToRad(this.camera.fov) / (this.dom.clientHeight || 1)) * 1.5;
      this.turnHead(dx * k, dy * k);
    } else this.orbit(dx, dy);
  }

  private fingerUp(e: PointerEvent) {
    const f = this.finger(e.pointerId);
    if (!f) return;
    f.id = -1;
    if (this.touching) return;
    if (this.state === 'TOUCH') this.state = 'IDLE';
    if (this.dragged || e.type === 'pointercancel' || !this.enabled) { this.tapAt = -Infinity; return; }
    if (e.timeStamp - this.tapAt < DOUBLE_TAP.ms && Math.hypot(e.clientX - this.tapX, e.clientY - this.tapY) < DOUBLE_TAP.px) { this.tapAt = -Infinity; this.doubleTap(e.clientX, e.clientY); return; }
    this.tapAt = e.timeStamp; this.tapX = e.clientX; this.tapY = e.clientY;
  }
}
