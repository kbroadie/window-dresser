import * as THREE from 'three';
import type { Lookup, Option, Textures, Thing } from '../model/types';
import { Files } from './files';
import { Materials } from './materials';
import { buildThing } from './models';

/**
 * Small pictures of things drawn in 3D, as the walk through draws them, from a little above and to the right.
 * They are drawn once each with their own renderer, in plain light, and drawn again when a picture they wear arrives.
 */
interface Stage { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; mats: Materials; files: Files }
let stage: Stage | undefined;
const made = new Map<string, string>(), told = new Set<() => void>();

/** Called when pictures were drawn again, so they can be shown again. */
export function onThumbs(f: () => void) { told.add(f); return () => { told.delete(f); }; }

const SIDE = 160;
function setUp(): Stage {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(SIDE, SIDE, false);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(new THREE.Color('hsl(40, 30%, 98%)'), new THREE.Color('hsl(30, 10%, 45%)'), 1.7));
  const sun = new THREE.DirectionalLight(new THREE.Color('hsl(40, 40%, 97%)'), 1.9);
  sun.position.set(-0.7, 1.3, 1);
  scene.add(sun);
  const mats = new Materials(() => { made.clear(); for (const f of told) f(); }, 4, 512, true);
  return { renderer, scene, camera: new THREE.PerspectiveCamera(26, 1, 1, 4000), mats, files: new Files(() => {}, mats) };
}

/** A picture of a thing at a size, as a data URL. */
export function thumbOf(t: Thing, size: { w: number; d: number; h: number }, option: Option | undefined, top: Option | undefined, textures: Textures, lookup: Lookup): string {
  const key = JSON.stringify([t.category, t.piece, t.corner, size, option?.id, option?.swatch, option?.textureId, top?.id]);
  const had = made.get(key);
  if (had) return had;
  const s = (stage ??= setUp());
  const node = buildThing(t, size, { mats: s.mats, files: s.files, textures, lookup, option, top, holes: [], bays: [], gap: 0, outer: 0 });
  // The walk through's lighting is its own, so each surface is drawn with a plain copy of its material.
  const copies = new Map<THREE.Material, THREE.Material>(), plain = (m: THREE.Material) => { let c = copies.get(m); if (!c) copies.set(m, (c = m.clone())); return c; };
  node.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(plain) : plain(m.material); });
  const box = new THREE.Box3().setFromObject(node), mid = box.getCenter(new THREE.Vector3()), r = box.getBoundingSphere(new THREE.Sphere()).radius;
  const far = (r / Math.sin(THREE.MathUtils.degToRad(s.camera.fov / 2))) * 1.02;
  // A corner piece is seen from its open end, away from the corner.
  s.camera.position.copy(mid).addScaledVector(new THREE.Vector3(t.corner && !t.flip ? -0.55 : 0.55, 0.4, 1).normalize(), far);
  s.camera.near = far / 20; s.camera.far = far * 4;
  s.camera.lookAt(mid); s.camera.updateProjectionMatrix();
  s.scene.add(node);
  s.renderer.render(s.scene, s.camera);
  s.scene.remove(node);
  const url = s.renderer.domElement.toDataURL('image/png');
  node.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
  for (const c of copies.values()) c.dispose();
  made.set(key, url);
  return url;
}
