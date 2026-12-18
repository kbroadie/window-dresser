import * as THREE from 'three';
import { shade } from '../model/color';
import { roundRect, type Kit } from './kit';
import type { Materials } from './materials';
import type { Move } from './models';

/** The appliances in the house and the ones being considered, drawn part by part from the makers' photos. The back is at z 0, the front at z d, and x 0 is the middle. */

export interface Make {
  k: Kit; mats: Materials; w: number; d: number; h: number; color: string; steel: boolean;
  /** Draws a door or a drawer by itself, on the kit it is given, so it opens: turning on its hinges or sliding out. */
  part: (move: Move, draw: (k: Kit) => void) => void;
}
/** How far a door opens: straight out from the front, or down flat. */
const OPEN = Math.PI / 2;

/** A box open at the front, its walls t thick and its back at z 0: one material outside and another lining it. */
export function hollow(k: Kit, out: THREE.Material, lining: THREE.Material, w: number, h: number, d: number, x: number, y: number, t: number) {
  const iw = w - 2 * t, ih = h - 2 * t, id = d - t, iz = t + id / 2;
  k.box(out, w, h, t, x, y, t / 2).box(out, t, h, d, x - w / 2 + t / 2, y, d / 2).box(out, t, h, d, x + w / 2 - t / 2, y, d / 2).box(out, iw, t, d, x, y, d / 2).box(out, iw, t, d, x, y + h - t, d / 2);
  k.box(lining, iw, ih, 0.05, x, y + t, t + 0.025).box(lining, 0.05, ih, id, x - iw / 2 + 0.025, y + t, iz).box(lining, 0.05, ih, id, x + iw / 2 - 0.025, y + t, iz).box(lining, iw, 0.05, id, x, y + t, iz).box(lining, iw, 0.05, id, x, y + h - t - 0.05, iz);
}
/** A bin open at the top, its front at z. */
function bin(k: Kit, m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) {
  const t = 0.25;
  k.box(m, w, t, d, x, y, z - d / 2).box(m, w, h, t, x, y, z - t / 2).box(m, w, h, t, x, y, z - d + t / 2).box(m, t, h, d, x - w / 2 + t / 2, y, z - d / 2).box(m, t, h, d, x + w / 2 - t / 2, y, z - d / 2);
}

type Spot = [number, number];
const INK = 'hsl(215, 6%, 7%)', GRAPHITE = 'hsl(215, 4%, 18%)', SILVER = 'hsl(210, 4%, 82%)';

/** Letters as strokes on a square, for a maker's name. */
const STROKES: Record<string, Spot[][]> = {
  S: [[[1, 0.85], [0.8, 1], [0.2, 1], [0, 0.85], [0, 0.63], [0.2, 0.5], [0.8, 0.5], [1, 0.37], [1, 0.15], [0.8, 0], [0.2, 0], [0, 0.15]]], A: [[[0, 0], [0.5, 1], [1, 0]], [[0.2, 0.33], [0.8, 0.33]]], M: [[[0, 0], [0, 1], [0.5, 0.25], [1, 1], [1, 0]]],
  U: [[[0, 1], [0, 0.2], [0.2, 0], [0.8, 0], [1, 0.2], [1, 1]]], N: [[[0, 0], [0, 1], [1, 0], [1, 1]]], G: [[[1, 0.8], [0.8, 1], [0.2, 1], [0, 0.8], [0, 0.2], [0.2, 0], [0.8, 0], [1, 0.2], [1, 0.5], [0.55, 0.5]]],
  Y: [[[0, 1], [0.5, 0.5], [1, 1]], [[0.5, 0.5], [0.5, 0]]], T: [[[0, 1], [1, 1]], [[0.5, 1], [0.5, 0]]], F: [[[0, 0], [0, 1], [1, 1]], [[0, 0.55], [0.75, 0.55]]], I: [[[0.5, 0], [0.5, 1]]], E: [[[1, 0], [0, 0], [0, 1], [1, 1]], [[0, 0.52], [0.8, 0.52]]],
  R: [[[0, 0], [0, 1], [0.8, 1], [1, 0.85], [1, 0.65], [0.8, 0.5], [0, 0.5]], [[0.5, 0.5], [1, 0]]], D: [[[0, 0], [0, 1], [0.7, 1], [1, 0.75], [1, 0.25], [0.7, 0], [0, 0]]],
};

/** A name, its middle at x and y, standing just off a surface at z. */
function word(k: Kit, m: THREE.Material, text: string, x: number, y: number, z: number, wide: number, tall: number) {
  const step = wide / text.length, cw = step * 0.72, t = tall * 0.15;
  [...text].forEach((c, i) => {
    const x0 = x - wide / 2 + step * i + (step - cw) / 2;
    for (const line of STROKES[c] ?? []) for (let j = 0; j + 1 < line.length; j++) {
      const [ax, ay] = [x0 + line[j][0] * cw, y - tall / 2 + line[j][1] * tall], [bx, by] = [x0 + line[j + 1][0] * cw, y - tall / 2 + line[j + 1][1] * tall];
      k.add(m, new THREE.BoxGeometry(Math.hypot(bx - ax, by - ay) + t, t, 0.03).rotateZ(Math.atan2(by - ay, bx - ax)).translate((ax + bx) / 2, (ay + by) / 2, z));
    }
  });
}

/** A rectangle from its middle across and its bottom up. */
const rect = (w: number, h: number, x: number, y: number, r = 0.15) => roundRect(new THREE.Shape(), w, h, r, x, y + h / 2);
const cut = (s: THREE.Shape, w: number, h: number, x: number, y: number, r = 0.15) => { s.holes.push(roundRect(new THREE.Path(), w, h, r, x, y + h / 2)); return s; };

/** Cut every face along the same upright lines, so a flat shape can bend without opening a crack. */
function sliced(g: THREE.BufferGeometry, every: number): THREE.BufferGeometry {
  const p = g.attributes.position, out: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    let rest = [0, 1, 2].map((j) => new THREE.Vector3().fromBufferAttribute(p, i + j));
    const last = Math.max(...rest.map((v) => v.x)), fan = (q: THREE.Vector3[]) => { for (let j = 1; j + 1 < q.length; j++) for (const v of [q[0], q[j], q[j + 1]]) out.push(v.x, v.y, v.z); };
    for (let n = Math.floor(Math.min(...rest.map((v) => v.x)) / every) + 1; n * every < last - 1e-6; n++) {
      const x = n * every, left: THREE.Vector3[] = [], right: THREE.Vector3[] = [];
      rest.forEach((a, j) => {
        const b = rest[(j + 1) % rest.length];
        if (a.x <= x) left.push(a); if (a.x >= x) right.push(a);
        // Worked out from its left end, so the face on the other side gets the same point.
        if ((a.x - x) * (b.x - x) < 0) { const [l, r] = a.x < b.x ? [a, b] : [b, a], v = l.clone().lerp(r, (x - l.x) / (r.x - l.x)); v.x = x; left.push(v); right.push(v); }
      });
      if (left.length > 2) fan(left);
      rest = right;
    }
    if (rest.length > 2) fan(rest);
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
}

/** Round off the light over the small faces of an edge and leave the wide flat ones flat, by letting each face count for as much as its size. */
function eased(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.attributes.position, n = p.count / 3, at = new Map<string, number[]>(), face = new Float32Array(n * 3), unit = new Float32Array(n * 3), out = new Float32Array(p.count * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const key = (i: number) => `${Math.round(p.getX(i) * 1000)},${Math.round(p.getY(i) * 1000)},${Math.round(p.getZ(i) * 1000)}`;
  for (let f = 0; f < n; f++) {
    a.fromBufferAttribute(p, f * 3); b.fromBufferAttribute(p, f * 3 + 1).sub(a); c.fromBufferAttribute(p, f * 3 + 2).sub(a); b.cross(c);
    b.toArray(face, f * 3); b.normalize().toArray(unit, f * 3);
    for (let i = 0; i < 3; i++) { const k = key(f * 3 + i), list = at.get(k); if (list) list.push(f); else at.set(k, [f]); }
  }
  for (let i = 0; i < p.count; i++) {
    const f = Math.floor(i / 3); a.set(0, 0, 0);
    for (const q of at.get(key(i))!) if (unit[q * 3] * unit[f * 3] + unit[q * 3 + 1] * unit[f * 3 + 1] + unit[q * 3 + 2] * unit[f * 3 + 2] > 0.75) a.add(b.fromArray(face, q * 3));
    a.normalize().toArray(out, i * 3);
  }
  return g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
}

/**
 * A front cut to any outline, with eased edges. `sag` curves it out toward the middle of a width, like a door that isn't
 * flat, and `whole` bends its back the same way, like a handle.
 */
function front(k: Kit, m: THREE.Material, s: THREE.Shape, z: number, deep: number, { ease = 0.1, sag = 0, over = 1, whole = false } = {}) {
  // three.js fills in part of a hole whose edges are eased, so a front with a hole keeps square edges.
  if (s.holes.length) ease = 0;
  let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(s, { depth: deep - ease * 2, bevelEnabled: ease > 0, bevelThickness: ease, bevelSize: ease, bevelOffset: -ease, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, ease);
  g.deleteAttribute('uv');
  if (sag) {
    g = sliced(g, over / 24);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + sag * (1 - ((2 * p.getX(i)) / over) ** 2) * (whole ? 1 : p.getZ(i) / deep));
  }
  return k.add(m, eased(g).translate(0, 0, z));
}

/** The same outline, seen from the side, all the way across. Points are how far out and how far up. */
function across(k: Kit, m: THREE.Material, side: Spot[], w: number, x = 0) {
  // Turned so its length runs along x, with how far out it goes along z.
  return k.add(m, new THREE.ExtrudeGeometry(new THREE.Shape(side.map(([z, y]) => new THREE.Vector2(-z, y))), { depth: w, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x - w / 2, 0, 0));
}

/** Something round on a front, its middle at x and y, leaning back by `lean`. */
function disc(k: Kit, m: THREE.Material, r: number, deep: number, x: number, y: number, z: number, lean = 0, r2 = r) {
  return k.add(m, new THREE.CylinderGeometry(r, r2, deep, 40).rotateX(Math.PI / 2).translate(0, 0, deep / 2).rotateX(-lean).translate(x, y, z));
}
/** Something flat on a front that leans back. */
const plate = (k: Kit, m: THREE.Material, w: number, h: number, deep: number, dx: number, dy: number, x: number, y: number, z: number, lean = 0) => k.add(m, new THREE.BoxGeometry(w, h, deep).translate(dx, dy, deep / 2).rotateX(-lean).translate(x, y, z));

/** Frigidaire FFHT2045VW: two gently curved doors with no handles to stick out. The refrigerator door is scooped out along its top to pull by. */
export function topFreezer({ k, mats, w, d, h, color, steel, part }: Make) {
  const skin = steel ? mats.brushed(color) : mats.flat(color, 0.32), box = mats.flat(steel ? 'hsl(210, 3%, 46%)' : shade(color, -1), 0.45), dark = mats.flat(GRAPHITE, 0.6), trim = mats.flat('hsl(210, 4%, 64%)', 0.4), shadow = mats.flat(steel ? 'hsl(210, 3%, 40%)' : shade(color, -9), 0.5);
  const split = h * 0.655, back = d - 2.35, deep = 1.65, sag = 0.7, out = (x: number) => back + deep + sag * (1 - ((2 * x) / w) ** 2);
  const on = (draw: (k: Kit) => void) => part({ turn: OPEN, at: [w / 2 - 0.05, 0, back + deep], axis: 'y' }, draw);
  // The box, open at the front and lined in white, with the freezer over a shelf of its own. Glass shelves and two crispers stop short of the bins on the doors, and a wire shelf is in the freezer.
  const liner = mats.flat('hsl(40, 12%, 95%)', 0.35), clear = mats.flat('hsl(195, 14%, 86%)', 0.08, 0.1), gasket = mats.flat('hsl(210, 3%, 30%)', 0.7), sd = back - 0.35, t = 1.6, iw = w - 0.3 - 2 * t, reach = sd - 4, rz = t + (reach - t) / 2;
  hollow(k, box, liner, w - 0.3, h - 1.5, sd, 0, 0.9, t);
  k.box(liner, iw, 2.4, sd - t, 0, split - 1.4, t + (sd - t) / 2);
  for (const y of [split * 0.36, split * 0.6, split * 0.8]) k.box(clear, iw - 0.2, 0.2, reach - t, 0, y, rz).box(trim, iw - 0.2, 0.5, 0.3, 0, y - 0.15, reach);
  for (const x of [-1, 1]) bin(k, clear, iw / 2 - 0.4, split * 0.36 - 3.4, reach - t - 0.5, x * (iw / 4 + 0.05), 2.6, reach - 0.2);
  k.box(trim, iw - 0.2, 0.25, reach - t, 0, split + (h - split) * 0.45, rz);
  // The inside of each door: a white liner in a gray gasket, with bins.
  const inside = (y0: number, y1: number, bins: number[]) => on((k) => { k.box(gasket, w - 1.2, y1 - y0 - 0.6, 0.3, 0, y0 + 0.3, back - 0.15).box(liner, w - 3.8, y1 - y0 - 2.6, 0.5, 0, y0 + 1.3, back - 0.25); for (const y of bins) bin(k, clear, w - 6, 2.6, 3, 0, y, back - 0.5); });
  inside(split + 0.4, h - 0.45, [split + (h - split) * 0.35]);
  inside(1.9, split - 0.2, [split * 0.25, split * 0.5, split * 0.75]);
  // The grille at the floor, and the wheels behind it.
  k.box(shadow, w - 1, 1.5, 0.5, 0, 0.15, back - 0.2);
  for (let i = 0; i < 16; i++) k.box(dark, 1.1, 0.18, 0.06, -w / 2 + 2.6 + (i * (w - 5.2)) / 15, 0.85, back + 0.06);
  for (const x of [-1, 1]) for (const z of [2.5, back - 3]) k.add(dark, new THREE.CylinderGeometry(0.75, 0.75, 1, 20).rotateZ(Math.PI / 2).translate(x * (w / 2 - 2), 0.75, z));
  on((k) => front(k, skin, rect(w - 0.1, h - 0.45 - split - 0.4, 0, split + 0.4, 0.35), back, deep, { ease: 0.3, sag, over: w }));
  // The lower door, with its scoop.
  const y0 = 1.9, s = new THREE.Shape(), x1 = w / 2 - 0.05, a = w * 0.455, b = w * 0.375, low = split - 1.75, r = 0.35;
  s.moveTo(-x1 + r, y0); s.lineTo(x1 - r, y0); s.quadraticCurveTo(x1, y0, x1, y0 + r); s.lineTo(x1, split); s.lineTo(a, split);
  s.bezierCurveTo(a - 0.9, split - 0.1, b + 0.9, low, b, low); s.lineTo(-b, low); s.bezierCurveTo(-b - 0.9, low, -a + 0.9, split - 0.1, -a, split); s.lineTo(-x1, split); s.lineTo(-x1, y0 + r); s.quadraticCurveTo(-x1, y0, -x1 + r, y0);
  on((k) => front(k, skin, s, back, deep, { ease: 0.16, sag, over: w }));
  // The floor of the scoop slopes back and up behind the edge, under a gray strip along the freezer door.
  on((k) => across(k, shadow, [[back, low - 0.4], [back + deep - 0.35, low - 0.4], [back + deep - 0.5, low + 0.15], [back + 0.5, split - 0.15], [back, split - 0.15]], a * 2));
  on((k) => front(k, trim, rect(w - 0.4, 0.28, 0, split + 0.1, 0.1), back + 0.2, deep - 0.15, { ease: 0.05, sag, over: w }));
  // The hinge cover, the name, and a pin between the doors.
  k.soft(box, 3.2, 0.75, 2.6, w / 2 - 2, h - 0.75, back - 0.4, 0.3).rod(trim, 0.2, [w / 2 - 1, split - 0.1, back + 0.9], [w / 2 - 1, split + 0.5, back + 0.9]);
  const nx = w / 2 - 3.3, ny = h - 2.9, nz = out(nx), turn = Math.atan2(out(nx - 1) - out(nx + 1), 2), tag = new Array<[THREE.Material, THREE.BufferGeometry]>();
  tag.push([trim, new THREE.BoxGeometry(3.1, 0.72, 0.08)], [mats.flat(SILVER, 0.3, 0.5), new THREE.BoxGeometry(2.96, 0.58, 0.12)]);
  on((k) => { for (const [m, g] of tag) k.add(m, g.rotateY(turn).translate(nx, ny, nz)); word(k, dark, 'FRIGIDAIRE', nx, ny, nz + 0.1, 2.6, 0.26); });
}

/** Samsung RF18A5101SR: two flat doors over a drawer, pulled from a recess between them, on a dark gray box with black feet. */
export function frenchDoors({ k, mats, w, d, h, color, steel, part }: Make) {
  const skin = steel ? mats.brushed(color) : mats.flat(color, 0.35), box = mats.flat('hsl(210, 4%, 33%)', 0.45, 0.3), black = mats.flat(INK, 0.5), dark = mats.flat(GRAPHITE, 0.45), bright = mats.flat(SILVER, 0.25, 0.8);
  const foot = h * 0.026, top = h * 0.4, split = h * 0.427, deep = 2.75, back = d - deep;
  const liner = mats.flat('hsl(40, 12%, 95%)', 0.35), clear = mats.flat('hsl(195, 14%, 86%)', 0.08, 0.1), sd = back - 0.45, t = 1.4, reach = sd - 4;
  k.box(box, w - 0.25, split - foot, sd, 0, foot, sd / 2).box(black, w - 0.9, split - foot - 0.5, 0.5, 0, foot + 0.3, back - 0.22);
  hollow(k, box, liner, w - 0.25, h - 0.9 - split, sd, 0, split, t);
  for (const f of [0.22, 0.45, 0.68]) k.box(clear, w - 0.25 - 2 * t - 0.2, 0.2, reach - t, 0, split + (h - split) * f, t + (reach - t) / 2);
  for (const x of [-1, 1]) {
    for (const z of [2, back - 1.4]) k.post(black, 0.8, 0.95, foot * 0.6, x * (w / 2 - 1.6), 0, z, 24).post(dark, 0.35, 0.35, foot * 0.5, x * (w / 2 - 1.6), foot * 0.55, z);
    k.soft(black, 3, 1.1, 1.3, x * (w / 2 - 1.7), foot - 0.9, back - 1, 0.25);
    // A door, with the bright edge that runs around it, and the hinge over it.
    const dw = w / 2 - 0.16, at = x * (w / 4 + 0.08);
    part({ turn: x * OPEN, at: [x * (w / 2 - 0.05), 0, d], axis: 'y' }, (k) => {
      front(k, skin, rect(dw, h - split - 0.1, at, split, 0.16), back, deep, { ease: 0.14 });
      k.box(bright, 0.07, h - split - 0.5, deep - 0.5, x * (w / 2 - 0.01), split + 0.2, back + deep / 2 - 0.1);
      k.box(black, 0.12, h - split - 0.3, deep - 0.5, x * 0.12, split + 0.1, back + deep / 2 - 0.3);
      k.box(liner, dw - 2, h - split - 2.5, 0.4, at, split + 1.2, back - 0.2);
      for (const f of [0.25, 0.55, 0.8]) bin(k, clear, dw - 3, 2.5, 3, at, split + (h - split) * f, back - 0.4);
    });
    k.soft(black, 3.4, 0.8, 3.4, x * (w / 2 - 1.9), h - 0.92, back - 1.2, 0.3);
    // The two ends of the recess, shaped to a hand.
    across(k, skin, [[back, top], [d - 0.12, top], [d - 0.4, split - 0.5], [back, split - 0.35]], 1.3, x * (w / 2 - 0.75));
    across(k, box, [[back, top - 0.1], [d - 0.6, top - 0.1], [back + 0.9, split - 0.55], [back, split - 0.55]], 2.6, x * (w / 2 - 2.7));
  }
  part({ out: 18 }, (k) => {
    front(k, skin, rect(w - 0.12, top - foot, 0, foot, 0.16), back, deep, { ease: 0.14 });
    for (const x of [-1, 1]) k.box(bright, 0.07, top - foot - 0.5, deep - 0.5, x * (w / 2 - 0.01), foot + 0.2, back + deep / 2 - 0.1);
    bin(k, liner, w - 3, top - foot - 3, 20, 0, foot + 1, back - 0.1);
  });
  across(k, dark, [[back, top - 0.1], [d - 0.9, top - 0.1], [back + 0.7, top + 0.7], [back, split - 0.3]], w - 8); k.box(black, w - 0.6, 0.3, deep - 0.5, 0, split - 0.32, back + deep / 2 - 0.2);
  word(k, mats.flat('hsl(210, 4%, 40%)', 0.4), 'SAMSUNG', w / 2 - 3.3, h - 1.9, d + 0.01, 3.5, 0.5);
}

/** A range's box, from y0 to y3, with the oven open between y1 and y2 and its back at z 0: dark enamel inside, with two chrome racks. */
function oven(k: Kit, mats: Materials, m: THREE.Material, w: number, d: number, y0: number, y1: number, y2: number, y3: number) {
  const enamel = mats.flat('hsl(220, 10%, 12%)', 0.25), wire = mats.flat('hsl(215, 4%, 70%)', 0.25, 0.85), t = 2.2, ow = w - 2 * t - 0.4, rd = d - t - 1.2;
  k.box(m, w, y1 - y0, d, 0, y0, d / 2).box(m, w, y3 - y2, d, 0, y2, d / 2);
  hollow(k, m, enamel, w, y2 - y1, d, 0, y1, t);
  for (const y of [y1 + (y2 - y1) * 0.3, y1 + (y2 - y1) * 0.58]) {
    k.box(wire, ow, 0.25, 0.25, 0, y, t + 0.3).box(wire, ow, 0.25, 0.25, 0, y, t + rd);
    for (let i = 0; i <= 12; i++) k.box(wire, 0.15, 0.15, rd, -ow / 2 + (i * ow) / 12, y + 0.05, t + 0.3 + rd / 2);
  }
}

/** Samsung NX60A6511SS: five sealed burners under three cast iron grates, a griddle in the middle, a black glass oven door and a panel along the back. */
export function gasRange({ k, mats, w, d, h, color, steel, part }: Make) {
  const skin = steel ? mats.brushed(color) : mats.flat(color, 0.35), black = mats.flat(INK, 0.28), glass = mats.flat('hsl(220, 8%, 4%)', 0.06), iron = mats.flat('hsl(215, 4%, 11%)', 0.75), dark = mats.flat(GRAPHITE, 0.5), bright = mats.flat(SILVER, 0.22, 0.85), mark = mats.flat('hsl(210, 4%, 62%)', 0.5);
  const v = h / 36.125, Y = (n: number) => n * v;
  // The box, its feet, and the ribs pressed into its sides.
  oven(k, mats, black, w - 0.5, d - 2.2, Y(1.1), Y(6.85), Y(30.9), Y(34.1));
  for (const x of [-1, 1]) {
    for (const z of [2.4, d - 4]) k.post(dark, 0.7, 0.85, Y(1.2), x * (w / 2 - 2), 0, z);
    for (let i = 0; i < 4; i++) k.soft(black, 0.3, Y(24), 1.1, x * (w / 2 - 0.22), Y(5), 5 + i * 4.6, 0.14);
  }
  // The drawer, with the dark slot over it that it is pulled by.
  part({ out: 14 }, (k) => { front(k, skin, rect(w, Y(5.1), 0, Y(1.1), 0.18), d - 2.2, 2.05, { ease: 0.13 }); bin(k, black, w - 3, Y(3.8), 20, 0, Y(1.1) + 0.4, d - 2.25); });
  k.box(black, w - 0.4, Y(0.8), 1.2, 0, Y(6.1), d - 1.5);
  // The door: steel under and over a sheet of black glass, with a window in it and the racks behind.
  part({ turn: OPEN, at: [0, Y(6.85), d], axis: 'x' }, (k) => {
  front(k, skin, rect(w, Y(3.2), 0, Y(6.85), 0.15), d - 2.2, 2.2, { ease: 0.12 });
  front(k, glass, rect(w, Y(17.6), 0, Y(10.08), 0.08), d - 2.2, 2.16, { ease: 0.05 });
  front(k, skin, rect(w, Y(3.1), 0, Y(27.7), 0.15), d - 2.2, 2.2, { ease: 0.12 });
  const pane = mats.flat('hsl(220, 4%, 9%)', 0.1), edge = mats.flat('hsl(220, 4%, 13%)', 0.2), rack = mats.flat('hsl(220, 3%, 17%)', 0.3);
  k.box(edge, w * 0.665, Y(10.1), 0.04, 0, Y(14), d - 0.03).box(pane, w * 0.65, Y(9.75), 0.05, 0, Y(14.17), d - 0.02);
  for (const y of [16.7, 20.3]) { k.box(rack, w * 0.62, 0.14, 0.03, 0, Y(y), d + 0.005); for (let i = 0; i < 15; i++) k.box(rack, 0.07, 0.5, 0.03, -w * 0.3 + (i * w * 0.6) / 14, Y(y) - 0.18, d + 0.004); }
  word(k, mark, 'SAMSUNG', 0, Y(8.5), d + 0.01, 2.9, 0.4);
  // A wide flat handle that bows out, standing on a block at each end.
  front(k, skin, rect(w - 1, Y(1.45), 0, Y(28.5), 0.3), d + 0.75, 0.55, { ease: 0.16, sag: 0.9, over: w - 1, whole: true });
  for (const x of [-1, 1]) k.soft(skin, 1.5, Y(1.2), 1.1, x * (w / 2 - 1.4), Y(28.62), d + 0.45, 0.2);
  });
  // The knobs, on a panel that leans back.
  const p0 = Y(31), p1 = Y(34.5), in1 = 0.75, lean = Math.atan2(in1, p1 - p0), ky = (p0 + p1) / 2, kz = d - in1 / 2;
  across(k, skin, [[d - 4, p0], [d - 0.1, p0], [d, p0 + 0.1], [d - in1, p1], [d - 4, p1]], w); k.box(black, w - 0.3, 0.3, 2, 0, p0 - 0.22, d - 1.4);
  for (const x of [-10.3, -6.4, 0, 6.4, 10.3]) {
    const at = (x * w) / 29.94;
    disc(k, dark, 1.32, 0.08, at, ky, kz, lean); disc(k, bright, 1.2, 0.3, at, ky, kz + 0.05, lean, 1.28); disc(k, skin, 0.98, 1, at, ky, kz + 0.1, lean, 1.1);
    plate(k, bright, 0.42, 1.75, 0.22, 0, 0, at, ky, kz + 1.05, lean); plate(k, mats.flat('hsl(4, 75%, 48%)', 0.4), 0.09, 0.6, 0.04, 0, 0.6, at, ky, kz + 1.26, lean);
    plate(k, mark, 0.5, 0.09, 0.02, 0, 1.52, at, ky, kz + 0.01, lean);
    for (let i = 0; i < 7; i++) { const a = (i / 6) * Math.PI * 1.5 - Math.PI * 0.25; plate(k, mark, 0.06, 0.06, 0.02, Math.cos(a) * 1.45, Math.sin(a) * 1.45, at, ky, kz + 0.01, lean); }
  }
  // The cooktop: black enamel, set down inside its rim.
  const z0 = 1.9, z1 = d - in1 + 0.15, cd = z1 - z0, cz = (z0 + z1) / 2, well = { x: 0, z: cz, w: w - 1.5, d: cd - 1.5, r: 1.2 };
  k.box(black, w - 0.1, h - p1 - 0.5, cd, 0, p1, cz).slab(black, w, 0.5, cd, 0, h - 0.5, cz, 0.5, [well]);
  const floor = h - 0.48, top = h + 1, gw = (w - 1.7) / 3, gd = cd - 2, rib = 0.46, bar = (bw: number, bd: number, x: number, z: number, y = top, turn = 0) => k.add(iron, new THREE.BoxGeometry(bw, 0.55, bd).rotateY(turn).translate(x, y, z));
  const burner = (x: number, z: number, r: number) => k.turned(bright, [[r + 0.75, 0], [r + 0.7, 0.14], [r + 0.2, 0.2], [r + 0.15, 0.62], [r - 0.2, 0.7]], x, floor, z).turned(iron, [[r + 0.1, 0.6], [r + 0.12, 0.82], [r - 0.1, 0.95], [0.02, 1]], x, floor, z);
  for (const s of [-1, 1]) {
    const gx = s * (gw + 0.1);
    for (const z of [-1, 1]) bar(gw, rib, gx, cz + (z * (gd - rib)) / 2); for (const x of [-1, 1]) bar(rib, gd, gx + (x * (gw - rib)) / 2, cz);
    bar(gw, rib, gx, cz);
    for (const x of [-1, 1]) for (const z of [-1, 0, 1]) k.box(iron, rib, top - floor, rib, gx + (x * (gw - rib)) / 2, floor, cz + (z * (gd - rib)) / 2);
    for (const z of [-1, 1]) {
      const bz = cz + (z * gd) / 4;
      burner(gx, bz, (s === 1 && z === 1) ? 1.9 : 1.45);
      // Fingers in from the frame, straight and slanted, stopping short of the flame.
      for (const x of [-1, 1]) { const len = gw / 2 - 1.3; bar(len, rib * 0.8, gx + x * (1.3 + len / 2), bz); }
      for (const q of [-1, 1]) { const len = gd / 4 - 1.3; bar(rib * 0.8, len, gx, bz + q * (1.3 + len / 2)); for (const x of [-1, 1]) bar(2.5, rib * 0.7, gx + x * 2.9, bz + q * 2.9, top, -x * q * Math.PI / 4); }
    }
  }
  burner(0, cz, 1.6);
  for (const x of [-1, 1]) { bar(rib, gd, (x * (gw - rib)) / 2, cz); for (const z of [-1, 1]) k.box(iron, rib, top - floor, rib, (x * (gw - rib)) / 2, floor, cz + (z * (gd - rib)) / 2); }
  for (const z of [-1, 1]) bar(gw, rib, 0, cz + (z * (gd - rib)) / 2);
  // The griddle that comes with it, with a lip around it and a grip front and back.
  const pw = gw - 0.5, pd = gd * 0.74;
  k.slab(iron, pw, 0.35, pd, 0, top + 0.28, cz, 0.8).slab(iron, pw, 0.75, pd, 0, top + 0.28, cz, 0.8, [{ x: 0, z: cz, w: pw - 0.7, d: pd - 0.7, r: 0.6 }]);
  for (const z of [-1, 1]) k.pipe(iron, 0.24, [[-pw * 0.3, top + 0.75, cz + z * (pd / 2 - 0.1)], [-pw * 0.27, top + 0.9, cz + z * (pd / 2 + 0.9)], [0, top + 0.95, cz + z * (pd / 2 + 1.1)], [pw * 0.27, top + 0.9, cz + z * (pd / 2 + 0.9)], [pw * 0.3, top + 0.75, cz + z * (pd / 2 - 0.1)]]);
  // The back panel: black with a vent, under a steel hood that leans back and holds the clock.
  const b0 = h + 5.6, b1 = h + 10.19, f0 = 3.1, f1 = 2.2, tilt = Math.atan2(f0 - f1, b1 - b0 - 0.5), my = (b0 + b1) / 2 + 0.1, mz = (f0 + f1) / 2;
  k.box(black, w - 0.4, b0 - h + 0.6, 1.9, 0, h - 0.5, 0.95); for (let i = 0; i < 3; i++) k.box(dark, w - 3, 0.16, 0.06, 0, h + 3.6 + i * 0.5, 1.92);
  across(k, skin, [[0, b0], [f0 - 0.15, b0], [f0, b0 + 0.3], [f1, b1 - 0.15], [f1 - 0.2, b1], [0, b1]], w);
  plate(k, mats.flat(INK, 0.6), w * 0.385, 2.75, 0.07, 0, 0, 0, my, mz, tilt);
  const lit = mats.glow('hsl(168, 80%, 62%)', 0.7), say = (m: THREE.Material, dx: number, dy: number, pw2: number, ph: number) => plate(k, m, pw2, ph, 0.02, dx, dy, 0, my, mz + 0.07, tilt);
  for (const [i, on] of [[0, 'abcdg'], [1, 'abc'], [2, 'acdefg']] as const) { const x = -0.45 + i * 0.36, seg = { a: [0, 0.2, 0.2, 0.05], d: [0, -0.2, 0.2, 0.05], g: [0, 0, 0.2, 0.05], b: [0.11, 0.1, 0.05, 0.18], c: [0.11, -0.1, 0.05, 0.18], f: [-0.11, 0.1, 0.05, 0.18], e: [-0.11, -0.1, 0.05, 0.18] } as const; for (const c of on) { const [a, b, q, r] = seg[c as keyof typeof seg]; say(lit, x + a, 0.45 + b, q, r); } }
  for (let r = 0; r < 4; r++) { for (let c = 0; c < 4; c++) say(mark, -4.9 + c * 0.85, 0.9 - r * 0.55, 0.5, 0.07); for (let c = 0; c < 3; c++) say(mark, 2.4 + c * 0.62, 0.9 - r * 0.55, 0.12, 0.17); }
  for (let c = 0; c < 4; c++) say(mark, -1 + c * 0.7, -0.85, 0.42, 0.07); say(mats.flat('hsl(4, 70%, 45%)', 0.5), 4.8, 0.8, 0.4, 0.12); say(mark, 4.8, -0.4, 0.4, 0.12);
}

/** Samsung NSG6DG8100SR: the knobs and the clock on a black panel that leans back over the door, a steel hook of a handle all the way across, and three grates from the front to the vents at the back. */
export function slideInRange({ k, mats, w, d, h, color, steel, part }: Make) {
  const skin = steel ? mats.brushed(color) : mats.flat(color, 0.35), black = mats.flat(INK, 0.42), matte = mats.flat('hsl(215, 5%, 9%)', 0.65), enamel = mats.flat('hsl(220, 7%, 5%)', 0.16), glass = mats.flat('hsl(220, 8%, 4%)', 0.06), iron = mats.flat('hsl(215, 4%, 11%)', 0.75), dark = mats.flat(GRAPHITE, 0.5), slot = mats.flat('hsl(220, 10%, 2%)', 0.9), bright = mats.flat(SILVER, 0.22, 0.85), mark = mats.flat('hsl(210, 4%, 62%)', 0.5);
  const v = h / 36.25, u = w / 29.94, Y = (n: number) => n * v, X = (n: number) => n * u;
  // The box, its feet, and the two panels pressed into each side.
  oven(k, mats, black, w - 0.4, d - 2.2, Y(1.1), Y(6.85), Y(30.6), Y(35.5));
  for (const x of [-1, 1]) {
    for (const z of [2.4, d - 4]) k.post(dark, 0.7, 0.85, Y(1.2), x * (w / 2 - 2), 0, z);
    for (let i = 0; i < 3; i++) k.soft(black, 0.24, Y(30.5), 0.5, x * (w / 2 - 0.16), Y(2.6), d - 3.4 - i * 0.85, 0.1);
    for (const z of [6, 15.2]) k.soft(black, 0.2, Y(27), 8.2, x * (w / 2 - 0.2), Y(4.2), z, 0.08);
  }
  // The drawer, with a dip in the middle of its top edge to pull it by.
  const s = new THREE.Shape(), a = w / 2, y0 = Y(1.1), y1 = Y(6.1);
  s.moveTo(-a, y0); s.lineTo(a, y0); s.lineTo(a, y1); s.lineTo(X(4.4), y1); s.lineTo(X(3.9), y1 - 0.4); s.lineTo(-X(3.9), y1 - 0.4); s.lineTo(-X(4.4), y1); s.lineTo(-a, y1); s.lineTo(-a, y0);
  part({ out: 14 }, (k) => { front(k, skin, s, d - 2.2, 2.1, { ease: 0.06 }); bin(k, matte, w - 3, Y(3.8), 20, 0, Y(1.1) + 0.4, d - 2.25); });
  k.box(slot, w - 0.4, Y(1.5), 1.3, 0, Y(5.5), d - 1.6);
  // The door: one sheet of black glass, with a window in it and the racks behind, and steel over it.
  part({ turn: OPEN, at: [0, Y(6.85), d], axis: 'x' }, (k) => {
  front(k, glass, rect(w, Y(20.75), 0, Y(6.85), 0.08), d - 2.2, 2.16, { ease: 0.05 });
  front(k, skin, rect(w, Y(3.2), 0, Y(27.65), 0.06), d - 2.2, 2.2, { ease: 0.05 });
  const pane = mats.flat('hsl(220, 4%, 9%)', 0.1), rack = mats.flat('hsl(220, 3%, 17%)', 0.3), ww = X(19.4), wy = Y(14.9), wh = Y(9.35);
  k.box(pane, ww, wh, 0.05, 0, wy, d - 0.03);
  for (const t of [0.25, 0.44, 0.66]) k.box(rack, ww - 0.3, 0.12, 0.03, 0, wy + wh * t, d - 0.005);
  for (const t of [0.25, 0.66]) for (let i = 0; i < 17; i++) k.box(rack, 0.06, 0.42, 0.03, -ww * 0.47 + (i * ww * 0.94) / 16, wy + wh * t - 0.3, d - 0.006);
  // The handle: a shelf out from the steel with a lip turned down in front, so fingers go up behind it.
  const ht = Y(29.5), hb = Y(28.05), out = d + 1.4375;
  across(k, skin, [[d - 0.05, ht - 0.28], [out - 0.45, ht - 0.28], [out - 0.45, hb], [out - 0.06, hb], [out, hb + 0.06], [out, ht - 0.06], [out - 0.06, ht], [d - 0.05, ht]], w + 0.1);
  });
  // The gap over the door that the oven breathes through.
  k.box(slot, w - 0.3, Y(0.6), 1.6, 0, Y(30.75), d - 1.5);
  // The control panel, leaning back, with a narrow flat edge along its top.
  const p0 = Y(31.2), p1 = Y(35.85), in1 = 1.2, lean = Math.atan2(in1, p1 - p0), my = (p0 + p1) / 2, mz = d - in1 / 2;
  across(k, matte, [[d - 5, p0], [d - 0.12, p0], [d, p0 + 0.12], [d - in1, p1], [d - in1 - 0.35, h], [d - 5, h]], w);
  const on = (m: THREE.Material, dx: number, dy: number, pw: number, ph: number, up = 0.02) => plate(k, m, pw, ph, 0.02, X(dx), dy, 0, my, mz + up, lean);
  for (const n of [-12.75, -10, -7.25, 9.65, 12.5]) {
    const x = X(n);
    disc(k, bright, 1.3, 0.05, x, my, mz, lean); disc(k, black, 1.24, 0.22, x, my, mz + 0.02, lean, 1.28); disc(k, matte, 1.08, 0.62, x, my, mz + 0.1, lean, 1.14);
    plate(k, matte, 0.78, 2.3, 0.72, 0, -0.02, x, my, mz + 0.66, lean); plate(k, dark, 0.5, 1.9, 0.02, 0, -0.1, x, my, mz + 1.38, lean); plate(k, mark, 0.05, 0.3, 0.02, 0, 0.92, x, my, mz + 1.39, lean);
    // Which burner it is for, and where it is off.
    on(mark, n, 1.68, 0.14, 0.14); on(mark, n - 1.2, 1.6, 0.2, 0.32); on(matte, n - 1.2, 1.6, 0.14, 0.26, 0.03); on(mark, n - 1.2, n === -10 || n === 12.5 ? 1.67 : 1.53, 0.08, 0.08, 0.04);
  }
  // The clock and the buttons, behind their own piece of glass.
  plate(k, mats.flat('hsl(220, 8%, 4%)', 0.6), X(10.3), 3.1, 0.05, X(-0.15), 0, 0, my, mz, lean); plate(k, slot, X(3.3), 1, 0.02, X(0.25), 0.35, 0, my, mz + 0.05, lean);
  const lit = mats.glow('hsl(200, 30%, 94%)', 0.8), SEG = { a: [0, 0.24, 0.2, 0.05], d: [0, -0.24, 0.2, 0.05], g: [0, 0, 0.2, 0.05], b: [0.12, 0.12, 0.05, 0.22], c: [0.12, -0.12, 0.05, 0.22], f: [-0.12, 0.12, 0.05, 0.22], e: [-0.12, -0.12, 0.05, 0.22] } as const;
  for (const [x, segs] of [[-0.75, 'abcdg'], [-0.4, 'acdfg'], [-0.05, 'abcdef'], [0.62, 'bc'], [0.95, 'abcdef'], [1.37, 'abcdg'], [1.72, 'abcdef']] as const) for (const c of segs) { const [p, q, r, t] = SEG[c as keyof typeof SEG]; on(lit, x + p, 0.35 + q, r, t, 0.08); }
  for (const q of [0.11, -0.11]) on(lit, 1.16, 0.35 + q, 0.05, 0.05, 0.08);
  const say = (x: number, y: number, pw: number, m = mark) => on(m, x, y, pw, 0.1, 0.06);
  for (const x of [-4.6, -3.5, -2.5]) say(x, 1, 0.5); say(-4.45, 0.35, 0.6); say(-4.4, -0.85, 0.75); on(mark, -3.55, -0.35, 2.9, 0.015, 0.06);
  for (const x of [-1.1, -0.05, 1.1]) { say(x, -0.85, 0.55); say(x, -1.03, 0.4); }
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) on(mark, 2.3 + c * 0.6, 1.05 - r * 0.62, 0.12, 0.17, 0.06);
  for (const [y, m] of [[0.85, mark], [-0.1, mats.flat('hsl(356, 78%, 50%)', 0.5)]] as const) { for (const q of [-1, 1]) { on(m, 4.35, y + q * 0.36, 1, 0.025, 0.06); on(m, 4.35 + q * 0.5, y, 0.025, 0.72, 0.06); } say(4.35, y + 0.05, 0.6, m); say(4.35, y - 0.14, 0.4, m); }
  say(4.35, -0.85, 0.6); say(4.35, -1.03, 0.5);
  word(k, mark, 'SAMSUNG', -X(13.35), p1 - 0.28, d - in1 + 0.1, 1.5, 0.17);
  // The cooktop: black enamel dished under each grate, up to a raised strip at the back with the oven's vents in it.
  const z0 = 2.9, z1 = d - in1 - 0.3, cd = z1 - z0, cz = (z0 + z1) / 2, side = X(9.6), mid = X(9);
  k.box(enamel, w - 0.1, h - Y(35.2) - 0.6, cd, 0, Y(35.2), cz);
  k.slab(enamel, w - 0.12, 0.6, cd, 0, h - 0.6, cz, 0.3, [{ x: -mid, z: cz, w: side, d: cd - 2, r: 1 }, { x: 0, z: cz, w: X(4.8), d: X(10.2), r: X(2.3) }, { x: mid, z: cz, w: side, d: cd - 2, r: 1 }]);
  across(k, matte, [[0, Y(35)], [z0 + 0.05, Y(35)], [z0 + 0.05, h + 0.12], [1.55, h + 0.72], [0.1, h + 0.72], [0, h + 0.6]], w - 0.12);
  for (const [x, wide] of [[-8.75, 2.1], [-6.05, 2.1], [-3.35, 2.1]]) k.box(slot, X(wide), 0.03, 0.85, X(x), h + 0.71, 0.75);
  const fall = Math.atan2(0.6, z0 - 1.5);
  for (const [x, wide] of [[0.2, 2.9], [3.65, 2.9], [7, 2.75], [10.1, 2.6]]) k.add(slot, new THREE.BoxGeometry(X(wide), 0.03, 0.7).rotateX(fall).translate(X(x), h + 0.43, 2.25));
  const floor = h - 0.58, top = h + 1, rib = 0.36, fz = z0 + 0.5, bz = z1 - 0.25, gd = bz - fz, gc = (fz + bz) / 2;
  const bar = (bw: number, bd: number, x: number, z: number, turn = 0, y = top) => k.add(iron, new THREE.BoxGeometry(bw, 0.5, bd).rotateY(turn).translate(x, y, z));
  const burner = (x: number, z: number, cap: number, ring: number) => k.turned(dark, [[ring + 0.3, 0], [ring + 0.25, 0.1], [ring, 0.12]], x, floor, z).turned(bright, [[cap + 0.12, 0.05], [cap + 0.08, 0.6], [cap - 0.3, 0.66]], x, floor, z).turned(iron, [[cap + 0.05, 0.62], [cap + 0.08, 0.84], [cap - 0.12, 0.98], [0.02, 1.02]], x, floor, z);
  // Seven bars cross each grate. Where a burner is under one, it stops short and turns in toward the flame.
  const step = gd / 9, row = (i: number) => fz + step * (i + 1), gw = X(11.15), cw = X(7.27), gx = X(9.3);
  for (const q of [-1, 1]) {
    const x0 = q * gx, rear = row(1) + step * 0.05, fore = row(5), caps = q < 0 ? [1.45, 1.95] : [1.1, 2.1], rings = q < 0 ? [1.6, 2.1] : [1.25, 2.95];
    burner(x0, rear, caps[0], rings[0]); burner(x0, fore, caps[1], rings[1]);
    for (const i of [1, 3, 5]) bar(gw, rib * 0.8, x0, row(i));
    for (const i of [0, 2, 4, 6]) {
      const near = i < 3 ? rear : fore, toward = Math.sign(near - row(i));
      for (const e of [-1, 1]) { const inner = 1.75, len = gw / 2 - inner; bar(len, rib * 0.8, x0 + e * (inner + len / 2), row(i)); bar(0.95, rib * 0.75, x0 + e * (inner - 0.32), row(i) + toward * 0.3, e * toward * 0.75); }
    }
    for (const [from, to] of [[fz, row(0) - 0.35], [row(2) + 0.5, row(4) - 0.5], [row(6) + 0.45, bz - 0.2]]) bar(rib * 0.75, to - from, x0, (from + to) / 2);
    // The rail the bars rest on, inside, and one set lower along the outside.
    bar(rib, gd, x0 - q * (gw / 2 - rib / 2), gc); bar(rib, gd, x0 + q * (gw / 2 - 0.5), gc, 0, top - 0.35);
    for (const x of [-1, 1]) for (const z of [fz + 0.2, row(3), bz - 0.3]) k.box(iron, rib, top - h + 0.1, rib, x0 + x * (gw / 2 - (x === q ? 0.5 : rib / 2)), h - 0.02, z);
  }
  burner(0, row(3), 1.3, 1.45);
  for (const q of [-1, 1]) {
    bar(rib, gd, q * (cw / 2 - rib / 2), gc); for (const z of [fz + 0.2, bz - 0.3]) k.box(iron, rib, top - h + 0.1, rib, q * (cw / 2 - rib / 2), h - 0.02, z);
    // Six sides around the burner in the middle, open at the waist for the bars that reach in.
    const zi = row(3) + q * step * 2.15, zo = row(3) + q * step * 3.05, xi = X(1.6), xo = cw / 2 - rib;
    bar(xi * 2 + 0.2, rib * 0.8, 0, zo); for (const e of [-1, 1]) { bar(Math.hypot(xo - xi, zo - zi), rib * 0.8, (e * (xi + xo)) / 2, (zi + zo) / 2, Math.atan2(zo - zi, e * (xo - xi))); bar(xo - xi * 0.95, rib * 0.8, (e * (xi * 0.95 + xo)) / 2, row(3) + q * step); }
    bar(rib * 0.75, step * 1.1, 0, row(3) + q * step * 2.5); bar(rib * 0.75, Math.abs((q < 0 ? fz : bz) - zo), 0, ((q < 0 ? fz : bz) + zo) / 2);
    const len = cw / 2 - 1.2; bar(len, rib * 0.8, q * (1.2 + len / 2), row(3));
  }
  // The back of each grate, and the broad bar along its front that slopes down to the panel.
  for (const [x, g] of [[-gx, gw], [0, cw], [gx, gw]]) { bar(g, rib, x, fz); across(k, iron, [[bz - 0.75, top - 0.25], [bz + 0.28, top - 0.5], [bz + 0.36, top - 0.3], [bz + 0.05, top + 0.25], [bz - 0.75, top + 0.25]], g, x); }
}

/** Maytag MDB4949SKZ: a flat steel door with a long pocket near the top, and the buttons in a block in the middle of it. */
export function frontDishwasher({ k, mats, w, d, h, color, steel, part }: Make) {
  const skin = steel ? mats.brushed(color) : mats.flat(color, 0.35), scoop = mats.flat(steel ? 'hsl(210, 3%, 78%)' : shade(color, -4), 0.34, steel ? 0.35 : 0), shadow = mats.flat('hsl(210, 3%, 48%)', 0.5), black = mats.flat(INK, 0.45), felt = mats.flat('hsl(50, 6%, 80%)', 0.95), dark = mats.flat(GRAPHITE, 0.45), bright = mats.flat(SILVER, 0.25, 0.8), white = mats.flat('hsl(0, 0%, 96%)', 0.4);
  const foot = 2.25, deep = 1.5, back = d - deep, tall = h - foot, pw = w * 0.882, ph = 2.15, py = h - 2.15 - ph, cw = w * 0.45;
  // The tub in its blanket, the black frame the door shuts on, and the toe panel set back under it.
  const tub = mats.flat('hsl(210, 4%, 74%)', 0.3, 0.7), wire = mats.flat('hsl(210, 4%, 56%)', 0.45, 0.4), fy = 2.2, fh = h - 2.6, fz = back - 0.75, rw = w - 4.4, rd = back - 4;
  hollow(k, felt, tub, w - 1.3, h - 4.2, back - 0.2, 0, 3.6, 0.6);
  k.box(dark, w - 1, 3.6, back - 3, 0, 0.2, (back - 3) / 2 + 0.5);
  k.box(black, 0.9, fh, 1.3, -(w - 0.35) / 2 + 0.45, fy, fz).box(black, 0.9, fh, 1.3, (w - 0.35) / 2 - 0.45, fy, fz).box(black, w - 0.35, 1.6, 1.3, 0, fy, fz).box(black, w - 0.35, 1, 1.3, 0, fy + fh - 1, fz);
  k.box(black, w - 0.9, foot + 0.6, 0.6, 0, 0, d - 3);
  // The racks, with rows of tines in the lower one for plates.
  for (const [y, tall] of [[5, 5], [h * 0.52, 4]]) bin(k, wire, rw, tall, rd, 0, y, back - 1.6);
  for (let r = 0; r < 4; r++) for (let i = 0; i < 11; i++) k.box(wire, 0.12, 4, 0.12, -rw / 2 + 1 + (i * (rw - 2)) / 10, 5.2, back - 3 - (r * (rd - 3)) / 3);
  for (const x of [-1, 1]) disc(k, dark, 0.22, 0.08, x * (w / 2 - 1.3), 0.9, d - 2.72);
  part({ turn: OPEN, at: [0, foot, d], axis: 'x' }, (k) => {
  // The inside of the door, steel, with the cup for the soap.
  k.box(tub, w - 2.6, h - 5.8, 0.5, 0, 4, back - 0.25).box(dark, 3.6, 2.2, 0.3, 0, h * 0.55, back - 0.6);
  front(k, skin, cut(rect(w, tall, 0, foot, 0.14), pw, ph, 0, py, 0.1), back, deep, { ease: 0.1 });
  // The pocket: its floor rises to the back, with the vent up in the left corner.
  k.box(shadow, pw + 0.2, ph + 0.2, 0.1, 0, py - 0.1, back + 0.07);
  for (const x of [-1, 1]) { const len = (pw - cw) / 2; across(k, scoop, [[back + 0.1, py], [d - 0.14, py], [d - 0.2, py + 0.12], [back + 0.35, py + ph * 0.8], [back + 0.1, py + ph * 0.86]], len, x * (cw / 2 + len / 2)); }
  for (let i = 0; i < 12; i++) k.box(black, 0.2, 0.17, 0.06, -pw / 2 + 1.1 + i * 0.28, py + ph - 0.26, back + 0.32);
  // The buttons, each with a light over it, around the display.
  front(k, scoop, rect(cw, ph - 0.04, 0, py + 0.02, 0.12), back + 0.2, deep - 0.24, { ease: 0.08 });
  const z = d - 0.045, y = py + ph * 0.42;
  front(k, mats.flat('hsl(220, 8%, 5%)', 0.08), rect(1.85, 0.66, -0.1, y - 0.33, 0.05), z - 0.03, 0.07, { ease: 0.015 });
  for (const bx of [-3.75, -3.05, -2.35, -1.65, 1.45, 2.25, 3, 3.7, 4.4]) {
    const bw = Math.abs(bx) < 2.3 && bx > 0 ? 0.7 : 0.6;
    front(k, shadow, rect(bw, 0.36, bx, y - 0.18, 0.06), z - 0.02, 0.045, { ease: 0.01 }); front(k, scoop, rect(bw - 0.06, 0.3, bx, y - 0.15, 0.05), z - 0.02, 0.07, { ease: 0.015 });
    k.box(dark, bw * 0.55, 0.05, 0.02, bx, y - 0.02, z + 0.05).box(shadow, bw * 0.7, 0.04, 0.02, bx, y - 0.4, z + 0.005).box(shadow, 0.06, 0.06, 0.02, bx, y + 0.42, z + 0.005);
  }
  k.box(shadow, 1.2, 0.05, 0.02, -4, y - 0.62, z + 0.005); disc(k, dark, 0.09, 0.03, w / 2 - 1.7, h - 1.15, d);
  // The name, low on the door: blue in a silver frame.
  const by = foot + 3.4;
  front(k, bright, rect(3.05, 1.1, 0, by - 0.55, 0.1), d - 0.02, 0.1, { ease: 0.03 }); front(k, mats.flat('hsl(224, 52%, 27%)', 0.3), rect(2.86, 0.92, 0, by - 0.46, 0.08), d, 0.12, { ease: 0.03 });
  word(k, white, 'MAYTAG', 0, by, d + 0.13, 2.4, 0.46);
  });
}

/** GE GUD24ESSMWW: a washer with a lid on top, and a dryer held over it on a tall back, with the knobs for both along its lower edge. */
export function stackedLaundry({ k, mats, w, d, h, color, part }: Make) {
  const skin = mats.flat(color, 0.3), lid = mats.flat(shade(color, 1), 0.22), gray = mats.flat('hsl(210, 4%, 80%)', 0.45), seam = mats.flat('hsl(210, 3%, 52%)', 0.6), dark = mats.flat(GRAPHITE, 0.5), chrome = mats.flat(SILVER, 0.2, 0.85), ink = mats.flat('hsl(212, 8%, 48%)', 0.6), blue = mats.flat('hsl(205, 60%, 52%)', 0.5);
  const v = h / 74.875, Y = (n: number) => n * v, deck = Y(32.6), low = Y(47.2), out = d * 0.8;
  // The washer: a plain front, a top that laps over it, and the lid.
  for (const x of [-1, 1]) for (const z of [2.2, d - 2.4]) k.post(dark, 0.75, 0.9, 1, x * (w / 2 - 2), 0, z);
  k.soft(skin, w - 0.1, Y(30.3), d - 0.5, 0, 0.8, (d - 0.5) / 2, 0.55).box(seam, w - 0.5, 0.2, d - 0.9, 0, Y(31), (d - 0.9) / 2);
  k.soft(skin, w, deck - Y(31.15), d, 0, Y(31.15), d / 2, 0.55);
  const lw = w - 3.4, l0 = 7.4, l1 = d - 2, ld = l1 - l0, lz = (l0 + l1) / 2;
  const drum = mats.flat('hsl(210, 4%, 24%)', 0.5), basket = mats.flat(SILVER, 0.3, 0.8), tr = Math.min(lw, ld) / 2 - 1.2, lift = (draw: (k: Kit) => void) => part({ turn: -0.85, at: [0, deck, l0], axis: 'x' }, draw);
  k.slab(seam, lw + 0.3, 0.05, ld + 0.3, 0, deck - 0.01, lz, 1.4).add(basket, new THREE.CylinderGeometry(tr + 0.6, tr + 0.6, 0.04, 48).translate(0, deck + 0.045, lz)).add(drum, new THREE.CylinderGeometry(tr, tr, 0.04, 48).translate(0, deck + 0.06, lz));
  lift((k) => k.add(lid, new THREE.ExtrudeGeometry(roundRect(new THREE.Shape(), lw, ld, 1.3), { depth: 0.22, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.22, bevelOffset: -0.22, bevelSegments: 4, curveSegments: 10 }).rotateX(-Math.PI / 2).translate(0, deck + 0.14, lz)));
  lift((k) => k.slab(gray, 5, 0.03, 0.8, 0, deck + 0.52, l1 - 0.75, 0.38)); for (const x of [-1, 1]) k.soft(skin, 1.5, 0.5, 1, x * (lw / 2 - 1.6), deck + 0.05, l0 - 0.3, 0.2);
  // The back that holds the dryer up, with a panel pressed into it, and a flange down each side.
  const tall = low - deck;
  k.box(skin, w - 1, tall + 0.6, 4.6, 0, deck - 0.3, 2.3);
  front(k, skin, cut(rect(w - 0.8, tall + 0.2, 0, deck - 0.1, 0.1), w * 0.75, tall - 2.4, 0, deck + 0.9, 0.9), 4.5, 0.7, { ease: 0.12 });
  k.box(gray, w * 0.76, tall - 2.2, 0.1, 0, deck + 0.8, 4.65);
  for (const x of [-1, 1]) { across(k, skin, [[4.4, deck - 0.1], [5.8, deck - 0.1], [6.2, deck + tall * 0.5], [7.4, deck + tall * 0.78], [10, low + 0.3], [4.4, low + 0.3]], 0.35, x * (w / 2 - 0.6)); disc(k, seam, 0.16, 0.05, x * (w / 2 - 1.5), low - 0.8, 5.2); }
  // The dryer.
  k.soft(skin, w - 0.4, h - 0.5 - low, out - 0.4, 0, low, (out - 0.4) / 2, 0.7).soft(skin, 8, 0.6, 2, 0, h - 0.62, 1.8, 0.25);
  const dw = w * 0.8, y0 = Y(52), y1 = Y(70.1), big = 3.6, sm = 1.1;
  const doorway = (by: number) => { const s = new THREE.Shape(), x = dw / 2 + by, a = y0 - by, b = y1 + by; s.moveTo(-x + big, a); s.lineTo(x - big, a); s.bezierCurveTo(x - big * 0.5, a, x, a + big * 0.5, x, a + big); s.lineTo(x, b - sm); s.quadraticCurveTo(x, b, x - sm, b); s.lineTo(-x + sm, b); s.quadraticCurveTo(-x, b, -x, b - sm); s.lineTo(-x, a + big); s.bezierCurveTo(-x, a + big * 0.5, -x + big * 0.5, a, -x + big, a); return s; };
  front(k, skin, doorway(0.65), out - 0.6, 0.45, { ease: 0.15 }); front(k, seam, doorway(0.16), out - 0.5, 0.39, { ease: 0.02 }); front(k, drum, doorway(-1.2), out - 0.5, 0.42, { ease: 0.02 });
  const swing = (draw: (k: Kit) => void) => part({ turn: OPEN, at: [dw / 2 + 0.2, 0, out + 0.55], axis: 'y' }, draw);
  swing((k) => front(k, lid, doorway(0), out - 0.4, 0.95, { ease: 0.34 }));
  // Its handle, hollowed behind to get fingers around, and the hinges across from it.
  const hx = -dw / 2 + 1.75, hy = Y(59.2), hh = Y(8.8);
  swing((k) => { front(k, gray, rect(1.5, hh - 0.6, hx + 0.9, hy + 0.3, 0.5), out + 0.5, 0.07, { ease: 0.02 }); k.soft(lid, 1.35, hh, 1.15, hx, hy, out + 0.95, 0.42); });
  for (const y of [Y(55.4), Y(66)]) k.soft(chrome, 0.4, 1.7, 0.5, dw / 2 + 0.2, y, out - 0.02, 0.12);
  // The controls, on a panel that leans out to you at its foot.
  const c0 = low + 0.2, c1 = Y(52.2), foot = out + 0.55, head = out - 0.15, lean = Math.atan2(foot - head, c1 - c0), cm = (c0 + c1) / 2, cz = (foot + head) / 2 + 0.01, put = (m: THREE.Material, dx: number, dy: number, pw: number, ph: number) => plate(k, m, pw, ph, 0.02, dx, dy, 0, cm, cz, lean);
  across(k, skin, [[out - 2, c0 - 0.2], [foot - 0.35, c0 - 0.2], [foot, c0 + 0.15], [head, c1], [out - 2, c1]], w - 0.4);
  const knob = (x: number, dy: number, r: number, ticks: number) => {
    const y = cm + dy * Math.cos(lean), z = cz - dy * Math.sin(lean);
    disc(k, chrome, r * 0.98, 0.14, x, y, z, lean, r); disc(k, gray, r * 0.84, 0.35, x, y, z + 0.1, lean, r * 0.9); disc(k, lid, r * 0.72, 0.75, x, y, z + 0.15, lean, r * 0.8); plate(k, lid, r * 0.4, r * 1.4, 0.35, 0, 0, x, y, z + 0.85, lean); plate(k, ink, 0.07, r * 0.5, 0.02, 0, r * 0.4, x, y, z + 1.2, lean);
    for (let i = 0; i < ticks; i++) { const a = (i / ticks) * Math.PI * 2 + 0.2, q = r + 0.22; put(i < ticks / 3 ? blue : ink, x + Math.cos(a) * q, dy + Math.sin(a) * q, 0.1, 0.1); if (i % 2 === 0) put(ink, x + Math.cos(a) * (q + 0.5), dy + Math.sin(a) * (q + 0.36), 0.5, 0.07); }
  };
  knob(-w * 0.385, 0.35, 1.22, 20); knob(w * 0.385, 0.35, 1.22, 20); knob(-w * 0.125, -0.75, 0.84, 12); knob(w * 0.005, -0.75, 0.84, 12);
  put(ink, -w * 0.125, 0.6, 1.3, 0.1); put(ink, w * 0.005, 0.6, 1.1, 0.1);
  for (let i = 0; i < 5; i++) { put(i % 2 ? blue : ink, -w * 0.225, 0.6 - i * 0.42, 0.12, 0.12); put(ink, -w * 0.195, 0.6 - i * 0.42, 0.5, 0.06); }
  for (const x of [-w * 0.3, -w * 0.262, w * 0.255]) { put(dark, x, -0.75, 0.42, 0.42); put(ink, x, -1.3, 0.75, 0.07); }
  // The round maker's mark, with a ring in it, and the line of words beside it.
  const gx = w * 0.12, gy = cm - 0.75 * Math.cos(lean), gz = cz + 0.75 * Math.sin(lean);
  disc(k, ink, 0.42, 0.03, gx, gy, gz, lean); disc(k, skin, 0.36, 0.04, gx, gy, gz, lean); word(k, ink, 'GE', gx, gy, gz + 0.06, 0.5, 0.3);
  put(ink, w * 0.19, -0.67, 2, 0.1); put(ink, w * 0.185, -0.87, 1.7, 0.06); k.soft(dark, 1, 0.36, 0.12, -w / 2 + 1.5, c0 - 0.02, foot, 0.05);
}
