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
  stripe: { label: 'Stripes', feature: 'Stripe width', colors: ['Ground', 'Stripe', 'Pinstripe'], defaults: { widthIn: 21, featureIn: 1.75 } },
  damask: { label: 'Damask', feature: 'Motif width', colors: ['Ground', 'Motif'], defaults: { widthIn: 21, featureIn: 10.5 } },
  persian: { label: 'Persian rug', feature: 'Rug depth', colors: ['Field', 'Border', 'Motif', 'Accent'], defaults: { widthIn: 108, featureIn: 72 } },
  wainscot: { label: 'Wainscot panels', feature: 'Panel width', colors: ['Paint'], defaults: { widthIn: 36, featureIn: 18 } },
  clouds: { label: 'Painted sky', feature: 'Cloud size', colors: ['Sky', 'Cloud', 'Cloud shade'], defaults: { widthIn: 120, featureIn: 30 } },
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
    case 'stripe': {
      // A stripe, as much ground, and a pinstripe down the middle of the ground.
      const n = whole(g.widthIn, g.featureIn * 2), s = W / n;
      ctx.fillStyle = c(0); ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = c(1); ctx.fillRect(i * s, 0, s / 2, H);
        ctx.fillStyle = c(2); ctx.fillRect(i * s + s * 0.75 - Math.max(1, ppi * 0.06), 0, Math.max(1.5, ppi * 0.12), H);
      }
      paper(ctx, W, H, rnd, 7);
      break;
    }
    case 'damask': {
      // A flower on a vase-like stem, with acanthus leaves curling up either side and scrolls below, on a half drop, and a small rosette between.
      // An even number across, so the drop wraps.
      const n = Math.max(2, 2 * Math.round(whole(g.widthIn, g.featureIn) / 2)), s = W / n, m = Math.max(1, Math.round(H / (s * 1.3))), h = H / m;
      ctx.fillStyle = c(0); ctx.fillRect(0, 0, W, H);
      const P = (x: number, y: number): [number, number] => [x * s, y * h];
      const shape = (pts: [number, number][][], mirror = true) => {
        for (const k of mirror ? [1, -1] : [1]) {
          ctx.beginPath();
          const [first, ...rest] = pts;
          ctx.moveTo(first[0][0] * k, first[0][1]);
          for (const seg of rest) seg.length === 3 ? ctx.bezierCurveTo(seg[0][0] * k, seg[0][1], seg[1][0] * k, seg[1][1], seg[2][0] * k, seg[2][1]) : ctx.quadraticCurveTo(seg[0][0] * k, seg[0][1], seg[1][0] * k, seg[1][1]);
          ctx.closePath(); ctx.fill();
        }
      };
      const motif = () => {
        ctx.fillStyle = c(1);
        // The bud on top and the body of the vase.
        shape([[P(0, -0.44)], [P(0.07, -0.34), P(0.07, -0.2), P(0, -0.14)], [P(-0.07, -0.2), P(-0.07, -0.34), P(0, -0.44)]], false);
        shape([[P(0, -0.13)], [P(0.12, -0.02), P(0.12, 0.14), P(0, 0.3)], [P(-0.12, 0.14), P(-0.12, -0.02), P(0, -0.13)]], false);
        // Acanthus leaves sweeping out and curling back at their tips.
        shape([[P(0.03, -0.04)], [P(0.3, 0.02), P(0.44, -0.16), P(0.36, -0.36)], [P(0.33, -0.42), P(0.25, -0.38)], [P(0.26, -0.28), P(0.18, -0.16), P(0.04, -0.16)]]);
        shape([[P(0.06, -0.22)], [P(0.16, -0.3), P(0.2, -0.42), P(0.14, -0.46)], [P(0.16, -0.38), P(0.1, -0.3), P(0.04, -0.27)]]);
        // Scrolls below, each ending in a curl.
        shape([[P(0.04, 0.12)], [P(0.22, 0.1), P(0.34, 0.2), P(0.3, 0.32)], [P(0.26, 0.38), P(0.18, 0.34), P(0.22, 0.28)], [P(0.26, 0.24), P(0.2, 0.17), P(0.05, 0.2)]]);
        // A fan of three petals at the foot.
        shape([[P(0, 0.3)], [P(0.1, 0.36), P(0.1, 0.46), P(0, 0.42)], [P(-0.1, 0.46), P(-0.1, 0.36), P(0, 0.3)]], false);
        // Veins cut back into the leaves and the body.
        ctx.strokeStyle = c(0); ctx.lineWidth = Math.max(1, s * 0.012);
        for (const k of [1, -1]) {
          ctx.beginPath(); ctx.moveTo(0.06 * s * k, -0.06 * h); ctx.bezierCurveTo(0.24 * s * k, -0.06 * h, 0.33 * s * k, -0.18 * h, 0.32 * s * k, -0.32 * h); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0.06 * s * k, 0.16 * h); ctx.quadraticCurveTo(0.22 * s * k, 0.16 * h, 0.27 * s * k, 0.27 * h); ctx.stroke();
        }
        ctx.beginPath(); ctx.ellipse(0, 0.07 * h, 0.04 * s, 0.11 * h, 0, 0, 6.29); ctx.stroke();
      };
      const rosette = () => {
        ctx.fillStyle = c(1);
        for (let a = 0; a < 4; a++) { ctx.save(); ctx.rotate((a * Math.PI) / 2); ctx.beginPath(); ctx.ellipse(0, -0.06 * s, 0.032 * s, 0.06 * s, 0, 0, 6.29); ctx.fill(); ctx.restore(); }
      };
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
        const x = (i + 0.5) * s, y = (j + 0.5 + (i % 2) * 0.5) * h;
        wrapped(ctx, W, H, x, y, motif);
        wrapped(ctx, W, H, x + s / 2, y, rosette);
      }
      paper(ctx, W, H, rnd, 6);
      break;
    }
    case 'persian': {
      // One whole rug. A top is pictured across its depth from its back and along its width from its middle, so the rug is drawn turned, its back at the left edge.
      // The width is the rug's, the feature its depth.
      // Borders and motifs are sized in inches, as a weaver would, so a small rug has fewer of them rather than smaller ones.
      // A runner has a row of guls down its length; others take one of four designs, by the seed.
      const hw = W / 2, hd = Math.min(hw, (hw * g.featureIn) / g.widthIn), short = Math.min(g.widthIn, g.featureIn), inch = ppi;
      const b = Math.min(13, Math.max(4.5, short * 0.13)) * inch, guard = Math.max(0.8, short * 0.012) * inch, runner = g.widthIn / g.featureIn > 2.2;
      const style = runner ? 'gul' : (['medallion', 'allover', 'herati', 'garden'] as const)[Math.abs(Math.round(g.seed)) % 4];
      const poly = (pts: [number, number][], color: string) => { ctx.fillStyle = color; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill(); };
      /** A star of `n` points, or a hooked octagon when `inner` is close to 1. */
      const star = (x: number, y: number, rx: number, ry: number, n: number, inner: number, color: string) => poly(Array.from({ length: n * 2 }, (_, i): [number, number] => { const a = (i / (n * 2)) * Math.PI * 2, k = i % 2 ? inner : 1; return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]; }), color);
      const rosette = (x: number, y: number, r: number, petal: string, heart: string) => { for (let p = 0; p < 8; p++) { const a = (p / 8) * Math.PI * 2; ctx.fillStyle = petal; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.42, r * 0.2, a, 0, 6.29); ctx.fill(); } ctx.fillStyle = heart; ctx.beginPath(); ctx.arc(x, y, r * 0.3, 0, 6.29); ctx.fill(); };
      ctx.fillStyle = c(0); ctx.fillRect(0, 0, W, H);
      wrapped(ctx, W, H, hd, 0, () => {
        ctx.rotate(Math.PI / 2);
        const box = (inset: number, color: string) => { ctx.fillStyle = color; ctx.fillRect(-hw + inset, -hd + inset, (hw - inset) * 2, (hd - inset) * 2); };
        box(0, c(3)); box(guard, c(1)); box(b - guard, c(3)); box(b, c(0));
        // The main border: diamonds and small rosettes in turn, about every 6 in.
        const step = Math.max(4.5, Math.min(7, short * 0.07)) * inch, mid = b / 2;
        for (const [len, along] of [[hw, (t: number, s: number): [number, number] => [t, s * (hd - mid)]], [hd, (t: number, s: number): [number, number] => [s * (hw - mid), t]]] as const) {
          const count = Math.max(2, Math.round(((len - b) * 2) / step));
          for (let i = 0; i <= count; i++) for (const s of [-1, 1]) {
            const [x, y] = along(-(len - b) + (i * (len - b) * 2) / count, s);
            if (i % 2) rosette(x, y, (b - guard * 2) * 0.32, c(2), c(3)); else { ctx.fillStyle = c(2); diamondAt(ctx, x, y, (b - guard * 2) * 0.36); ctx.fillStyle = c(0); diamondAt(ctx, x, y, (b - guard * 2) * 0.14); }
          }
        }
        const fx = hw - b, fy = hd - b;
        ctx.save(); ctx.beginPath(); ctx.rect(-fx, -fy, fx * 2, fy * 2); ctx.clip();
        if (style === 'medallion') {
          // A stepped medallion with pendants at its ends, quarter medallions in the corners, and small motifs scattered about the field.
          const rx = fx * 0.36, ry = fy * 0.5, cell = 7 * inch;
          for (let x = -fx + cell / 2; x < fx; x += cell) for (let y = -fy + cell / 2; y < fy; y += cell) { ctx.fillStyle = (Math.round(x / cell) + Math.round(y / cell)) % 2 ? c(3) : c(2); diamondAt(ctx, x, y, inch * 0.9); }
          for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { star(sx * fx, sy * fy, rx * 0.8, ry * 0.8, 8, 0.86, c(1)); star(sx * fx, sy * fy, rx * 0.55, ry * 0.55, 8, 0.86, c(3)); }
          for (const s of [-1, 1]) { star(s * (rx + inch * 3), 0, inch * 3, ry * 0.25, 4, 0.5, c(1)); }
          star(0, 0, rx, ry, 8, 0.86, c(1)); star(0, 0, rx * 0.78, ry * 0.78, 8, 0.86, c(3)); star(0, 0, rx * 0.56, ry * 0.56, 8, 0.86, c(0)); rosette(0, 0, Math.min(rx, ry) * 0.42, c(2), c(1));
        } else if (style === 'allover') {
          // Rows of flowers joined by vines, every 9 in.
          const cell = 9 * inch;
          ctx.strokeStyle = c(3); ctx.lineWidth = inch * 0.35;
          for (let x = -fx; x < fx + cell; x += cell) for (let y = -fy; y < fy + cell; y += cell) { ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + cell * 0.5, y - cell * 0.3, x + cell, y); ctx.moveTo(x, y); ctx.quadraticCurveTo(x - cell * 0.3, y + cell * 0.5, x, y + cell); ctx.stroke(); }
          for (let x = -fx; x < fx + cell; x += cell) for (let y = -fy; y < fy + cell; y += cell) {
            const odd = (Math.round(x / cell) + Math.round(y / cell)) % 2;
            rosette(x, y, inch * 3, odd ? c(2) : c(1), odd ? c(1) : c(2));
            ctx.fillStyle = c(2); diamondAt(ctx, x + cell / 2, y + cell / 2, inch);
          }
        } else if (style === 'herati') {
          // A lattice of diamonds, each with a rosette in it and a leaf curling at each point.
          const cw = 8 * inch, ch = 10 * inch;
          for (let x = -fx - cw; x < fx + cw; x += cw) for (let y = -fy - ch; y < fy + ch; y += ch) {
            const sx = x + ((Math.round(y / ch) % 2) * cw) / 2;
            ctx.strokeStyle = c(1); ctx.lineWidth = inch * 0.5; ctx.beginPath(); ctx.moveTo(sx, y - ch / 2); ctx.lineTo(sx + cw / 2, y); ctx.lineTo(sx, y + ch / 2); ctx.lineTo(sx - cw / 2, y); ctx.closePath(); ctx.stroke();
            rosette(sx, y, inch * 1.6, c(2), c(3));
            for (const [lx, ly, a] of [[sx + cw * 0.3, y, 0], [sx - cw * 0.3, y, Math.PI], [sx, y + ch * 0.3, Math.PI / 2], [sx, y - ch * 0.3, -Math.PI / 2]] as const) { ctx.fillStyle = c(3); ctx.beginPath(); ctx.ellipse(lx, ly, inch * 1.3, inch * 0.45, a + 0.5, 0, 6.29); ctx.fill(); }
          }
        } else if (style === 'garden') {
          // Garden compartments, each with a cypress or a flowering tree, in panels of field and border colors.
          const across = Math.max(2, Math.round((fx * 2) / (16 * inch))), down = Math.max(2, Math.round((fy * 2) / (16 * inch))), pw = (fx * 2) / across, ph = (fy * 2) / down;
          for (let i = 0; i < across; i++) for (let j = 0; j < down; j++) {
            const x0 = -fx + i * pw, y0 = -fy + j * ph, cx = x0 + pw / 2, cy = y0 + ph / 2, odd = (i + j) % 2;
            ctx.fillStyle = odd ? c(1) : c(0); ctx.fillRect(x0, y0, pw, ph);
            ctx.strokeStyle = c(3); ctx.lineWidth = inch * 0.6; ctx.strokeRect(x0, y0, pw, ph);
            if (odd) poly([[cx, cy - ph * 0.36], [cx + pw * 0.16, cy + ph * 0.26], [cx - pw * 0.16, cy + ph * 0.26]], c(3));
            else { rosette(cx, cy - ph * 0.08, Math.min(pw, ph) * 0.24, c(2), c(1)); ctx.fillStyle = c(3); ctx.fillRect(cx - inch * 0.3, cy + ph * 0.1, inch * 0.6, ph * 0.28); }
          }
        } else {
          // A runner: a row of octagonal guls down its length, small diamonds between them.
          const along = hw > hd, len = along ? fx : fy, wide = along ? fy : fx, n = Math.max(2, Math.round((len * 2) / (16 * inch))), gap = (len * 2) / n;
          for (let i = 0; i < n; i++) {
            const t = -len + gap * (i + 0.5), [x, y] = along ? [t, 0] : [0, t], rx = (along ? gap : wide * 2) * 0.36, ry = (along ? wide * 2 : gap) * 0.36;
            star(x, y, rx, ry, 4, 0.92, c(1)); star(x, y, rx * 0.72, ry * 0.72, 4, 0.92, c(3));
            for (const [qx, qy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.fillStyle = (qx * qy > 0) ? c(2) : c(0); ctx.fillRect(x, y, qx * rx * 0.36, qy * ry * 0.36); }
            ctx.fillStyle = c(2); const [dx, dy] = along ? [gap / 2, 0] : [0, gap / 2]; diamondAt(ctx, x + dx, y + dy, Math.min(rx, ry) * 0.3);
          }
        }
        ctx.restore();
      });
      paper(ctx, W, H, rnd, 14);
      break;
    }
    case 'clouds': {
      // A sky painted on a ceiling: soft clouds, each a little darker on one side where the painter shaded it, over a pale blue.
      const n = whole(g.widthIn, g.featureIn), layers = [1, 2, 4, 9].map((k) => wrapNoise(n * k, n * k, rnd)), tint = wrapNoise(n * 2, n * 2, rnd), sky = rgb(c(0)), cloud = rgb(c(1)), dim = rgb(c(2));
      fillPixels(ctx, W, H, (u, v) => {
        const t = layers[0](u, v) * 0.5 + layers[1](u, v) * 0.27 + layers[2](u, v) * 0.15 + layers[3](u, v) * 0.08, puff = Math.min(1, Math.max(0, (t - 0.47) / 0.2));
        return mix(sky, mix(cloud, dim, Math.max(0, tint(u, v) - 0.45) * 1.6), puff * puff * (3 - 2 * puff));
      });
      break;
    }
    case 'wainscot': {
      // Raised panels between stiles, a rail along the bottom and a chair rail along the top. The picture's top is the top of the paneling.
      // Painted all one color: the light and shade on the panels come from their shape, in relief().
      ctx.fillStyle = c(0); ctx.fillRect(0, 0, W, H);
      paper(ctx, W, H, rnd, 4);
      break;
    }
  }
}

/** How deep the relief of each kind is, in inches from its lowest to its highest. Kinds that aren't here are flat. */
export const RELIEF: Partial<Record<GenKind, number>> = { wainscot: 0.75, block: 0.4, wood: 0.06, cane: 0.12, grasscloth: 0.05, diamond: 0.12, plaster: 0.05, carpet: 0.3, persian: 0.12, damask: 0.015, grain: 0.02, veneer: 0.008 };

/**
 * The shape of a finish as heights, white highest and black lowest, from 0 to RELIEF inches, made into bumps that the light falls on.
 * It lines up with paint() and wraps the same way. False for a finish that is flat.
 */
export function relief(ctx: CanvasRenderingContext2D, g: GenTexture, W: number, H: number): boolean {
  if (!RELIEF[g.kind]) return false;
  const rnd = random(g.seed + 7), ppi = W / g.widthIn, gray = (k: number) => `rgb(${Math.round(k * 255)}, ${Math.round(k * 255)}, ${Math.round(k * 255)})`;
  const noise = (f: (u: number, v: number) => number) => fillPixels(ctx, W, H, (u, v) => { const k = Math.max(0, Math.min(255, f(u, v) * 255)); return [k, k, k]; });
  switch (g.kind) {
    case 'wainscot': {
      // The cap rail stands proud, the stiles and rails are flat, and each panel steps down at its edge and rises over a bevel to its field.
      const n = whole(g.widthIn, g.featureIn), s = W / n, cap = H * 0.07, rail = H * 0.13, base = H * 0.16, stile = s * 0.14, step = Math.max(1, ppi * 0.25);
      ctx.fillStyle = gray(0.5); ctx.fillRect(0, 0, W, H);
      const lip = ctx.createLinearGradient(0, 0, 0, cap); lip.addColorStop(0, gray(0.8)); lip.addColorStop(0.45, gray(1)); lip.addColorStop(1, gray(0.62));
      ctx.fillStyle = lip; ctx.fillRect(0, 0, W, cap);
      ctx.fillStyle = gray(0.44); ctx.fillRect(0, cap, W, step);
      for (let i = 0; i < n; i++) {
        const x0 = i * s + stile / 2, x1 = (i + 1) * s - stile / 2, y0 = cap + rail, y1 = H - base, bev = Math.min(s, y1 - y0) * 0.09;
        // The bevel as rings that rise from the bottom of the groove to the field.
        const rings = Math.max(4, Math.round(bev));
        for (let k = 0; k <= rings; k++) {
          const t = k / rings, inset = step + t * (bev - step);
          ctx.fillStyle = gray(0.2 + t * 0.32);
          ctx.fillRect(x0 + inset, y0 + inset, x1 - x0 - inset * 2, y1 - y0 - inset * 2);
        }
        ctx.fillStyle = gray(0.2); ctx.fillRect(x0, y0, x1 - x0, step); ctx.fillRect(x0, y1 - step, x1 - x0, step); ctx.fillRect(x0, y0, step, y1 - y0); ctx.fillRect(x1 - step, y0, step, y1 - y0);
      }
      // A small bead where the base board meets the panels.
      ctx.fillStyle = gray(0.66); ctx.fillRect(0, H - base, W, step);
      return true;
    }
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
    case 'carpet': case 'persian': {
      // Pile: tufts of yarn, each a little taller or shorter.
      const n = g.kind === 'carpet' ? whole(g.widthIn, g.featureIn) : Math.round(g.widthIn * 4), tufts = wrapNoise(n, Math.round(n * H / W), rnd), fine = wrapNoise(n * 2, Math.round(n * 2 * H / W), rnd);
      noise((u, v) => tufts(u, v) * 0.6 + fine(u, v) * 0.4);
      return true;
    }
    case 'damask': {
      // The motif is printed thick, so it stands a little off the ground.
      paint(ctx, { ...g, colors: ['hsl(0, 0%, 20%)', 'hsl(0, 0%, 90%)'] }, W, H);
      return true;
    }
  }
  return false;
}

function diamondAt(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fill();
}

/** A little unevenness, the way paper, paint and wool are never one flat color. It wraps, like everything here. */
function paper(ctx: CanvasRenderingContext2D, W: number, H: number, rnd: () => number, much: number) {
  const n = wrapNoise(24, 24, rnd), fine = random(rnd() * 1000), img = ctx.getImageData(0, 0, W, H);
  for (let i = 0, p = 0; i < W * H; i++, p += 4) {
    const k = (n((i % W) / W, Math.floor(i / W) / H) - 0.5) * much + (fine() - 0.5) * much * 0.5;
    img.data[p] += k; img.data[p + 1] += k; img.data[p + 2] += k;
  }
  ctx.putImageData(img, 0, 0);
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
