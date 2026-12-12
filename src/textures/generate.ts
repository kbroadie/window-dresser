import { hslToRgb, parseColor, shade } from '../model/color';
import type { GenKind, GenTexture, StoredTexture } from '../model/types';

/** Draws seamless textures in code. Everything wraps at the edges, so a repeat never shows a seam. */

export const GEN_INFO: Record<GenKind, { label: string; feature: string; colors: string[]; defaults: { widthIn: number; featureIn: number } }> = {
  terrazzo: { label: 'Terrazzo', feature: 'Chip size', colors: ['Base', 'Chip 1', 'Chip 2', 'Chip 3'], defaults: { widthIn: 24, featureIn: 0.8 } },
  limestone: { label: 'Limestone', feature: 'Cloud size', colors: ['Base', 'Shadow'], defaults: { widthIn: 48, featureIn: 8 } },
  marble: { label: 'Marble', feature: 'Vein spacing', colors: ['Base', 'Vein'], defaults: { widthIn: 48, featureIn: 16 } },
  checker: { label: 'Checker', feature: 'Square size', colors: ['Dark', 'Light'], defaults: { widthIn: 24, featureIn: 12 } },
  wood: { label: 'Wood planks', feature: 'Plank width', colors: ['Base', 'Grain'], defaults: { widthIn: 36, featureIn: 6 } },
  palm: { label: 'Palm leaves', feature: 'Leaf length', colors: ['Background', 'Leaf 1', 'Leaf 2', 'Leaf 3'], defaults: { widthIn: 20.5, featureIn: 11 } },
  cane: { label: 'Rattan cane', feature: 'Weave size', colors: ['Cane', 'Gap'], defaults: { widthIn: 4, featureIn: 1 } },
  grasscloth: { label: 'Grasscloth', feature: 'Strand width', colors: ['Base', 'Strand'], defaults: { widthIn: 18, featureIn: 0.2 } },
  diamond: { label: 'Diamond panel', feature: 'Diamond width', colors: ['Face', 'Groove'], defaults: { widthIn: 12, featureIn: 12 } },
  plaster: { label: 'Plaster', feature: 'Trowel size', colors: ['Base', 'Shadow'], defaults: { widthIn: 36, featureIn: 7 } },
  carpet: { label: 'Carpet', feature: 'Tuft size', colors: ['Base', 'Shadow'], defaults: { widthIn: 10, featureIn: 0.18 } },
  block: { label: 'Painted block', feature: 'Course height', colors: ['Face', 'Joint'], defaults: { widthIn: 16, featureIn: 8 } },
  grain: { label: 'Wood grain', feature: 'Board width', colors: ['Base', 'Grain'], defaults: { widthIn: 96, featureIn: 7 } },
  veneer: { label: 'Veneer', feature: 'Streak width', colors: ['Base', 'Grain'], defaults: { widthIn: 36, featureIn: 1.5 } },
};

function random(seed: number) {
  let a = (Math.round(seed * 9973) + 0x6d2b79f5) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth noise on a grid that wraps, so left meets right and top meets bottom. */
function wrapNoise(nx: number, ny: number, rnd: () => number) {
  const g = Float32Array.from({ length: nx * ny }, rnd);
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (u: number, v: number) => {
    const x = (((u % 1) + 1) % 1) * nx, y = (((v % 1) + 1) % 1) * ny;
    const x0 = Math.floor(x) % nx, y0 = Math.floor(y) % ny, x1 = (x0 + 1) % nx, y1 = (y0 + 1) % ny;
    const tx = ease(x - Math.floor(x)), ty = ease(y - Math.floor(y));
    const a = g[y0 * nx + x0] * (1 - tx) + g[y0 * nx + x1] * tx;
    const b = g[y1 * nx + x0] * (1 - tx) + g[y1 * nx + x1] * tx;
    return a * (1 - ty) + b * ty;
  };
}

const rgb = (c: string) => hslToRgb(parseColor(c) ?? { h: 0, s: 0, l: 80 });

type Shader = (u: number, v: number) => [number, number, number];
function fillPixels(ctx: CanvasRenderingContext2D, W: number, H: number, f: Shader) {
  const img = ctx.createImageData(W, H);
  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++, i += 4) {
      const [r, g, b] = f(x / W, y / H);
      img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

const mix = (a: number[], b: number[], t: number): [number, number, number] => {
  const k = Math.min(1, Math.max(0, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
};

/** Repeat a drawing at every neighbor, so shapes that cross an edge come back on the other side. */
function wrapped(ctx: CanvasRenderingContext2D, W: number, H: number, x: number, y: number, draw: () => void) {
  for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) {
    ctx.save();
    ctx.translate(x + dx, y + dy);
    draw();
    ctx.restore();
  }
}

/** Nudge a feature so a whole number of them fits, or the repeat would show. */
const whole = (width: number, feature: number) => Math.max(1, Math.round(width / feature));

export function paint(ctx: CanvasRenderingContext2D, g: GenTexture, W: number, H: number) {
  const rnd = random(g.seed);
  const ppi = W / g.widthIn;
  const c = (i: number) => g.colors[i] ?? g.colors[g.colors.length - 1];
  const base = rgb(c(0)), second = rgb(c(1));

  switch (g.kind) {
    case 'limestone':
    case 'plaster': {
      const n = whole(g.widthIn, g.featureIn);
      const layers = [1, 2, 4, 12].map((k) => wrapNoise(n * k, n * k * (g.kind === 'limestone' ? 2 : 1), rnd));
      const fleck = random(g.seed + 1);
      fillPixels(ctx, W, H, (u, v) => {
        const t = layers[0](u, v) * 0.45 + layers[1](u, v) * 0.3 + layers[2](u, v) * 0.15 + layers[3](u, v) * 0.1;
        return mix(base, second, (t - 0.32) * 1.7 + (fleck() - 0.5) * 0.06);
      });
      break;
    }
    case 'marble': {
      const n = whole(g.widthIn, g.featureIn);
      const warp = [2, 4, 8].map((k) => wrapNoise(n * k, n * k, rnd));
      const cloud = wrapNoise(n * 2, n * 2, rnd);
      fillPixels(ctx, W, H, (u, v) => {
        const w = warp[0](u, v) * 0.9 + warp[1](u, v) * 0.4 + warp[2](u, v) * 0.15;
        const vein = Math.abs(Math.sin(Math.PI * (n * (u + v) + w * 1.6)));
        return mix(base, second, Math.pow(1 - vein, 9) * 0.85 + cloud(u, v) * 0.14);
      });
      break;
    }
    case 'terrazzo': {
      ctx.fillStyle = c(0);
      ctx.fillRect(0, 0, W, H);
      const chips = Math.min(2600, (g.widthIn * g.widthIn * (H / W)) / (g.featureIn * g.featureIn) * 0.85);
      for (let i = 0; i < chips; i++) {
        const r = (g.featureIn * ppi * (0.18 + Math.pow(rnd(), 2) * 0.55));
        const sides = 4 + Math.floor(rnd() * 4), spin = rnd() * 6.28;
        const pts = Array.from({ length: sides }, (_, k) => {
          const a = spin + (k / sides) * 6.28, q = r * (0.65 + rnd() * 0.5);
          return [Math.cos(a) * q, Math.sin(a) * q];
        });
        const fill = shade(c(1 + Math.floor(rnd() * Math.max(1, g.colors.length - 1))), (rnd() - 0.5) * 8);
        wrapped(ctx, W, H, rnd() * W, rnd() * H, () => {
          ctx.fillStyle = fill;
          ctx.beginPath();
          pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.fill();
        });
      }
      break;
    }
    case 'checker': {
      const n = Math.max(2, 2 * Math.round(g.widthIn / g.featureIn / 2));
      const s = W / n;
      for (let y = 0; y < Math.round(H / s); y++) for (let x = 0; x < n; x++) {
        ctx.fillStyle = c((x + y) % 2);
        ctx.fillRect(x * s, y * s, s + 0.5, s + 0.5);
      }
      const n1 = wrapNoise(n * 3, n * 3, rnd);
      const img = ctx.getImageData(0, 0, W, H);
      for (let i = 0, p = 0; i < W * H; i++, p += 4) {
        const k = (n1((i % W) / W, Math.floor(i / W) / H) - 0.5) * 16;
        img.data[p] += k; img.data[p + 1] += k; img.data[p + 2] += k;
      }
      ctx.putImageData(img, 0, 0);
      break;
    }
    case 'wood': {
      const planks = whole(g.widthIn, g.featureIn);
      const tone = Array.from({ length: planks }, () => rnd());
      const grain = wrapNoise(planks * 14, 4, rnd), fine = wrapNoise(planks * 46, 10, rnd);
      fillPixels(ctx, W, H, (u, v) => {
        const p = Math.floor(u * planks), edge = (u * planks) % 1;
        const t = grain(u, v + tone[p]) * 0.5 + fine(u, v + tone[p] * 2) * 0.3 + tone[p] * 0.28;
        const gap = edge < 0.008 || edge > 0.992 ? 0.35 : 0;
        return mix(base, second, t * 0.95 - 0.12 + gap);
      });
      break;
    }
    case 'veneer': {
      // Sliced veneer: fine streaks that run the length of a panel and waver a little, with no seams between boards.
      const n = whole(g.widthIn, g.featureIn), streak = wrapNoise(n, 3, rnd), fine = wrapNoise(n * 4, 5, rnd), wave = wrapNoise(3, 4, rnd), cloud = wrapNoise(2, 2, rnd);
      fillPixels(ctx, W, H, (u, v) => {
        const w = u + (wave(u, v) - 0.5) * 0.05, t = Math.pow(streak(w, v), 1.6) * 0.62 + fine(w, v) * 0.3 + cloud(u, v) * 0.22;
        return mix(base, second, t * 1.1 - 0.22);
      });
      break;
    }
    case 'grain': {
      // Long grain that runs across, for planks cut from it one board at a time.
      const rows = whole(g.widthIn, g.featureIn), tone = Array.from({ length: rows }, () => rnd());
      const streak = wrapNoise(3, rows * 9, rnd), fine = wrapNoise(7, rows * 34, rnd), knot = wrapNoise(9, rows * 2, rnd);
      fillPixels(ctx, W, H, (u, v) => {
        const r = Math.min(rows - 1, Math.floor(v * rows));
        const t = streak(u + tone[r], v) * 0.5 + fine(u + tone[r] * 3, v) * 0.32 + tone[r] * 0.3 + Math.pow(knot(u, v), 7) * 0.9;
        return mix(base, second, t * 0.95 - 0.16);
      });
      break;
    }
    case 'carpet': {
      const n = whole(g.widthIn, g.featureIn);
      const tufts = wrapNoise(n, n, rnd), fine = wrapNoise(n * 2, n * 2, rnd), worn = wrapNoise(4, 4, rnd);
      fillPixels(ctx, W, H, (u, v) => mix(base, second, tufts(u, v) * 0.7 + fine(u, v) * 0.5 + worn(u, v) * 0.12 - 0.22));
      break;
    }
    case 'block': {
      const rows = whole(g.widthIn, g.featureIn), rough = wrapNoise(56, 56, rnd), joint = 0.2 / g.featureIn;
      fillPixels(ctx, W, H, (u, v) => {
        const r = v * rows, row = Math.floor(r), y = r - row, x = ((u * rows) / 2 + (row % 2) * 0.5) % 1;
        return mix(base, second, (y < joint || y > 1 - joint || x < joint / 2 || x > 1 - joint / 2 ? 0.8 : 0) + rough(u, v) * 0.16);
      });
      break;
    }
    case 'grasscloth': {
      const n = whole(g.widthIn, g.featureIn);
      const strands = wrapNoise(5, n, rnd), knots = wrapNoise(Math.ceil(n / 3), n, rnd);
      fillPixels(ctx, W, H, (u, v) => mix(base, second, strands(u, v) * 0.75 + Math.pow(knots(u, v), 4) * 0.4 - 0.1));
      break;
    }
    case 'diamond': {
      const n = whole(g.widthIn, g.featureIn), s = W / n;
      ctx.fillStyle = c(0);
      ctx.fillRect(0, 0, W, H);
      for (const [off, color] of [[0, c(1)]] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.2, ppi * 0.12);
        ctx.beginPath();
        for (let i = -n * 2; i <= n * 3; i++) {
          ctx.moveTo(i * s + off, 0); ctx.lineTo(i * s + H / 2 + off, H);
          ctx.moveTo(i * s + off, 0); ctx.lineTo(i * s - H / 2 + off, H);
        }
        ctx.stroke();
      }
      break;
    }
    case 'cane': {
      const n = whole(g.widthIn, g.featureIn), s = W / n;
      ctx.fillStyle = c(0);
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = c(1);
      for (let y = 0; y < Math.round(H / s); y++) for (let x = 0; x < n; x++) {
        wrapped(ctx, W, H, (x + 0.5) * s, (y + 0.5) * s, () => {
          ctx.beginPath();
          for (let k = 0; k < 8; k++) ctx.lineTo(Math.cos(k * 0.785 + 0.39) * s * 0.27, Math.sin(k * 0.785 + 0.39) * s * 0.27);
          ctx.fill();
        });
      }
      break;
    }
    case 'palm': {
      ctx.fillStyle = c(0);
      ctx.fillRect(0, 0, W, H);
      const L = g.featureIn * ppi;
      const fronds = Math.round(Math.max(9, ((W * H) / (L * L)) * 5.5));
      for (let i = 0; i < fronds; i++) {
        const color = c(1 + (i % Math.max(1, g.colors.length - 1)));
        const spin = rnd() * 6.28, len = L * (0.75 + rnd() * 0.4), bend = (rnd() - 0.5) * 0.5;
        const n = 13;
        // Spread the fronds evenly instead of leaving bald patches to chance.
        const gx = (i * 0.7549 + rnd() * 0.12) % 1, gy = (i * 0.5698 + rnd() * 0.12) % 1;
        wrapped(ctx, W, H, gx * W, gy * H, () => {
          ctx.rotate(spin);
          for (const sideSign of [-1, 1]) {
            for (let k = 0; k < n; k++) {
              const t = k / n;
              const px = (t - 0.5) * len, py = Math.sin(t * 2.4) * bend * len * 0.5;
              const leaf = len * 0.42 * Math.sin(0.5 + t * 2.4);
              ctx.save();
              ctx.translate(px, py);
              ctx.rotate(sideSign * (1.15 - t * 0.75));
              ctx.fillStyle = sideSign > 0 ? color : shade(color, 5);
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.quadraticCurveTo(leaf * 0.4, -len * 0.034, leaf, 0);
              ctx.quadraticCurveTo(leaf * 0.4, len * 0.034, 0, 0);
              ctx.fill();
              ctx.restore();
            }
          }
          ctx.strokeStyle = shade(color, -8);
          ctx.lineWidth = Math.max(1, len * 0.011);
          ctx.beginPath();
          for (let k = 0; k <= n; k++) ctx.lineTo((k / n - 0.5) * len, Math.sin((k / n) * 2.4) * bend * len * 0.5);
          ctx.stroke();
        });
      }
      break;
    }
  }
}

/** How deep the relief of each kind is, in inches from its lowest to its highest. Kinds that aren't here are flat. */
export const RELIEF: Partial<Record<GenKind, number>> = { block: 0.4, wood: 0.06, cane: 0.12, grasscloth: 0.05, diamond: 0.12, plaster: 0.05, carpet: 0.3, grain: 0.02, veneer: 0.008 };

/**
 * The shape of a finish as heights, white highest and black lowest, from 0 to RELIEF inches, made into bumps that the light falls on.
 * It lines up with paint() and wraps the same way. False for a finish that is flat.
 */
export function relief(ctx: CanvasRenderingContext2D, g: GenTexture, W: number, H: number): boolean {
  if (!RELIEF[g.kind]) return false;
  const rnd = random(g.seed + 7), ppi = W / g.widthIn, gray = (k: number) => `rgb(${Math.round(k * 255)}, ${Math.round(k * 255)}, ${Math.round(k * 255)})`;
  const noise = (f: (u: number, v: number) => number) => fillPixels(ctx, W, H, (u, v) => { const k = Math.max(0, Math.min(255, f(u, v) * 255)); return [k, k, k]; });
  switch (g.kind) {
    case 'block': {
      const rows = whole(g.widthIn, g.featureIn), rough = wrapNoise(56, 56, rnd), joint = 0.2 / g.featureIn;
      noise((u, v) => {
        const r = v * rows, row = Math.floor(r), y = r - row, x = ((u * rows) / 2 + (row % 2) * 0.5) % 1;
        const edge = Math.min(y, 1 - y, x * 2, (1 - x) * 2) / joint;
        return (edge < 1 ? 0.15 : Math.min(1, 0.7 + (edge - 1) * 0.15)) + rough(u, v) * 0.15;
      });
      return true;
    }
    case 'wood': {
      const planks = whole(g.widthIn, g.featureIn), grain = wrapNoise(planks * 14, 4, rnd);
      noise((u, v) => { const edge = (u * planks) % 1, d = Math.min(edge, 1 - edge) * g.featureIn; return (d < 0.04 ? 0 : Math.min(1, 0.6 + d * 2)) - grain(u, v) * 0.08; });
      return true;
    }
    case 'grain': case 'veneer': {
      // Open grain sits a little lower than the wood around it.
      const n = whole(g.widthIn, g.featureIn), across = g.kind === 'grain', streak = across ? wrapNoise(3, n * 9, rnd) : wrapNoise(n, 3, rnd), fine = across ? wrapNoise(7, n * 34, rnd) : wrapNoise(n * 4, 5, rnd);
      noise((u, v) => 1 - streak(u, v) * 0.5 - fine(u, v) * 0.5);
      return true;
    }
    case 'cane': {
      // Strands woven over and under, with open holes between them.
      const n = whole(g.widthIn, g.featureIn), s = W / n;
      ctx.fillStyle = gray(0.55); ctx.fillRect(0, 0, W, H);
      ctx.lineCap = 'round';
      for (const [w, k] of [[s * 0.2, 0.75], [s * 0.1, 1]] as const) {
        ctx.strokeStyle = gray(k); ctx.lineWidth = w; ctx.beginPath();
        for (let i = -n; i <= n * 2; i++) { ctx.moveTo(i * s, 0); ctx.lineTo(i * s + H, H); ctx.moveTo(i * s, 0); ctx.lineTo(i * s - H, H); ctx.moveTo(i * s, 0); ctx.lineTo(i * s, H); ctx.moveTo(0, i * s); ctx.lineTo(W, i * s); }
        ctx.stroke();
      }
      ctx.fillStyle = gray(0);
      for (let y = 0; y < Math.round(H / s); y++) for (let x = 0; x < n; x++) wrapped(ctx, W, H, (x + 0.5) * s, (y + 0.5) * s, () => {
        ctx.beginPath();
        for (let k = 0; k < 8; k++) ctx.lineTo(Math.cos(k * 0.785 + 0.39) * s * 0.24, Math.sin(k * 0.785 + 0.39) * s * 0.24);
        ctx.fill();
      });
      return true;
    }
    case 'grasscloth': {
      const n = whole(g.widthIn, g.featureIn), strands = wrapNoise(5, n, rnd), knots = wrapNoise(Math.ceil(n / 3), n, rnd);
      noise((u, v) => 0.3 + strands(u, v) * 0.5 + Math.pow(knots(u, v), 4) * 0.4);
      return true;
    }
    case 'diamond': {
      const n = whole(g.widthIn, g.featureIn), s = W / n;
      ctx.fillStyle = gray(1); ctx.fillRect(0, 0, W, H);
      for (const [w, k] of [[Math.max(2.4, ppi * 0.3), 0.5], [Math.max(1.2, ppi * 0.12), 0]] as const) {
        ctx.strokeStyle = gray(k); ctx.lineWidth = w; ctx.beginPath();
        for (let i = -n * 2; i <= n * 3; i++) { ctx.moveTo(i * s, 0); ctx.lineTo(i * s + H / 2, H); ctx.moveTo(i * s, 0); ctx.lineTo(i * s - H / 2, H); }
        ctx.stroke();
      }
      return true;
    }
    case 'plaster': {
      const n = whole(g.widthIn, g.featureIn), layers = [1, 4, 12].map((k) => wrapNoise(n * k, n * k, rnd));
      noise((u, v) => layers[0](u, v) * 0.5 + layers[1](u, v) * 0.3 + layers[2](u, v) * 0.2);
      return true;
    }
    case 'carpet': {
      // Pile: tufts of yarn, each a little taller or shorter.
      const n = whole(g.widthIn, g.featureIn), tufts = wrapNoise(n, Math.round(n * H / W), rnd), fine = wrapNoise(n * 2, Math.round(n * 2 * H / W), rnd);
      noise((u, v) => tufts(u, v) * 0.6 + fine(u, v) * 0.4);
      return true;
    }
  }
  return false;
}

const cache = new Map<string, StoredTexture>();

/** How many pixels across: about 20 px per inch keeps small weaves crisp without making big stone slow. */
export const sideOf = (g: GenTexture) => Math.round(Math.min(640, Math.max(160, g.widthIn * 20)));

/** One made already, if it was. */
export const madeAlready = (g: GenTexture) => cache.get(JSON.stringify(g));
/** Keep one made elsewhere, so it isn't made again. */
export function keepMade(g: GenTexture, t: StoredTexture) {
  if (cache.size > 80) cache.delete(cache.keys().next().value!);
  cache.set(JSON.stringify(g), t);
}

export function generateTexture(g: GenTexture): StoredTexture {
  const key = JSON.stringify(g);
  const hit = cache.get(key);
  if (hit) return hit;
  const W = sideOf(g);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = W;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  paint(ctx, g, W, W);
  const out: StoredTexture = { src: canvas.toDataURL('image/png'), w: W, h: W };
  if (relief(ctx, g, W, W)) out.height = canvas.toDataURL('image/png');
  if (cache.size > 80) cache.delete(cache.keys().next().value!);
  cache.set(key, out);
  return out;
}
