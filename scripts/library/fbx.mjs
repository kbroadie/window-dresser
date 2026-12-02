import sharp from 'sharp';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { Document, normalMap, picture } from './shrink.mjs';

/** Reads the shapes out of an FBX file. Its pictures are kept beside it, so they are put back on by name. */
export function readFbx(bytes) {
  // The loader starts loading pictures as it reads. There are none to load here.
  globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(_) {} }) };
  globalThis.window ??= { innerWidth: 1, innerHeight: 1 };
  const scene = new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  scene.updateMatrixWorld(true);
  const parts = [];
  scene.traverse((m) => {
    if (!m.isMesh || !m.visible) return;
    const mats = [m.material].flat(), g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    const groups = g.groups.length && mats.length > 1 ? g.groups : [{ start: 0, count: g.attributes.position.count, materialIndex: 0 }];
    for (const { start, count, materialIndex } of groups) {
      const cut = (a) => a && new Float32Array(Array.from({ length: count * a.itemSize }, (_, i) => a.array[start * a.itemSize + i]));
      parts.push({ mesh: m.name, material: mats[materialIndex] ?? mats[0], position: cut(g.attributes.position), normal: cut(g.attributes.normal), uv: cut(g.attributes.uv) });
    }
  });
  return parts;
}

/** Some frames come lying on their backs. Anything that flat is stood up. */
function stand(parts) {
  const size = new THREE.Box3();
  for (const p of parts) size.union(new THREE.Box3().setFromArray(p.position));
  const { x, y, z } = size.getSize(new THREE.Vector3());
  if (y > Math.min(x, z) / 10) return;
  for (const p of parts) for (const a of [p.position, p.normal]) for (let i = 0; a && i < a.length; i += 3) [a[i + 1], a[i + 2]] = [-a[i + 2], a[i + 1]];
}

/** Builds a glTF document from those shapes. `look(part)` gives its material: pictures as bytes, or plain values. */
export async function toGltf(parts, look) {
  stand(parts);
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(), made = new Map();
  const texture = async (key, make) => { if (!made.has(key)) made.set(key, doc.createTexture(key).setMimeType('image/png').setImage(new Uint8Array(await make()))); return made.get(key); };
  const all = new THREE.Box3();
  for (const p of parts) all.union(new THREE.Box3().setFromArray(p.position));
  for (const p of parts) {
    const l = look(p);
    if (!l) continue;
    if (!made.has(l)) {
      const m = doc.createMaterial(l.name).setDoubleSided(true).setRoughnessFactor(l.roughness ?? 0.6).setMetallicFactor(l.metalness ?? 0);
      const c = l.color ?? [1, 1, 1];
      m.setBaseColorFactor([...c, l.opacity ?? 1]);
      if (l.opacity < 1) m.setAlphaMode('BLEND');
      if (l.glow) m.setEmissiveFactor(l.glow);
      if (l.files?.color) m.setBaseColorTexture(await texture(l.files.color.name, () => picture(l.files.color.bytes).resize(1024, 1024, { fit: 'fill' }).removeAlpha().png().toBuffer()));
      if (l.files?.normal) m.setNormalTexture(await texture(l.files.normal.name, async () => (await normalMap(l.files.normal.bytes, 512)).png().toBuffer()));
      if (l.files?.rough) {
        const gray = (f) => picture(f.bytes).resize(512, 512, { fit: 'fill' }).removeAlpha().greyscale().toColourspace('b-w').raw().toBuffer();
        const [r, metal] = [await gray(l.files.rough), l.files.metal && await gray(l.files.metal)], px = Buffer.alloc(512 * 512 * 3);
        for (let i = 0; i < 512 * 512; i++) { px[i * 3] = 255; px[i * 3 + 1] = r[i]; px[i * 3 + 2] = metal ? metal[i] : 0; }
        m.setMetallicRoughnessTexture(await texture(`${l.files.rough.name} mr`, () => sharp(px, { raw: { width: 512, height: 512, channels: 3 } }).png().toBuffer())).setRoughnessFactor(1).setMetallicFactor(metal ? 1 : 0);
      }
      made.set(l, m);
    }
    const acc = (array, type) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer), prim = doc.createPrimitive().setMaterial(made.get(l)).setAttribute('POSITION', acc(p.position, 'VEC3'));
    if (p.normal) prim.setAttribute('NORMAL', acc(p.normal, 'VEC3'));
    // FBX counts up from the bottom of a picture and glTF down from the top.
    if (p.uv) { for (let i = 1; i < p.uv.length; i += 2) p.uv[i] = 1 - p.uv[i]; prim.setAttribute('TEXCOORD_0', acc(p.uv, 'VEC2')); }
    scene.addChild(doc.createNode(p.mesh).setMesh(doc.createMesh(p.mesh).addPrimitive(prim)));
  }
  doc.getRoot().setDefaultScene(scene);
  return { doc, size: all.getSize(new THREE.Vector3()) };
}
