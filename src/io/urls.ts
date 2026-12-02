import { categoryDef, guessCategory } from '../model/categories';
import { defaultQty } from '../model/budget';
import type { Option } from '../model/types';
import { colorFromName, sizeFromName, slugToText } from './specs';

const STORES: [RegExp, string][] = [
  [/(^|\.)homedepot\.com$/, 'Home Depot'],
  [/(^|\.)flooranddecor\.com$/, 'Floor & Decor'],
  [/(^|\.)lowes\.com$/, "Lowe's"],
  [/(^|\.)wayfair\.com$/, 'Wayfair'],
  [/(^|\.)build\.com$/, 'Build.com'],
  [/(^|\.)fergusonhome\.com$/, 'Ferguson Home'],
  [/(^|\.)amazon\.com$/, 'Amazon'],
  [/(^|\.)ikea\.com$/, 'IKEA'],
  [/(^|\.)rejuvenation\.com$/, 'Rejuvenation'],
  [/(^|\.)schoolhouse\.com$/, 'Schoolhouse'],
];

export function safeUrl(s: string | undefined): string | undefined {
  if (!s) return undefined;
  try {
    const u = new URL(s.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : undefined;
  } catch { return undefined; }
}

export function storeName(url: string): string {
  const host = new URL(url).hostname.toLowerCase();
  return STORES.find(([re]) => re.test(host))?.[1] ?? host.replace(/^www\./, '');
}

/** The store's own item number, when the address has one. */
export function itemNumber(url: string): string | undefined {
  const path = new URL(url).pathname.replace(/\/$/, '');
  return /(\d{6,})(?:\.html?)?$/.exec(path)?.[1] ?? /\/dp\/([A-Z0-9]{10})/.exec(path)?.[1];
}

/** Same product, same key, whatever the tracking parameters or "www". */
export function productKey(url: string | undefined): string | undefined {
  const safe = safeUrl(url);
  if (!safe) return undefined;
  const u = new URL(safe);
  return `${u.hostname.toLowerCase().replace(/^www\./, '')}:${itemNumber(safe) ?? u.pathname.replace(/\/$/, '').toLowerCase()}`;
}

const decode = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };

/** Everything the address alone can say about a product. */
export function draftFromUrl(raw: string): Partial<Option> | null {
  const url = safeUrl(raw);
  if (!url) return null;
  const u = new URL(url);
  const item = itemNumber(url);
  const slug = u.pathname.split('/').filter(Boolean).sort((a, b) => b.length - a.length)[0] ?? '';
  const text = slugToText(decode(item ? slug.replace(new RegExp(`-?${item}`), '') : slug));
  const wordy = /[a-z]{3}/i.test(text) && text.includes(' ');
  const store = storeName(url);
  const category = guessCategory(wordy ? text : '');
  const { sizeIn, depthIn } = wordy ? sizeFromName(text, category, categoryDef(category).size) : {};
  return {
    url, store, category, sizeIn, depthIn,
    name: wordy ? text : `${store} item ${item ?? u.pathname.split('/').filter(Boolean).pop() ?? ''}`.trim(),
    unit: categoryDef(category).unit,
    qty: defaultQty(category),
    swatch: wordy ? colorFromName(text) : undefined,
    needsDetails: true,
  };
}
