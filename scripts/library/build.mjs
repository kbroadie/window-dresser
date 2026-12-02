/**
 * Builds public/library: the list of free textures and models the app can use, and small copies of the
 * files that a browser isn't allowed to load from where they live.
 *
 *   npm i --no-save sharp @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
 *   node scripts/library/build.mjs            uses what was downloaded before
 *   node scripts/library/build.mjs --fresh    asks the sources for their latest lists
 *
 * Everything here is CC0: free to use, change and share, with no account and no credit required.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { unzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { readFbx, toGltf } from './fbx.mjs';
import * as picks from './picks.mjs';
import { average, normalMap, picture, readGlb, shrink } from './shrink.mjs';

const ROOT = new URL('../../', import.meta.url), CACHE = new URL('node_modules/.cache/library/', ROOT), OUT = new URL('public/library/', ROOT);
const fresh = process.argv.includes('--fresh'), INCH = 39.3701;
const at = (dir, name) => new URL(name, dir);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- Downloading, once ---------- */

async function get(url) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'window-dresser-library/1.0', Accept: '*/*' } });
      if (r.ok) return Buffer.from(await r.arrayBuffer());
      if (i >= 3 || (r.status < 500 && r.status !== 429)) throw Object.assign(new Error(`${r.status} ${url}`), { final: true });
    } catch (e) { if (e.final || i >= 3) throw e; }
    await sleep(1500 * (i + 1));
  }
}
async function keep(name, make) {
  const file = at(CACHE, name);
  if (existsSync(file)) return readFile(file);
  const bytes = await make();
  await mkdir(at(file, '.'), { recursive: true });
  await writeFile(file, bytes);
  return bytes;
}
const download = (url) => keep(`files/${createHash('sha1').update(url).digest('hex').slice(0, 20)}`, () => get(url));
const listing = async (name, make) => { if (fresh) await rm(at(CACHE, `${name}.json`), { force: true }); return JSON.parse(await keep(`${name}.json`, async () => JSON.stringify(await make()))); };
const json = async (url) => JSON.parse(await get(url));

/** Does a few at a time, and carries on past the ones that fail. */
async function each(items, at, what, fn) {
  const out = []; let next = 0, done = 0;
  await Promise.all(Array.from({ length: at }, async () => {
    while (next < items.length) {
      const i = next++;
      try { out[i] = await fn(items[i], i); } catch (e) { console.warn(`  skipped ${what} ${items[i].id ?? i}: ${e.message}`); }
      if (++done % 50 === 0) console.log(`  ${what}: ${done} of ${items.length}`);
    }
  }));
  return out.filter(Boolean);
}

const one = (n) => Math.round(n * 10) / 10;
const title = (s) => s.replace(/[_-]+/g, ' ').replace(/([a-z])(\d)/g, '$1 $2').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim().replace(/\b[a-z]/g, (c) => c.toUpperCase());
const words = (name, tags) => [...new Set(tags.map((t) => t.toLowerCase()).filter((t) => t.length > 2 && !/\d/.test(t) && !name.toLowerCase().includes(t) && t !== 'free'))].slice(0, 8).join(' ');
const turned = ([w, d, h], turn = 0) => (turn % 180 ? [d, w, h] : [w, d, h]).map((v) => one(Math.max(0.2, v)));
const byLikes = (get) => (a, b) => get(b) - get(a);

/* ---------- The sources. Each gives its items, best liked first. ---------- */

async function polyhaven() {
  const textures = await listing('polyhaven-textures', () => json('https://api.polyhaven.com/assets?type=textures'));
  const models = await listing('polyhaven-models', () => json('https://api.polyhaven.com/assets?type=models'));
  const wanted = Object.entries(textures).flatMap(([id, t]) => {
    const group = picks.polyTextures.find(([re]) => re.test(t.category))?.[1];
    return group && !picks.polySkip.test(id) && t.dimensions[0] <= 4500 ? [{ id, group, ...t }] : [];
  }).sort(byLikes((t) => t.download_count));
  const maps = await each(wanted, 5, 'Poly Haven texture', async (t) => {
    const files = JSON.parse(await keep(`polyhaven/${t.id}.json`, () => get(`https://api.polyhaven.com/files/${t.id}`)));
    const base = `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${t.id}/`, file = (k) => files[k]?.['1k']?.jpg?.url;
    const parts = [file('Diffuse') ?? file('diff'), file('nor_gl'), file('Rough')];
    if (!parts[0]?.startsWith(base)) return undefined;
    return {
      id: `polyhaven/${t.id}`, name: t.name, group: t.group, size: t.dimensions.slice(0, 2).map((mm) => one(mm / 25.4)), words: words(t.name, [...t.tags, ...t.categories]),
      color: await average(await download(`https://cdn.polyhaven.com/asset_img/thumbs/${t.id}.png?width=64&height=64&format=png`)),
      files: parts.map((p) => (p?.startsWith(base) ? p.slice(base.length) : '')),
    };
  });
  const things = picks.polyModels.filter((p) => models[p.id] || console.warn(`  Poly Haven has no ${p.id}`)).map((p) => {
    const m = models[p.id], name = p.name ?? title(m.name);
    return { likes: m.download_count, id: `polyhaven/${p.id}`, name, category: p.key, size: p.size ?? turned(m.dimensions.map((mm) => mm / 25.4), p.turn), words: words(name, [...m.tags, ...m.categories]), turn: p.turn };
  }).sort(byLikes((m) => m.likes)).map(({ likes: _, ...m }) => m);
  return [...maps, ...things];
}

async function ambientcg() {
  const all = await listing('ambientcg', async () => {
    const out = [];
    for (let offset = 0, total = 1; offset < total; offset += 250) {
      const page = await json(`https://ambientcg.com/api/v2/full_json?type=Material&limit=250&offset=${offset}&include=dimensionsData,tagData,displayData,mapData`);
      out.push(...page.foundAssets); total = page.numberOfResults;
      await sleep(1000);
    }
    return out;
  });
  const taken = Object.entries(picks.ambient).flatMap(([kind, [group, most, width]]) =>
    all.filter((a) => a.displayCategory === kind && a.maps.includes('color') && !picks.ambientSkip.test(a.assetId)).sort(byLikes((a) => a.downloadCount)).slice(0, most).map((a) => ({ a, group, width })));
  return each(taken.sort(byLikes((t) => t.a.downloadCount)), 5, 'ambientCG', async ({ a, group, width }) => {
    // Some of the oldest have no pictures of the right size.
    const there = await keep(`ambientcg/${a.assetId}`, async () => ((await fetch(`https://f003.backblazeb2.com/file/ambientCG-Web/media/surface-preview/${a.assetId}/${a.assetId}_SQ_Color.jpg`, { method: 'HEAD' })).ok ? 'yes' : 'no'));
    if (String(there) === 'no') return undefined;
    const name = a.displayName, w = picks.ambientWidth[a.assetId] ?? (a.dimensionX / 2.54 || width), h = a.dimensionX && a.dimensionY && !picks.ambientWidth[a.assetId] ? a.dimensionY / 2.54 : w;
    return {
      id: `ambientcg/${a.assetId}`, name, group, size: [one(w), one(h)], words: words(name, a.tags), ...(!a.dimensionX && { guess: true }),
      color: await average(await download(`https://acg-media.struffelproductions.com/file/ambientCG-Web/media/thumbnail/64-JPG-FFFFFF/${a.assetId}.jpg`)),
      files: ['Color', 'NormalGL', 'Roughness'].map((m, i) => (a.maps.includes(['color', 'normal', 'roughness'][i]) ? m : '')),
    };
  });
}

async function assets3d() {
  const all = Object.values(await listing('3dassets', async () => {
    const out = {};
    for (const slug of picks.packs) { const d = await json(`https://3dassets.dev/api/v1/packs/${slug}`); out[slug] = d.assets ?? d.data?.assets ?? d.data; await sleep(700); }
    return out;
  })).flat(), byId = new Map(all.map((a) => [String(a.id), a]));
  return picks.assets3d.filter((p) => byId.has(p.id) || console.warn(`  3DAssets has no ${p.id}`)).map((p) => {
    const a = byId.get(p.id), name = p.name ?? title(a.title.replace(/ \(.*\)$/, '')), [w, h, d] = a.stats.sizeMeters.map((m) => m * INCH);
    return { likes: a.downloads, id: `3dassets/${p.id}`, name, category: p.key, size: turned([w, d, h], p.turn), words: words(name, a.tags.map((t) => t.title ?? t)), turn: p.turn, page: a.slug };
  }).sort(byLikes((a) => a.likes)).map(({ likes: _, ...a }) => a);
}

const made = new Set();
const save = async (name, bytes) => { made.add(name); await mkdir(at(OUT, name.replace(/[^/]+$/, '')), { recursive: true }); await writeFile(at(OUT, name), bytes); };
/** Work that takes a while is kept too, until how it's done changes. */
const done = (name, make) => keep(`made/${name}`, make);

async function grab3d() {
  const raw = await listing('grab3d', () => json('https://grab3d.com/api/v1/models.json')), all = new Map((Array.isArray(raw) ? raw : raw.models).map((m) => [m.slug, m]));
  return each(picks.grab.filter((p) => all.has(p.id) || console.warn(`  Grab3D has no ${p.id}`)), 3, 'Grab3D', async (p) => {
    const m = all.get(p.id), file = m.files.filter((f) => f.format === 'glb').sort((a, b) => a.bytes - b.bytes)[0], name = p.name ?? title(m.name.en);
    const glb = await done(`grab3d/${p.id}.glb`, async () => (await shrink(await readGlb(await download(file.url)), { triangles: 12000, color: 768, other: 384 })).bytes);
    await save(`grab3d/${p.id}.glb`, glb);
    await save(`grab3d/${p.id}.webp`, await done(`grab3d/${p.id}.webp`, async () => picture(await download(m.media.thumbnailSmall)).resize(200, 200, { fit: 'inside' }).webp({ quality: 72, effort: 6 }).toBuffer()));
    return { id: `grab3d/${p.id}`, name, category: p.key, size: p.size ?? turned(m.specs.dimensionsMeters.map((v) => v * INCH), p.turn), words: words(name, m.tags), turn: p.turn };
  });
}

const LAZY = 'https://lazytextures.net:3000';
async function lazytextures() {
  const all = await listing('lazytextures', async () => {
    const out = { materials: {}, models: {} };
    for (const [kind, list] of [['materials', picks.lazyMaterials], ['models', picks.lazyModels]])
      for (const p of list) { out[kind][p.id] = (await json(`${LAZY}/Asset/${kind}/${encodeURIComponent(p.id)}`)).data; await sleep(150); }
    return out;
  });
  const file = (f) => download(LAZY + encodeURI(f.path));
  const KINDS = { color: /^(base_?)?colou?r$|^diffuse$/i, normal: /^normal$|^opengl$/i, rough: /^roughness$/i, metal: /^metal(lic|ness)?$/i };
  const kindOf = (name) => Object.keys(KINDS).find((k) => KINDS[k].test(name));

  const maps = await each(picks.lazyMaterials.filter((p) => all.materials[p.id]), 2, 'Lazy Textures', async (p) => {
    const a = all.materials[p.id], slug = p.id.toLowerCase(), name = p.name ?? title(p.id), found = {};
    const made = async () => {
      for (const [k, v] of Object.entries(a.textures['4K'] ?? {})) { const kind = kindOf(k); if (kind && kind !== 'metal' && !found[kind]) found[kind] = await file(v[0]); }
      if (!found.color) {
        const zip = Object.entries(unzipSync(new Uint8Array(await file(a.archives['4K'][0]))));
        for (const [k, re] of [['color', /(base_?color|colou?r|diffuse|albedo)\.\w+$/i], ['normal', /normal(_?(gl|opengl|dx|directx))?\.\w+$/i], ['rough', /roughness\.\w+$/i]]) { const hit = zip.find(([n]) => re.test(n)); if (hit) found[k] = Buffer.from(hit[1]); }
      }
      if (!found.color) throw new Error('no color picture');
      return found;
    };
    const part = (kind, make) => done(`lazytextures/${slug}-${kind}.webp`, async () => { const f = found.color ? found : await made(); return f[kind] ? make(f[kind]) : Buffer.alloc(0); });
    const color = await part('color', (b) => picture(b).resize(1024, 1024, { fit: 'fill' }).removeAlpha().webp({ quality: 80, effort: 6 }).toBuffer());
    const normal = await part('normal', async (b) => (await normalMap(b, 1024)).webp({ quality: 82, effort: 6 }).toBuffer());
    const rough = await part('rough', (b) => picture(b).resize(512, 512, { fit: 'fill' }).removeAlpha().greyscale().webp({ quality: 78, effort: 6 }).toBuffer());
    const files = [];
    for (const [k, b] of Object.entries({ color, normal, rough })) { files.push(b.length ? k : ''); if (b.length) await save(`lazytextures/${slug}-${k}.webp`, b); }
    await save(`lazytextures/${slug}.webp`, await picture(color).resize(200, 200).webp({ quality: 72, effort: 6 }).toBuffer());
    const w = picks.lazyWidth[p.id] ?? 40;
    return { likes: a.downloads?.total ?? 0, id: `lazytextures/${slug}`, name, group: p.key, size: [w, w], guess: true, words: words(name, a.tags), color: await average(color), files, page: p.id };
  });

  const things = await each(picks.lazyModels.filter((p) => all.models[p.id]), 1, 'Lazy Textures model', async (p) => {
    const a = all.models[p.id], slug = p.id.toLowerCase(), name = p.name ?? title(p.id);
    const glb = await done(`lazytextures/${slug}.glb`, async () => {
      const parts = readFbx(await file(a.models[0])), sets = {};
      for (const [k, files] of Object.entries(a.textures['4K'] ?? {})) {
        const kind = kindOf(k);
        for (const f of kind ? files : []) { const set = f.name.replace(/_?(base_?color|color|normal(_opengl)?|roughness|metallic|metalness|base)\.\w+$/i, '').replace(/_Base$/i, ''); (sets[set] ??= {})[kind] ??= f; }
      }
      const plain = picks.lazyPlain[p.id] ?? { color: [0.82, 0.8, 0.77], roughness: 0.55 }, made = {};
      for (const [set, files] of Object.entries(sets)) if (files.color) made[set] = { name: set, files: Object.fromEntries(await Promise.all(Object.entries(files).map(async ([k, f]) => [k, { name: f.name, bytes: await file(f) }]))) };
      const only = Object.values(made);
      const { doc, size } = await toGltf(parts, (part) => made[part.material.name] ?? (only.length ? only[only.length - 1] : plain));
      // Files come in whatever units their maker used, so they are scaled to their real size.
      const real = turned(p.size, p.turn), s = [real[0] / size.x, real[2] / size.y, real[1] / size.z].map((v) => v / INCH);
      for (const n of doc.getRoot().getDefaultScene().listChildren()) n.setScale(s);
      return (await shrink(doc, { triangles: 14000, color: 1024, other: 512 })).bytes;
    });
    await save(`lazytextures/${slug}.glb`, glb);
    await save(`lazytextures/${slug}.webp`, await done(`lazytextures/${slug}-thumb.webp`, async () => picture(await file(a.preview)).resize(200, 200, { fit: 'inside' }).webp({ quality: 72, effort: 6 }).toBuffer()));
    return { likes: a.downloads?.total ?? 0, id: `lazytextures/${slug}`, name, category: p.key, size: p.size, words: words(name, a.tags), turn: p.turn, page: p.id };
  });
  return [...maps, ...things].sort(byLikes((a) => a.likes)).map(({ likes: _, ...a }) => a);
}

/* ---------- All together ---------- */

const sources = { polyhaven, ambientcg, '3dassets': assets3d, grab3d, lazytextures }, ranked = [];
for (const [name, read] of Object.entries(sources)) {
  console.log(name);
  const items = await read();
  console.log(`  ${items.length} items`);
  for (const kind of ['group', 'category']) { const some = items.filter((i) => i[kind]); some.forEach((item, i) => ranked.push([(i + 0.5) / some.length, item])); }
}
const items = ranked.sort((a, b) => a[0] - b[0]).map(([, { words: w, turn, ...item }]) => ({ ...item, ...(w && { words: w }), ...(turn && { turn }) }));
await save('index.json', `[\n${items.map((i) => JSON.stringify(i)).join(',\n')}\n]\n`);

// Copies of things that are no longer picked.
for (const dir of ['grab3d', 'lazytextures']) for (const f of existsSync(at(OUT, dir)) ? await readdir(at(OUT, dir)) : []) if (!made.has(`${dir}/${f}`)) await rm(at(OUT, `${dir}/${f}`));
console.log(`${items.length} items in all`);
