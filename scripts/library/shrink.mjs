import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, flatten, getBounds, join, meshopt, prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

/** Makes small copies of pictures and 3D models. */

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

export const picture = (bytes) => sharp(bytes, { limitInputPixels: false, failOn: 'none' });

/** The average color of the middle of a picture, as hue, saturation and lightness. */
export async function average(bytes) {
  const { width, height } = await picture(bytes).metadata();
  const { data } = await picture(bytes).extract({ left: Math.floor(width * 0.3), top: Math.floor(height * 0.3), width: Math.ceil(width * 0.4), height: Math.ceil(height * 0.4) }).flatten({ background: 'white' }).removeAlpha().resize(1, 1, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  const [r, g, b] = [...data].map((v) => v / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = (hi + lo) / 2, c = hi - lo;
  const h = !c ? 0 : hi === r ? ((g - b) / c + 6) % 6 : hi === g ? (b - r) / c + 2 : (r - g) / c + 4;
  return [Math.round(h * 60), Math.round((c ? c / (1 - Math.abs(2 * l - 1)) : 0) * 100), Math.round(l * 100)];
}

/**
 * Normal maps come in two kinds, with green up or green down. The slopes of a real surface add up
 * the same way round every loop, which only holds when green is read the right way.
 */
export async function greenUp(bytes) {
  const n = 256, { data } = await picture(bytes).removeAlpha().extract({ left: 0, top: 0, width: n, height: n }).raw().toBuffer({ resolveWithObject: true });
  const step = data.length / (n * n * 3), slope = (x, y, c) => { const i = (y * n + x) * 3 * step, z = Math.max(0.05, data[i + 2 * step] / 127.5 - 1); return (data[i + c * step] / 127.5 - 1) / z; };
  let up = 0, down = 0;
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
    const a = -(slope(x, y + 1, 0) - slope(x, y, 0)), b = slope(x + 1, y, 1) - slope(x, y, 1);
    up += (a - b) ** 2; down += (a + b) ** 2;
  }
  return up <= down;
}

const flip = async (img) => { const { data, info } = await img.removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true }); for (let i = 1; i < data.length; i += info.channels) data[i] = 255 - data[i]; return sharp(data, { raw: info }); };

export async function normalMap(bytes, size) {
  const small = picture(bytes).resize(size, size, { fit: 'fill' });
  return (await greenUp(bytes)) ? small.removeAlpha() : flip(small);
}

/** Shrinks a model: one mesh per material, fewer triangles, small pictures. Returns the bytes and the size in meters. */
export async function shrink(doc, { triangles = 15000, color = 1024, other = 512 } = {}) {
  const root = doc.getRoot();
  for (const a of root.listAnimations()) a.dispose();
  for (const s of root.listSkins()) s.dispose();
  for (const c of root.listCameras()) c.dispose();
  for (const p of root.listMeshes().flatMap((m) => m.listPrimitives())) {
    for (const t of p.listTargets()) p.removeTarget(t);
    for (const s of p.listSemantics()) if (/^(COLOR|JOINTS|WEIGHTS|TANGENT)_/.test(s + '_') || /^TEXCOORD_[1-9]/.test(s)) p.setAttribute(s, null);
  }
  await doc.transform(dedup(), flatten(), join(), weld());
  const count = () => root.listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0);
  if (count() > triangles) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: triangles / count(), error: 0.004 }));
  await doc.transform(prune());
  const webp = doc.createExtension(EXTTextureWebP).setRequired(true), colors = new Set(root.listMaterials().flatMap((m) => [m.getBaseColorTexture(), m.getEmissiveTexture()]).filter(Boolean));
  for (const t of root.listTextures()) {
    const isColor = colors.has(t), img = picture(Buffer.from(t.getImage())), size = isColor ? color : other;
    t.setImage(new Uint8Array(await img.resize(size, size, { fit: 'inside', withoutEnlargement: true }).webp({ quality: isColor ? 78 : 82, effort: 6 }).toBuffer())).setMimeType('image/webp');
    t.setURI('');
  }
  void webp;
  const { min, max } = getBounds(root.getDefaultScene() ?? root.listScenes()[0]), n = Math.round(count());
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  return { bytes: Buffer.from(await io.writeBinary(doc)), size: max.map((v, i) => v - min[i]), triangles: n };
}

export const readGlb = (bytes) => io.readBinary(new Uint8Array(bytes));
export { Document };
