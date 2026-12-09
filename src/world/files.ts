import * as THREE from 'three';
import { FILE } from '../io/address';
import type { Look, Textures } from '../model/types';
import type { Hole } from './kit';
import { CLEAR } from './lens';
import type { Materials } from './materials';

/** 3D models that come from a file, read once and then copied wherever they are used. */

interface Read { scene?: THREE.Group; box?: THREE.Box3; rim?: number; failed?: boolean }

/** Reads a glTF or GLB file. `find` gives the address of a file it refers to. */
export async function readModel(url: string, find?: (name: string) => string | undefined): Promise<THREE.Group> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/libs/meshopt_decoder.module.js')]);
  const manager = new THREE.LoadingManager();
  if (find) {
    const base = THREE.LoaderUtils.extractUrlBase(url);
    manager.setURLModifier((u) => find(decodeURIComponent(u.startsWith(base) ? u.slice(base.length) : u)) ?? u);
  }
  const gltf = await new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  return gltf.scene;
}

/** Size of what can be seen, in the file's own units. */
export function modelBox(scene: THREE.Object3D): THREE.Box3 {
  scene.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(scene, true);
}

/** How far up a sink its rim is, from 0 to 1. The faucet some come with stands above it. */
function rimOf(scene: THREE.Object3D, box: THREE.Box3): number {
  const near = (box.max.x - box.min.x) * 0.04, v = new THREE.Vector3();
  let top = box.min.y;
  scene.traverse((c) => {
    if (!(c instanceof THREE.Mesh)) return;
    const at = c.geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) { v.fromBufferAttribute(at, i).applyMatrix4(c.matrixWorld); if (v.y > top && (v.x < box.min.x + near || v.x > box.max.x - near)) top = v.y; }
  });
  return (top - box.min.y) / Math.max(1e-6, box.max.y - box.min.y);
}

/** Lets a sink into a cabinet that came as a model, by not drawing what is inside the hole. */
export function letIn(node: THREE.Group, hole: Hole | undefined, top: number) {
  if (!node.userData.file || (!hole && !node.userData.cut)) return;
  const own = (node.userData.cut ??= new Map<THREE.Material, THREE.Material>()) as Map<THREE.Material, THREE.Material>;
  let planes: THREE.Plane[] | null = null;
  if (hole) {
    node.updateMatrixWorld(true);
    const side = (x: number, y: number, z: number, far: number) => new THREE.Plane(new THREE.Vector3(x, y, z), -far).applyMatrix4(node.matrixWorld);
    planes = [side(1, 0, 0, hole.x + hole.w / 2), side(-1, 0, 0, hole.w / 2 - hole.x), side(0, 0, 1, hole.z + hole.d / 2), side(0, 0, -1, hole.d / 2 - hole.z), side(0, -1, 0, 10 - top)];
  }
  const mine = (m: THREE.Material) => {
    if ([...own.values()].includes(m)) return m;
    const c = own.get(m) ?? m.clone();
    // A copy forgets how it is lit.
    c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey;
    own.set(m, c);
    return c;
  };
  node.traverse((c) => { if (c instanceof THREE.Mesh) { c.material = Array.isArray(c.material) ? c.material.map(mine) : mine(c.material); c.layers.set(CLEAR); } });
  for (const m of own.values()) { m.clippingPlanes = planes; m.clipIntersection = true; }
}

export class Files {
  private all = new Map<string, Read>();

  /** `loaded` is called when a model arrives, or can't. */
  constructor(private loaded: () => void, private mats: Materials) {}

  /** Changes when the model does, so whatever shows it knows to redraw. */
  state(look: Look | undefined): string {
    if (!look?.model) return '';
    const r = this.all.get(look.model);
    return r?.scene ? 'ready' : 'waiting';
  }

  /** The model at a size, with its back at z 0 and its bottom at y 0, or its rim for a sink, or nothing until it has arrived. */
  get(look: Look, textures: Textures, { w, d, h }: { w: number; d: number; h: number }, sink = false): THREE.Group | undefined {
    const url = look.model!, r = this.all.get(url);
    if (!r) { this.read(url, textures); return undefined; }
    if (!r.scene || !r.box) return undefined;
    const turn = ((look.turn ?? 0) * Math.PI) / 180, inner = r.scene.clone(), spin = new THREE.Group(), out = new THREE.Group();
    const size = r.box.getSize(new THREE.Vector3()), mid = r.box.getCenter(new THREE.Vector3()), side = Math.round((look.turn ?? 0) / 90) % 2 !== 0;
    inner.position.sub(new THREE.Vector3(mid.x, r.box.min.y, mid.z));
    spin.add(inner); spin.rotation.y = turn;
    const fit = new THREE.Group();
    fit.add(spin);
    fit.scale.set(w / Math.max(1e-6, side ? size.z : size.x), h / Math.max(1e-6, size.y), d / Math.max(1e-6, side ? size.x : size.z));
    fit.position.z = d / 2;
    if (sink) fit.position.y = 0.3 - h * (r.rim ??= rimOf(r.scene, r.box));
    out.add(fit);
    out.userData.file = true;
    return out;
  }

  /** How many models have been asked for, and how many have come in or failed. */
  count() { let done = 0; for (const r of this.all.values()) if (r.scene || r.failed) done++; return { asked: this.all.size, done }; }

  private read(url: string, textures: Textures) {
    const entry: Read = {};
    this.all.set(url, entry);
    void (async () => {
      const own = textures[url.slice(FILE.length)]?.src;
      if (!own) throw new Error('The file is not on this device');
      const scene = await readModel(own);
      scene.traverse((c) => {
        if (!(c instanceof THREE.Mesh)) return;
        const clear = [c.material].flat().some((m: THREE.Material) => m.transparent);
        c.userData.shared = true;
        c.castShadow = !clear; c.receiveShadow = true;
        if (clear) { c.renderOrder = 2; c.layers.set(CLEAR); }
        for (const m of [c.material].flat() as THREE.Material[]) this.mats.adopt(m);
      });
      entry.box = modelBox(scene);
      entry.scene = scene;
    })().catch((e) => { console.warn(`Could not read ${url}`, e); entry.failed = true; }).finally(() => this.loaded());
  }

  /** Try the ones that failed again, such as after being offline. */
  retry() { for (const [k, r] of this.all) if (r.failed) this.all.delete(k); }

  dispose() {
    for (const r of this.all.values()) r.scene?.traverse((c) => {
      if (!(c instanceof THREE.Mesh)) return;
      c.geometry.dispose();
      for (const m of [c.material].flat()) { for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose(); m.dispose(); }
    });
    this.all.clear();
  }
}
