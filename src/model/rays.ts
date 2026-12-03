/** Finds the first thing a straight line runs into, among thousands of triangles. Places are x, height, then y on the plan. */

const LEAF = 4, BINS = 12;

export interface Tree {
  /** Low and high corner of each box. */
  box: Float32Array;
  /** The second box inside this one (the first comes right after it), or -1 for a box of triangles. */
  next: Int32Array;
  first: Int32Array; count: Int32Array;
  /** One corner of each triangle, and the two edges that leave it. */
  tri: Float32Array;
  /** Which triangle it was to start with. */
  from: Int32Array;
}

/** What the last line hit: how far away, which triangle, and whether it was the triangle's front. */
export const struck = { t: Infinity, tri: -1, front: true };

/** Sort triangles, nine numbers each, into boxes inside boxes. */
export function grow(points: Float32Array): Tree {
  const n = points.length / 9, order = Int32Array.from({ length: n }, (_, i) => i), lo = new Float32Array(n * 3), hi = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) {
    const p = points[i * 9 + a], q = points[i * 9 + 3 + a], r = points[i * 9 + 6 + a];
    lo[i * 3 + a] = Math.min(p, q, r); hi[i * 3 + a] = Math.max(p, q, r);
  }
  const mid = (i: number, a: number) => (lo[i * 3 + a] + hi[i * 3 + a]) / 2, box: number[] = [], next: number[] = [], first: number[] = [], count: number[] = [];
  const area = (b: Float64Array) => { const x = b[3] - b[0], y = b[4] - b[1], z = b[5] - b[2]; return x < 0 ? 0 : x * y + y * z + z * x; };
  const empty = () => new Float64Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  const add = (b: Float64Array, i: number) => { for (let a = 0; a < 3; a++) { if (lo[i * 3 + a] < b[a]) b[a] = lo[i * 3 + a]; if (hi[i * 3 + a] > b[a + 3]) b[a + 3] = hi[i * 3 + a]; } };
  const join = (b: Float64Array, c: Float64Array) => { for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], c[a]); b[a + 3] = Math.max(b[a + 3], c[a + 3]); } };
  const build = (from: number, to: number) => {
    const at = next.length, b = empty();
    for (let i = from; i < to; i++) add(b, order[i]);
    box.push(...b); next.push(-1); first.push(from); count.push(to - from);
    if (to - from <= LEAF) return;
    // Cut where the two halves come out smallest for how many triangles they hold.
    let best = Infinity, axis = -1, cut = 0;
    for (let a = 0; a < 3; a++) {
      let low = Infinity, high = -Infinity;
      for (let i = from; i < to; i++) { const m = mid(order[i], a); low = Math.min(low, m); high = Math.max(high, m); }
      if (high - low < 1e-5) continue;
      const bins = Array.from({ length: BINS }, () => ({ b: empty(), n: 0 })), k = BINS / (high - low);
      for (let i = from; i < to; i++) { const q = bins[Math.min(BINS - 1, Math.floor((mid(order[i], a) - low) * k))]; add(q.b, order[i]); q.n++; }
      const after = new Float64Array(BINS), all = empty();
      for (let i = BINS - 1, c = 0; i > 0; i--) { join(all, bins[i].b); c += bins[i].n; after[i] = area(all) * c; }
      const so = empty();
      for (let i = 0, c = 0; i + 1 < BINS; i++) { join(so, bins[i].b); c += bins[i].n; const cost = area(so) * c + after[i + 1]; if (c && c < to - from && cost < best) { best = cost; axis = a; cut = low + (i + 1) / k; } }
    }
    if (axis < 0) return;
    let i = from, j = to - 1;
    while (i <= j) { if (mid(order[i], axis) < cut) i++; else { const s = order[i]; order[i] = order[j]; order[j] = s; j--; } }
    if (i === from || i === to) i = (from + to) >> 1;
    build(from, i);
    next[at] = next.length;
    build(i, to);
  };
  if (n) build(0, n);
  const tri = new Float32Array(n * 9);
  order.forEach((i, k) => { for (let a = 0; a < 3; a++) { const p = points[i * 9 + a]; tri[k * 9 + a] = p; tri[k * 9 + 3 + a] = points[i * 9 + 3 + a] - p; tri[k * 9 + 6 + a] = points[i * 9 + 6 + a] - p; } });
  return { box: Float32Array.from(box), next: Int32Array.from(next), first: Int32Array.from(first), count: Int32Array.from(count), tri, from: order };
}

const stack = new Int32Array(64), near = new Float64Array(64);

/** How far along a line a box starts, or Infinity when the line misses it. `i` is one over the direction. */
function enter(box: Float32Array, b: number, ox: number, oy: number, oz: number, ix: number, iy: number, iz: number): number {
  let lo = (box[b] - ox) * ix, hi = (box[b + 3] - ox) * ix, s: number;
  if (lo > hi) { s = lo; lo = hi; hi = s; }
  let a = (box[b + 1] - oy) * iy, c = (box[b + 4] - oy) * iy;
  if (a > c) { s = a; a = c; c = s; }
  if (a > lo) lo = a; if (c < hi) hi = c;
  a = (box[b + 2] - oz) * iz; c = (box[b + 5] - oz) * iz;
  if (a > c) { s = a; a = c; c = s; }
  if (a > lo) lo = a; if (c < hi) hi = c;
  if (lo < 0) lo = 0;
  return lo <= hi + 1e-4 ? lo : Infinity;
}

/** Follow a line. True when it hits something closer than `far`, and then `struck` says what. With `any`, the first thing found will do. */
export function cast(t: Tree, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far = Infinity, any = false): boolean {
  const { box, tri, next, first, count } = t, ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12);
  let best = far, found = -1, front = true, top = 0;
  stack[0] = 0; near[0] = next.length ? enter(box, 0, ox, oy, oz, ix, iy, iz) : Infinity;
  while (top >= 0) {
    const n = stack[top], from = near[top--];
    if (from >= best) continue;
    const two = next[n];
    if (two >= 0) {
      const one = n + 1, a = enter(box, one * 6, ox, oy, oz, ix, iy, iz), b = enter(box, two * 6, ox, oy, oz, ix, iy, iz);
      // The nearer one goes on top.
      if (a < b) {
        if (b < best) { stack[++top] = two; near[top] = b; }
        if (a < best) { stack[++top] = one; near[top] = a; }
      } else {
        if (a < best) { stack[++top] = one; near[top] = a; }
        if (b < best) { stack[++top] = two; near[top] = b; }
      }
      continue;
    }
    for (let k = first[n], end = k + count[n]; k < end; k++) {
      const i = k * 9, e1x = tri[i + 3], e1y = tri[i + 4], e1z = tri[i + 5], e2x = tri[i + 6], e2y = tri[i + 7], e2z = tri[i + 8];
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-9 && det < 1e-9) continue;
      const f = 1 / det, sx = ox - tri[i], sy = oy - tri[i + 1], sz = oz - tri[i + 2], u = (sx * px + sy * py + sz * pz) * f;
      if (u < -1e-6 || u > 1.000001) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) * f;
      if (v < -1e-6 || u + v > 1.000001) continue;
      const d = (e2x * qx + e2y * qy + e2z * qz) * f;
      if (d <= 1e-3 || d >= best) continue;
      best = d; found = k; front = det > 0;
      if (any) { top = -1; break; }
    }
  }
  struck.t = best; struck.tri = found; struck.front = front;
  return found >= 0;
}
