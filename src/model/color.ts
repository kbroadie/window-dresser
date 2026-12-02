/** Colors are stored and shown as HSL. Anything else is converted on the way in. */

export interface Hsl { h: number; s: number; l: number; a: number }

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function rgbToHsl(r: number, g: number, b: number, a = 1): Hsl {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d + 6) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  return { h: h * 60, s: s * 100, l: l * 100, a };
}

export function hslToRgb({ h, s, l }: Pick<Hsl, 'h' | 's' | 'l'>): [number, number, number] {
  s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const f = (n: number) => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0) * 255, f(8) * 255, f(4) * 255].map(Math.round) as [number, number, number];
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function formatHsl({ h, s, l, a }: Hsl): string {
  const body = `${r1(h)}, ${r1(s)}%, ${r1(l)}%`;
  return a < 1 ? `hsla(${body}, ${Math.round(a * 100) / 100})` : `hsl(${body})`;
}

export function parseColor(input: string): Hsl | null {
  const t = input.trim().toLowerCase();
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(t)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
    const n = (i: number) => parseInt(full.slice(i, i + 2), 16);
    return rgbToHsl(n(0), n(2), n(4), full.length === 8 ? n(6) / 255 : 1);
  }
  const fn = /^(rgb|hsl)a?\(([^)]+)\)$/.exec(t);
  if (!fn) return null;
  const parts = fn[2].split(/[\s,/]+/).filter(Boolean);
  const nums = parts.map(parseFloat);
  if (nums.length < 3 || nums.slice(0, 3).some(Number.isNaN)) return null;
  const a = nums[3] === undefined ? 1 : parts[3].endsWith('%') ? nums[3] / 100 : nums[3];
  if (fn[1] === 'rgb') return rgbToHsl(nums[0], nums[1], nums[2], a);
  return { h: ((nums[0] % 360) + 360) % 360, s: clamp(nums[1], 0, 100), l: clamp(nums[2], 0, 100), a };
}

/** Any supported color to an HSL string, or the fallback when it can't be read. */
export function toHsl(input: string | undefined, fallback = 'hsl(0, 0%, 80%)'): string {
  const c = input ? parseColor(input) : null;
  return c ? formatHsl(c) : fallback;
}

/** Lighten (positive) or darken (negative) by percentage points. */
export function shade(color: string, dl: number, ds = 0): string {
  const c = parseColor(color) ?? { h: 0, s: 0, l: 80, a: 1 };
  return formatHsl({ ...c, l: clamp(c.l + dl, 0, 100), s: clamp(c.s + ds, 0, 100) });
}

export const lightness = (color: string) => parseColor(color)?.l ?? 80;

/** The browser's native color input only speaks hex, so convert right at that edge. */
export function toInputColor(color: string): string {
  const c = parseColor(color);
  const rgb = c ? hslToRgb(c) : [204, 204, 204];
  return '#' + rgb.map((n) => n.toString(16).padStart(2, '0')).join('');
}