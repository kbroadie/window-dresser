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
        const gap = edge < 0.02 || edge > 0.98 ? 0.55 : 0;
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
      for (const [off, color] of [[0, c(1)], [Math.max(1.5, ppi * 0.12), shade(c(0), 2)]] as const) {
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
      ctx.strokeStyle = shade(c(0), -9);
      ctx.lineWidth = s * 0.04;
      ctx.beginPath();
      for (let i = -n; i <= n * 2; i++) {
        ctx.moveTo(i * s, 0); ctx.lineTo(i * s + H, H);
        ctx.moveTo(i * s, 0); ctx.lineTo(i * s - H, H);
        ctx.moveTo(i * s, 0); ctx.lineTo(i * s, H);
        ctx.moveTo(0, i * s); ctx.lineTo(W, i * s);
      }
      ctx.stroke();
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
      // One whole rug, its middle at the corner so it lines up with the middle of the rug it is laid on. The width is the rug's, the feature its depth.
      const hw = W / 2, hd = Math.min(hw, (hw * g.featureIn) / g.widthIn), b = Math.min(hw, hd) * 0.2;
      ctx.fillStyle = c(0); ctx.fillRect(0, 0, W, H);
      wrapped(ctx, W, H, 0, 0, () => {
        const box = (inset: number, color: string) => { ctx.fillStyle = color; ctx.fillRect(-hw + inset, -hd + inset, (hw - inset) * 2, (hd - inset) * 2); };
        box(0, c(3)); box(b * 0.08, c(1)); box(b * 0.92, c(3)); box(b, c(0));
        // Little flowers along the border.
        const step = b * 0.9;
        ctx.fillStyle = c(2);
        for (let x = -hw + b; x <= hw - b; x += step) for (const y of [-hd + b / 2, hd - b / 2]) diamondAt(ctx, x, y, b * 0.22);
        for (let y = -hd + b; y <= hd - b; y += step) for (const x of [-hw + b / 2, hw - b / 2]) diamondAt(ctx, x, y, b * 0.22);
        // A field of small flowers.
        const fx = hw - b * 1.4, fy = hd - b * 1.4, k = b * 0.75;
        for (let x = -fx; x <= fx + 0.1; x += k) for (let y = -fy; y <= fy + 0.1; y += k) {
          ctx.fillStyle = (Math.round(x / k) + Math.round(y / k)) % 2 ? c(2) : c(3);
          diamondAt(ctx, x, y, k * 0.16);
        }
        // Corners and the medallion in the middle, each a few rings.
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (const [r, color] of [[b * 1.5, c(1)], [b * 1.1, c(3)], [b * 0.7, c(2)]] as const) {
          ctx.save(); ctx.beginPath(); ctx.rect(-hw + b, -hd + b, (hw - b) * 2, (hd - b) * 2); ctx.clip();
          ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(sx * (hw - b), sy * (hd - b), r * 1.3, r, 0, 0, 6.29); ctx.fill(); ctx.restore();
        }
        for (const [k2, color] of [[1, c(1)], [0.78, c(3)], [0.56, c(2)], [0.32, c(1)], [0.14, c(3)]] as const) {
          ctx.fillStyle = color; ctx.beginPath();
          const rx = (hw - b) * 0.42 * k2, ry = (hd - b) * 0.6 * k2;
          for (let a = 0; a < 16; a++) { const t = (a / 16) * 6.283, r = a % 2 ? 0.8 : 1; ctx.lineTo(Math.cos(t) * rx * r, Math.sin(t) * ry * r); }
          ctx.closePath(); ctx.fill();
        }
        for (const y of [-1, 1]) { ctx.fillStyle = c(1); diamondAt(ctx, 0, y * (hd - b) * 0.78, b * 0.45); }
      });
      paper(ctx, W, H, rnd, 18);
      break;
    }
    case 'wainscot': {
      // Raised panels between stiles, a rail along the bottom and a chair rail along the top. The picture's top is the top of the paneling.
      const n = whole(g.widthIn, g.featureIn), s = W / n, light = shade(c(0), 9), dark = shade(c(0), -16), deep = shade(c(0), -26);
      ctx.fillStyle = c(0); ctx.fillRect(0, 0, W, H);
      const cap = H * 0.07, rail = H * 0.13, base = H * 0.16, stile = s * 0.14, line = Math.max(1, ppi * 0.12);
      ctx.fillStyle = light; ctx.fillRect(0, 0, W, cap * 0.45);
      ctx.fillStyle = deep; ctx.fillRect(0, cap, W, line * 1.5);
      for (let i = 0; i < n; i++) {
        const x0 = i * s + stile / 2, x1 = (i + 1) * s - stile / 2, y0 = cap + rail, y1 = H - base, bev = Math.min(s, y1 - y0) * 0.09;
        ctx.fillStyle = dark; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
        ctx.fillStyle = shade(c(0), 4); ctx.fillRect(x0 + line, y0 + line, x1 - x0 - line, y1 - y0 - line);
        // The bevel: lit along the top and left, in shade along the bottom and right.
        ctx.fillStyle = light; ctx.beginPath(); ctx.moveTo(x0 + line, y0 + line); ctx.lineTo(x1, y0 + line); ctx.lineTo(x1 - bev, y0 + bev); ctx.lineTo(x0 + bev, y0 + bev); ctx.lineTo(x0 + bev, y1 - bev); ctx.lineTo(x0 + line, y1); ctx.closePath(); ctx.fill();
        ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x0 + line, y1); ctx.lineTo(x0 + bev, y1 - bev); ctx.lineTo(x1 - bev, y1 - bev); ctx.lineTo(x1 - bev, y0 + bev); ctx.lineTo(x1, y0 + line); ctx.closePath(); ctx.fill();
        ctx.fillStyle = c(0); ctx.fillRect(x0 + bev, y0 + bev, x1 - x0 - bev * 2, y1 - y0 - bev * 2);
      }
      ctx.fillStyle = deep; ctx.fillRect(0, H - line * 1.5, W, line * 1.5);
      paper(ctx, W, H, rnd, 4);
      break;
    }
  }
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
  const out = { src: canvas.toDataURL('image/png'), w: W, h: W };
  if (cache.size > 80) cache.delete(cache.keys().next().value!);
  cache.set(key, out);
  return out;
}
