/** Reads product facts out of pasted listing text, such as a Specifications section. */

export interface Specs {
  price?: number;
  model?: string;
  brand?: string;
  /** Inches. */
  width?: number;
  height?: number;
  depth?: number;
  length?: number;
  sqFtPerUnit?: number;
}

const NUM = String.raw`(\d+(?:\.\d+)?(?:[-\s]\d+\/\d+)?|\d+\/\d+)`;
const UNIT = String.raw`(inches|inch|in\b\.?|"|”|″|feet|foot|ft\b\.?|'|mm\b|cm\b)`;

export function toNumber(s: string): number {
  const m = /^(?:(\d+(?:\.\d+)?)[-\s]+)?(\d+)\/(\d+)$/.exec(s.trim());
  return m ? (m[1] ? parseFloat(m[1]) : 0) + Number(m[2]) / Number(m[3]) : parseFloat(s);
}

function toInches(n: string, unit = 'in'): number {
  const v = toNumber(n);
  const u = unit.toLowerCase().replace('.', '');
  const k = /^(feet|foot|ft|')$/.test(u) ? 12 : u === 'mm' ? 1 / 25.4 : u === 'cm' ? 1 / 2.54 : 1;
  return Math.round(v * k * 100) / 100;
}

type Dim = 'width' | 'height' | 'depth' | 'length';
const GOOD = /product|overall|assembled|tile|plank|actual|total|mirror|fixture|vanity/i;
const BAD = /sink|basin|bowl|package|packaged|carton|box|shipping|cord|wear|rough|spout|reach|opening|minimum|maximum|glass|shelf|drawer|backsplash|clearance/i;

export function parseSpecs(text: string): Specs {
  const out: Specs = {};
  const t = text.replace(/\r/g, '').replace(/ /g, ' ');

  // "60 in. W x 96 in. H x 42 in. D"
  const letters: Record<string, Dim> = { w: 'width', h: 'height', d: 'depth', l: 'length' };
  for (const m of t.matchAll(new RegExp(`${NUM}\\s*${UNIT}?\\s*([WHDL])\\b(?!\\w|')`, 'g'))) {
    out[letters[m[3].toLowerCase()]] ??= toInches(m[1], m[2]);
  }

  // "Product Width (in.)  30 in", with the value on the same line or the next one.
  const best: Partial<Record<Dim, number>> = {};
  const labelled = new RegExp(`([^\\n:]*?)\\b(width|height|depth|length)\\b([^\\d\\n]*(?:\\n[^\\d\\n]{0,3})?)${NUM}\\s*${UNIT}?`, 'gi');
  for (const m of t.matchAll(labelled)) {
    const dim = m[2].toLowerCase() as Dim;
    const label = m[1] + m[3];
    const score = BAD.test(label) ? 0 : GOOD.test(label) ? 3 : 2;
    const unitInLabel = new RegExp(`\\(\\s*${UNIT}`, 'i').exec(m[3])?.[1];
    if (score > (best[dim] ?? 0)) { best[dim] = score; out[dim] = toInches(m[4], m[5] ?? unitInLabel); }
  }

  // "12 in. x 24 in."
  if (out.width === undefined && out.length === undefined) {
    const m = new RegExp(`${NUM}\\s*${UNIT}?\\s*[x×]\\s*${NUM}\\s*${UNIT}`, 'i').exec(t);
    if (m) {
      const a = toInches(m[1], m[2] ?? m[4]), b = toInches(m[3], m[4]);
      out.width = a; out.height ??= b;
    }
  }

  const cover =
    new RegExp(`${NUM}\\s*sq\\.?\\s*(?:ft|feet)\\.?\\s*(?:\\/|per|a)\\s*(?:case|box|carton|roll|gal|unit|pack)`, 'i').exec(t) ??
    new RegExp(`(?:coverage|covers|sq\\.?\\s*ft\\.?\\s*(?:\\/|per)\\s*(?:case|box|carton|roll|gallon|unit))[^\\d\\n]*(?:\\n[^\\d\\n]{0,3})?${NUM}`, 'i').exec(t);
  if (cover) out.sqFtPerUnit = toNumber(cover[1]);

  const price = /\$\s?([\d,]+)(?:\s*\.\s*(\d{2}))?/.exec(t);
  if (price) out.price = parseFloat(price[1].replace(/,/g, '') + (price[2] ? `.${price[2]}` : ''));

  const model = /\bmodel\s*(?:number|no\.?|#)?\s*[:#]?\s*([A-Za-z0-9][\w.\-/]{2,})/i.exec(t);
  if (model && /\d/.test(model[1])) out.model = model[1];
  const brand = /^\s*brand(?:\s+name)?\s*[:\t\n]\s*(\S[^\n\t]{0,40})/im.exec(t);
  if (brand) out.brand = brand[1].trim();
  return out;
}

/**
 * URL slugs drop decimal points: "6-88-in" is 6.88 in., but "56-60-in" is a range.
 * Treat the pair as a decimal unless the second number is a believable top of a range.
 */
export function slugToText(slug: string): string {
  return slug
    .replace(/\.html?$/, '')
    .replace(/(\d+)-(\d+)-in\b/gi, (_, a: string, b: string) => {
      if (/^[1-9]$/.test(b) && Number(a) >= 10) return `${a}.${b} in`;
      const lo = Number(a), hi = Number(b);
      return hi > lo && hi <= lo * 2 ? `${hi} in` : `${a}.${b} in`;
    })
    .replace(/-+/g, ' ')
    .trim();
}

/** Turn parsed sizes into the fields a product uses. Flooring runs long side across. */
export function specsToSize(s: Specs, category: string): { sizeIn?: { w: number; h: number }; depthIn?: number } {
  if (/floor|tile|backsplash/i.test(category)) {
    const sides = [s.length, s.width, s.height].filter((n): n is number => n !== undefined).slice(0, 2);
    return sides.length === 2 ? { sizeIn: { w: Math.max(...sides), h: Math.min(...sides) } } : {};
  }
  const sizeIn = s.width !== undefined && s.height !== undefined ? { w: s.width, h: s.height } : undefined;
  return { sizeIn, depthIn: s.depth };
}

/** Sizes a product name gives in passing: "36 in Single Sink Vanity", "24 in. round mirror", "tile 12 x 12". */
export function sizeFromName(name: string, category: string, usual?: { w: number; h: number }): { sizeIn?: { w: number; h: number }; depthIn?: number } {
  const s = parseSpecs(name);
  const direct = specsToSize(s, category);
  if (direct.sizeIn) return direct;
  if (/floor|tile|backsplash/i.test(category)) {
    const m = /\b(\d+(?:\.\d+)?)\s*(?:in\.?)?\s*x\s*(\d+(?:\.\d+)?)\b/i.exec(name);
    return m ? { sizeIn: { w: Math.max(+m[1], +m[2]), h: Math.min(+m[1], +m[2]) } } : direct;
  }
  if (!usual) return direct;
  const w = s.width ?? Number(/\b(\d+(?:\.\d+)?)\s*in\b/i.exec(name)?.[1] ?? NaN);
  if (!(w >= 3 && w <= 120)) return direct;
  return { ...direct, sizeIn: { w, h: /\bround\b/i.test(name) ? w : (s.height ?? usual.h) } };
}

const COLOR_WORDS: [RegExp, string][] = [
  [/brass|gold/, 'hsl(43, 50%, 56%)'], [/matte black|\bblack\b|noir|noche/, 'hsl(200, 5%, 16%)'], [/chrome|stainless|nickel|silver/, 'hsl(200, 5%, 72%)'], [/bronze/, 'hsl(25, 25%, 25%)'],
  [/walnut/, 'hsl(24, 34%, 32%)'], [/bamboo|rattan/, 'hsl(35, 50%, 60%)'], [/teak/, 'hsl(28, 45%, 42%)'], [/\boak\b|natural wood/, 'hsl(32, 40%, 58%)'],
  [/jade|emerald/, 'hsl(158, 42%, 36%)'], [/\bsage\b/, 'hsl(110, 14%, 62%)'], [/\bteal|turquoise|aqua/, 'hsl(180, 45%, 42%)'], [/green/, 'hsl(140, 28%, 44%)'], [/navy/, 'hsl(218, 42%, 24%)'], [/blue/, 'hsl(208, 42%, 50%)'],
  [/pink|blush/, 'hsl(8, 52%, 80%)'], [/terracotta|coral|orange/, 'hsl(16, 58%, 54%)'], [/yellow/, 'hsl(48, 75%, 64%)'], [/\bgr[ae]y|concrete/, 'hsl(200, 4%, 62%)'],
  [/beige|\btan\b|sand|limestone|travertine|cream|ivory/, 'hsl(40, 30%, 84%)'], [/white|marble|porcelain|ceramic/, 'hsl(60, 10%, 96%)'],
];
/** A starting swatch from the words in a name. Counters and trim are dropped first so "walnut vanity with white top" reads as walnut. */
export function colorFromName(name: string): string | undefined {
  const main = name.toLowerCase().split(/\bwith\b/)[0];
  return (COLOR_WORDS.find(([re]) => re.test(main)) ?? COLOR_WORDS.find(([re]) => re.test(name.toLowerCase())))?.[1];
}