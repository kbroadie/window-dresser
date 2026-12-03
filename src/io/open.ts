import { isCovering } from '../model/categories';
import { formatHsl, rgbToHsl } from '../model/color';
import type { Option, StoredTexture } from '../model/types';
import { FILE } from './address';

/** Reads textures and 3D models someone downloaded themselves, from anywhere. Nothing leaves the device. */

export type Opened = { kind: 'model'; name: string; file: StoredTexture; size: [number, number, number] } | { kind: 'texture'; name: string; file: StoredTexture; color: [number, number, number] };

const MOST = 40e6, INCH = 39.3701;
const ext = (name: string) => /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? '';
const last = (path: string) => path.slice(path.lastIndexOf('/') + 1);
const TYPES: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', bin: 'application/octet-stream', gltf: 'model/gltf+json', glb: 'model/gltf-binary' };
const blobOf = (bytes: Uint8Array, name: string) => new Blob([bytes as BlobPart], { type: TYPES[ext(name)] ?? '' });
/** A name from a file's, without its size and kind. */
export const titled = (file: string) => {
  const s = file.replace(/(\.(zip|gltf|glb|jpe?g|png|webp))+$/i, '').replace(/[_-]+/g, ' ').replace(/\b(\d+k|jpe?g|png|gltf|glb)\b/gi, ' ').replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/\s+/g, ' ').trim();
  return s ? s[0].toUpperCase() + s.slice(1) : 'From a file';
};

/** What a picture in a set of texture maps is for, from its name. */
export function mapKind(name: string): 'color' | 'normal' | 'rough' | undefined {
  const n = last(name).replace(/\.\w+$/, '').toLowerCase();
  if (/preview|thumb|sphere|render/.test(n)) return undefined;
  if (/(^|[_\-. ])(nor|nrm|normal|normalgl)([_\-. ]?(gl|opengl))?([_\-. ]|$)/.test(n) && !/dx|directx/.test(n)) return 'normal';
  if (/rough/.test(n)) return 'rough';
  if (/(^|[_\-. ])(base[_\- ]?colou?r|colou?r|col|diff|diffuse|albedo)([_\-. ]|$)/.test(n)) return 'color';
  return undefined;
}

const dataUrl = (b: Blob) => new Promise<string>((done, failed) => { const r = new FileReader(); r.onload = () => done(r.result as string); r.onerror = () => failed(r.error); r.readAsDataURL(b); });

async function draw(bytes: Uint8Array, name: string, most: number) {
  const bitmap = await createImageBitmap(blobOf(bytes, name)), k = Math.min(1, most / Math.max(bitmap.width, bitmap.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bitmap.width * k)); c.height = Math.max(1, Math.round(bitmap.height * k));
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = 'hsl(0, 0%, 100%)'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close();
  return { c, ctx };
}

async function texture(parts: Record<string, [string, Uint8Array]>, name: string): Promise<Opened> {
  const { c, ctx } = await draw(parts.color[1], parts.color[0], 1024), d = ctx.getImageData(0, 0, c.width, c.height).data;
  let n = 0; const sum = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4 * 97) { n++; for (let k = 0; k < 3; k++) sum[k] += d[i + k]; }
  const rest = async (k: string) => (parts[k] ? (await draw(parts[k][1], parts[k][0], 1024)).c.toDataURL('image/jpeg', 0.88) : undefined), normal = await rest('normal'), rough = await rest('rough');
  return { kind: 'texture', name, color: sum.map((v) => v / n) as [number, number, number], file: { src: c.toDataURL('image/jpeg', 0.86), w: c.width, h: c.height, ...(normal && { normal }), ...(rough && { rough }) } };
}

async function model(glb: Blob, name: string): Promise<Opened> {
  if (glb.size > MOST) throw new Error(`That model is ${Math.round(glb.size / 1e6)} MB. Look for a smaller or "low poly" version, under ${MOST / 1e6} MB.`);
  const url = URL.createObjectURL(glb);
  try {
    const { modelBox, readModel } = await import('../world/files'), box = modelBox(await readModel(url)), size = [box.max.x - box.min.x, box.max.z - box.min.z, box.max.y - box.min.y].map((v) => v * INCH);
    if (!size.every((v) => Number.isFinite(v)) || Math.max(...size) <= 0) throw new Error('That file has no shape in it.');
    // glTF is measured in meters, but not everyone keeps to it. Anything bigger than a house or smaller than a coin is fitted to 2 ft.
    const most = Math.max(...size), k = most > 600 || most < 0.8 ? 24 / most : 1;
    return { kind: 'model', name, size: size.map((v) => Math.max(0.2, Math.round(v * k * 10) / 10)) as [number, number, number], file: { src: await dataUrl(new Blob([glb], { type: 'model/gltf-binary' })), w: 1, h: 1 } };
  } finally { URL.revokeObjectURL(url); }
}

/** A glTF file with its parts beside it, put together as one. */
async function packed(files: [string, Uint8Array][], main: string, bytes: Uint8Array): Promise<Blob> {
  const dir = main.slice(0, main.lastIndexOf('/') + 1), made = new Map<string, string>();
  const find = (u: string) => {
    const want = last(u), hit = files.find(([n]) => n === dir + u) ?? files.find(([n]) => last(n) === want);
    if (!hit) return undefined;
    if (!made.has(hit[0])) made.set(hit[0], URL.createObjectURL(blobOf(hit[1], hit[0])));
    return made.get(hit[0]);
  };
  const url = URL.createObjectURL(blobOf(bytes, main));
  try {
    const [{ readModel }, { GLTFExporter }] = await Promise.all([import('../world/files'), import('three/examples/jsm/exporters/GLTFExporter.js')]);
    return new Blob([(await new GLTFExporter().parseAsync(await readModel(url, find), { binary: true, maxTextureSize: 1024 })) as ArrayBuffer]);
  } finally { URL.revokeObjectURL(url); for (const u of made.values()) URL.revokeObjectURL(u); }
}

async function zip(file: File): Promise<Opened> {
  const { unzipSync } = await import('three/examples/jsm/libs/fflate.module.js');
  const wanted = /\.(glb|gltf|bin|jpe?g|png|webp)$/i, files = Object.entries(unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (f: { name: string }) => wanted.test(f.name) && !/__MACOSX/.test(f.name) }) as Record<string, Uint8Array>);
  const name = titled(file.name), models = files.filter(([n]) => /\.(glb|gltf)$/i.test(n));
  if (models.length > 1) throw new Error(`There are ${models.length} models in that zip. Unzip it, then open the ones you want.`);
  if (models.length) { const [path, bytes] = models[0]; return model(ext(path) === 'glb' ? blobOf(bytes, path) : await packed(files, path, bytes), name); }
  const parts: Record<string, [string, Uint8Array]> = {};
  for (const f of files) { const k = mapKind(f[0]); if (k) parts[k] ??= f; }
  if (!parts.color && files.length === 1) parts.color = files[0];
  if (!parts.color) throw new Error('No texture or glTF model was found in that zip. FBX, OBJ and Blender files can\'t be read.');
  return texture(parts, name);
}

export async function openFile(file: File): Promise<Opened> {
  switch (ext(file.name)) {
    case 'glb': return model(file, titled(file.name));
    case 'zip': return zip(file);
    case 'jpg': case 'jpeg': case 'png': case 'webp': return texture({ color: [file.name, new Uint8Array(await file.arrayBuffer())] }, titled(file.name));
    case 'gltf': throw new Error('A .gltf file needs the files beside it. Open the whole zip, or choose the GLB download.');
    default: throw new Error('Open a GLB model, a picture, or a zip of texture maps. FBX, OBJ and Blender files can\'t be read.');
  }
}

/** The product, shown with a file that was opened and kept under this id. Its own size stays, if it has one. */
export function wear(o: Option, got: Opened, id: string): Option {
  const next: Option = { ...o };
  for (const k of ['textureId', 'textureWidthIn', 'textureHeightIn', 'textureMode', 'halfDrop', 'gen', 'look', 'scaleVerified'] as const) delete next[k];
  if (got.kind === 'model') {
    const [w, d, h] = got.size;
    next.look = { model: FILE + id };
    if (!next.sizeIn) { next.sizeIn = { w, h }; next.depthIn ??= d; }
    return next;
  }
  // One picture is one tile if it has a size. Otherwise someone has to say how wide it is.
  const w = (isCovering(o.category) && o.sizeIn?.w) || 48;
  return { ...next, textureId: id, textureWidthIn: w, textureHeightIn: Math.round(((w * got.file.h) / got.file.w) * 10) / 10, textureMode: 'seamless', scaleVerified: false, swatch: formatHsl(rgbToHsl(...got.color)) };
}
