/**
 * Walking the way Counter-Strike does it, at its own speeds. Its maps are drawn 16 units to the foot,
 * so a unit is three quarters of an inch.
 */
const UNIT = 0.75;
/** How high your eyes are, in inches. */
export const EYE = { start: 53, least: 36, most: 76 };
/** A crouch takes them from 64 units to 46. */
const CROUCH = 46 / 64;
const RUN = 250 * UNIT, WALK = 0.52, DUCK = 0.34, ACCELERATE = 5.5, FRICTION = 5.2, STOP = 80 * UNIT;
const AIR = 12, AIR_MOST = 30 * UNIT, JUMP = 301.99 * UNIT, GRAVITY = 800 * UNIT, DUCK_SECS = 0.2;
/** How far the top of your head is above your eyes. */
export const CROWN = 5;
/** How fast the building camera flies at each of its speeds, in inches a second. Shift goes two and a half times as fast. */
export const SPEEDS = [48, 120, 264];
/** Degrees for each count from the mouse, at a sensitivity of 1. */
const YAW = 0.022;
export const SENSITIVITY = { start: 2.5, least: 0.1, most: 8 };
/** How much you see across the longer side of the screen, in degrees. */
export const FIELD = { start: 95, least: 60, most: 110 };
/** The same from top to bottom, which is how a camera counts it. */
export const upright = (field: number, aspect: number) => (aspect <= 1 ? field : (Math.atan(Math.tan((field * Math.PI) / 360) / aspect) * 360) / Math.PI);

export const turnBy = (counts: number, sensitivity: number) => (counts * YAW * sensitivity * Math.PI) / 180;

/** How fast you are going, how far off the ground, and how far into a crouch. */
export interface Body { vx: number; vy: number; up: number; vz: number; duck: number }
export const standing = (): Body => ({ vx: 0, vy: 0, up: 0, vz: 0, duck: 0 });
export interface Wish { x: number; y: number; walk: boolean; duck: boolean; jump: boolean }

const level = (eye: number, duck: number) => eye * (1 + (CROUCH - 1) * duck);
export const eyeOf = (b: Body, eye: number) => level(eye, b.duck) + b.up;
export const still = (b: Body, w: Wish) => !b.vx && !b.vy && !b.up && !b.vz && !w.x && !w.y && !w.jump && b.duck === Number(w.duck);

/** One short step in time. `x` and `y` of the wish point where you want to go on the plan, or are both 0. `roof` is the ceiling above you. */
export function stride(b: Body, w: Wish, dt: number, eye: number, roof = Infinity): Body {
  let { vx, vy, up, vz } = b;
  const duck = w.duck ? Math.min(1, b.duck + dt / DUCK_SECS) : Math.max(0, b.duck - dt / DUCK_SECS);
  if (w.jump && !up) vz = JUMP;
  const ground = !up && !vz, len = Math.hypot(w.x, w.y), most = RUN * (w.duck ? DUCK : w.walk ? WALK : 1);
  if (ground) {
    const speed = Math.hypot(vx, vy), left = Math.max(0, speed - Math.max(speed, STOP) * FRICTION * dt), k = speed ? left / speed : 0;
    vx *= k; vy *= k;
    if (Math.hypot(vx, vy) < 0.5 && !len) vx = vy = 0;
  }
  if (len) {
    const x = w.x / len, y = w.y / len, add = (ground ? most : Math.min(most, AIR_MOST)) - (vx * x + vy * y);
    if (add > 0) { const a = Math.min(add, (ground ? ACCELERATE : AIR) * dt * (ground ? RUN : most)); vx += x * a; vy += y * a; }
  }
  if (!ground) {
    vz -= GRAVITY * dt;
    up += vz * dt;
    const top = Math.max(0, roof - CROWN - level(eye, duck));
    if (up > top) { up = top; vz = Math.min(0, vz); }
    if (up <= 0) { up = 0; vz = 0; }
  }
  return { vx, vy, up, vz, duck };
}
