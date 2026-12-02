import type { StoredTexture } from '../model/types';

/** Turns a photo into one clean repeat: straighten, even out the light, then blend the edges. */

export interface Pt { x: number; y: number }
export type Quad = [Pt, Pt, Pt, Pt]; // top-left, top-right, bottom-right, bottom-left, as 0..1 of the photo

export const FULL: Quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

export async function loadPhoto(file: Blob, max = 1600): Promise<ImageData> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return ctx.getImageData(0, 0, c.width, c.height);
  } finally { URL.revokeObjectURL(url); }
}

/** Maps the unit square onto a four-sided shape, with perspective. */
export function squareToQuad(q: Quad): (u: number, v: number) => Pt {
  const [p0, p1, p2, p3] = q;
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  const det = dx1 * dy2 - dx2 * dy1 || 1e-9;
  const g = (dx3 * dy2 - dx2 * dy3) / det, h = (dx1 * dy3 - dx3 * dy1) / det;
  const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + h * p3.x;
  const d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + h * p3.y;
  return (u, v) => {
    const w = g * u + h * v + 1;
    return { x: (a * u + b * v + p0.x) / w, y: (d * u + e * v + p0.y) / w };
  };
}

/** Width over height of the selected shape, from its average side lengths. */
export function quadAspect(q: Quad, w: number, h: number): number {
  const len = (a: Pt, b: Pt) => Math.hypot((a.x - b.x) * w, (a.y - b.y) * h);
  return (len(q[0], q[1]) + len(q[3], q[2])) / Math.max(1e-6, len(q[0], q[3]) + len(q[1], q[2]));
}

/** `su` and `sv` above 1 read past the far edges of the selection. */
function warp(src: ImageData, q: Quad, W: number, H: number, su = 1, sv = 1): ImageData {
  const out = new ImageData(W, H);
  const map = squareToQuad(q);
  const s = src.data, sw = src.width, sh = src.height;
  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++, i += 4) {
      const p = map(((x + 0.5) / W) * su, ((y + 0.5) / H) * sv);
      const fx = Math.min(sw - 1.001, Math.max(0, p.x * sw - 0.5)), fy = Math.min(sh - 1.001, Math.max(0, p.y * sh - 0.5));
      const x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0;
      const a = (y0 * sw + x0) * 4, b = a + 4, c = a + sw * 4, d = c + 4;
      for (let k = 0; k < 3; k++) {
        out.data[i + k] = (s[a + k] * (1 - tx) + s[b + k] * tx) * (1 - ty) + (s[c + k] * (1 - tx) + s[d + k] * tx) * ty;
      }
      out.data[i + 3] = 255;
    }
  }
  return out;
}

/** Cancel slow changes in brightness, such as a window on one side, without flattening the pattern. */
function evenLight(img: ImageData) {
  const N = 4, { width: W, height: H, data } = img;
  const sum = new Float64Array(N * N), cnt = new Float64Array(N * N);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
    const c = Math.min(N - 1, ((y * N) / H) | 0) * N + Math.min(N - 1, ((x * N) / W) | 0);
    sum[c] += data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
    cnt[c]++;
  }
  const cell = sum.map((v, i) => v / Math.max(1, cnt[i]));
  const mean = cell.reduce((a, b) => a + b, 0) / cell.length;
  const at = (x: number, y: number) => cell[Math.min(N - 1, Math.max(0, y)) * N + Math.min(N - 1, Math.max(0, x))];
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
    const gx = (x / W) * N - 0.5, gy = (y / H) * N - 0.5, x0 = Math.floor(gx), y0 = Math.floor(gy), tx = gx - x0, ty = gy - y0;
    const local = (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
    const k = Math.min(1.6, Math.max(0.6, mean / Math.max(8, local)));
    data[i] *= k; data[i + 1] *= k; data[i + 2] *= k;
  }
}

/**
 * Fade the far edge into the near edge so they meet. The overlap is used up,
 * so the result is narrower than the input by `band` pixels.
 */
function blendX(img: ImageData, band: number): ImageData {
  const W = img.width - band, H = img.height;
  const out = new ImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4, a = (y * img.width + x) * 4, b = (y * img.width + x + W) * 4;
    const t = x < band ? (x + 0.5) / band : 1;
    for (let k = 0; k < 4; k++) out.data[o + k] = t >= 1 ? img.data[a + k] : img.data[a + k] * t + img.data[b + k] * (1 - t);
  }
  return out;
}

function transpose(img: ImageData): ImageData {
  const out = new ImageData(img.height, img.width);
  const src = new Uint32Array(img.data.buffer), dst = new Uint32Array(out.data.buffer);
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) dst[x * img.height + y] = src[y * img.width + x];
  return out;
}

export interface TileSettings {
  quad: Quad;
  /** Real width and height of the selected area, in inches. */
  widthIn: number;
  heightIn: number;
  /** 0 to 0.4 of each side. */
  blend: number;
  even: boolean;
}

export interface MadeTexture extends StoredTexture { widthIn: number; heightIn: number }

export function makeTile(src: ImageData, s: TileSettings, max = 1024): MadeTexture {
  const aspect = s.widthIn / s.heightIn;
  const natural = Math.max(
    Math.hypot((s.quad[1].x - s.quad[0].x) * src.width, (s.quad[1].y - s.quad[0].y) * src.height),
    Math.hypot((s.quad[3].x - s.quad[0].x) * src.width, (s.quad[3].y - s.quad[0].y) * src.height),
  );
  const long = Math.round(Math.min(max, Math.max(64, natural)));
  const W = Math.max(16, Math.round(aspect >= 1 ? long : long * aspect));
  const H = Math.max(16, Math.round(aspect >= 1 ? long / aspect : long));
  const bx = Math.round(W * s.blend), by = Math.round(H * s.blend);
  // Where the photo carries on past the selection, blend with that and keep the repeat's exact size.
  const map = squareToQuad(s.quad);
  const inside = (u: number, v: number) => { const q = map(u, v); return q.x >= 0 && q.x <= 1 && q.y >= 0 && q.y <= 1; };
  const ex = bx > 1 && inside(1 + bx / W, 0) && inside(1 + bx / W, 1) ? bx : 0;
  const ey = by > 1 && inside(0, 1 + by / H) && inside(1, 1 + by / H) ? by : 0;
  let img = warp(src, s.quad, W + ex, H + ey, 1 + ex / W, 1 + ey / H);
  if (s.even) evenLight(img);
  if (bx > 1) img = blendX(img, bx);
  if (by > 1) img = transpose(blendX(transpose(img), by));
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  c.getContext('2d')!.putImageData(img, 0, 0);
  return {
    src: c.toDataURL('image/jpeg', 0.9), w: img.width, h: img.height,
    widthIn: (s.widthIn * img.width) / W, heightIn: (s.heightIn * img.height) / H,
  };
}

/** Average color of the selection, for the fallback swatch. */
export function averageColor(src: ImageData, q: Quad): [number, number, number] {
  const map = squareToQuad(q), t = [0, 0, 0];
  const N = 40;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const p = map((x + 0.5) / N, (y + 0.5) / N);
    const i = (Math.min(src.height - 1, Math.max(0, (p.y * src.height) | 0)) * src.width + Math.min(src.width - 1, Math.max(0, (p.x * src.width) | 0))) * 4;
    for (let k = 0; k < 3; k++) t[k] += src.data[i + k];
  }
  return t.map((v) => Math.round(v / (N * N))) as [number, number, number];
}

/**
 * Finds how far a brightness grid has to slide before it matches itself.
 * Returns the repeat as a fraction of the width, or null when nothing stands out.
 */
export function findPeriod(grid: Float32Array, W: number, H: number): number | null {
  const lo = Math.max(4, Math.floor(W * 0.08)), hi = Math.floor(W * 0.7);
  let mean = 0;
  for (const v of grid) mean += v;
  mean /= grid.length;
  let variance = 0;
  for (const v of grid) variance += (v - mean) ** 2;
  variance /= grid.length;
  if (variance < 1) return null;
  const score = new Float32Array(hi + 2);
  for (let lag = 1; lag <= hi + 1; lag++) {
    let d = 0;
    const n = (W - lag) * H;
    for (let y = 0; y < H; y++) for (let x = 0; x < W - lag; x++) d += (grid[y * W + x] - grid[y * W + x + lag]) ** 2;
    score[lag] = 1 - d / n / (2 * variance);
  }
  // The first strong peak is the repeat; later ones are multiples of it.
  let top = -1;
  for (let l = lo; l <= hi; l++) if (score[l] >= score[l - 1] && score[l] >= score[l + 1]) top = Math.max(top, score[l]);
  if (top < 0.35) return null;
  for (let l = lo; l <= hi; l++) if (score[l] >= score[l - 1] && score[l] >= score[l + 1] && score[l] >= top * 0.9) return l / W;
  return null;
}

/** Shrinks the selection to one repeat in each direction where a repeat is clear. */
export function findRepeat(src: ImageData, quad: Quad): { quad: Quad; x: boolean; y: boolean } {
  const N = 200, map = squareToQuad(quad);
  const g = new Float32Array(N * N), gt = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const p = map((x + 0.5) / N, (y + 0.5) / N);
    const i = (Math.min(src.height - 1, (p.y * src.height) | 0) * src.width + Math.min(src.width - 1, (p.x * src.width) | 0)) * 4;
    const l = src.data[i] * 0.3 + src.data[i + 1] * 0.59 + src.data[i + 2] * 0.11;
    g[y * N + x] = l; gt[x * N + y] = l;
  }
  const px = findPeriod(g, N, N), py = findPeriod(gt, N, N);
  const u = px ?? 1, v = py ?? 1;
  return { quad: [map(0, 0), map(u, 0), map(u, v), map(0, v)], x: px !== null, y: py !== null };
}
