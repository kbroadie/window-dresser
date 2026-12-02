/**
 * Runs on a product page when the person clicks it. Reads the product facts the page
 * publishes about itself and copies them, ready to paste into Import.
 * Must stay self-contained: it is turned into text and saved as a bookmark.
 */
function capture() {
  type Node = Record<string, any>;
  const found: Node[] = [];
  const walk = (v: any) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      if (([] as string[]).concat(v['@type'] || []).some((t) => /^Product/.test(t))) found.push(v);
      if (v['@graph']) walk(v['@graph']);
      if (v.mainEntity) walk(v.mainEntity);
    }
  };
  document.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
    try { walk(JSON.parse(s.textContent || '')); } catch (e) { /* skip a broken block */ }
  });
  const p: Node = found[0] || {};
  const meta = (k: string) => (document.querySelector(`meta[property="${k}"],meta[name="${k}"]`) as HTMLMetaElement | null)?.content;
  const one = (v: any): any => (Array.isArray(v) ? one(v[0]) : v && typeof v === 'object' ? v.url || v.contentUrl || v.name : v);
  const offer: Node = (Array.isArray(p.offers) ? p.offers[0] : p.offers) || {};
  const lines = document.body.innerText.split('\n').map((l) => l.trim()).filter(Boolean);
  const keep: string[] = [];
  lines.forEach((l, i) => {
    if (l.length < 90 && /\b(width|height|depth|length|coverage|sq\.? ?ft)\b/i.test(l)) {
      keep.push(/\d/.test(l) ? l : `${l} ${lines[i + 1] || ''}`);
    }
  });
  const canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  const out = JSON.stringify({
    wd: 1,
    url: canonical?.href || location.href,
    title: p.name || meta('og:title') || document.title,
    brand: one(p.brand),
    model: p.model ? one(p.model) : p.mpn || p.sku,
    price: offer.price || offer.lowPrice || offer.priceSpecification?.price || meta('product:price:amount'),
    image: one(p.image) || meta('og:image'),
    specs: Array.from(new Set(keep)).slice(0, 60).join('\n'),
  });
  const manual = () => { prompt('Copy this, then paste it into Window Dresser:', out); };
  if (navigator.clipboard) navigator.clipboard.writeText(out).then(() => alert('Copied. Paste it into Window Dresser, under Import.'), manual);
  else manual();
}

export const bookmarkletHref = () => `javascript:${encodeURIComponent(`(${capture.toString()})()`)}`;
