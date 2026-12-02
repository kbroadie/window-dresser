import * as THREE from 'three';
import { FILE } from '../library/address';
import type { Look, Textures } from '../model/types';
import type { Hole } from './kit';

/** 3D models that come from a file, read once and then copied wherever they are used. */

interface Read { scene?: THREE.Group; box?: THREE.Box3; rim?: number; failed?: boolean }

/** Poly Haven keeps a model's pictures apart from it, and lists where each one is. */
async function parts(url: string): Promise<Map<string, string> | undefined> {
  const id = /^https:\/\/dl\.polyhaven\.org\/.*\/([^/]+)\/[^/]+\.gltf$/.exec(url)?.[1];
  if (!id) return undefined;
  const res = await fetch(`https://api.polyhaven.com/files/${id}`);
  if (!res.ok) throw new Error(`Poly Haven answered ${res.status}`);
  const all = (await res.json()) as { gltf: Record<string, { gltf: { include: Record<string, { url: string }> } }> };
  return new Map(Object.entries(all.gltf['1k'].gltf.include).map(([name, f]) => [name, f.url]));
}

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
    own.set(m, c);
    return c;
  };
  node.traverse((c) => { if (c instanceof THREE.Mesh) c.material = Array.isArray(c.material) ? c.material.map(mine) : mine(c.material); });
  for (const m of own.values()) { m.clippingPlanes = planes; m.clipIntersection = true; }
}

export class Files {
  private all = new Map<string, Read>();

  /** `loaded` is called when a model arrives, or can't. */
  constructor(private loaded: () => void, private shine: () => THREE.Texture | null) {}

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

  private read(url: string, textures: Textures) {
    const entry: Read = {};
    this.all.set(url, entry);
    void (async () => {
      const own = url.startsWith(FILE) ? textures[url.slice(FILE.length)]?.src : url;
      if (!own) throw new Error('The file is not on this device');
      const names = await parts(url), scene = await readModel(own, names && ((n) => names.get(n)));
      const metal = this.shine();
      scene.traverse((c) => {
        if (!(c instanceof THREE.Mesh)) return;
        const clear = [c.material].flat().some((m: THREE.Material) => m.transparent);
        c.userData.shared = true;
        c.castShadow = !clear; c.receiveShadow = true;
        if (clear) c.renderOrder = 2;
        for (const m of [c.material].flat() as THREE.MeshStandardMaterial[]) if (m.isMeshStandardMaterial && m.metalness > 0.5 && !m.metalnessMap) { m.envMap = metal; m.envMapIntensity = 1.15; }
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
      for (const m of [c.material].flat()) { for (const v of Object.values(m)) if (v instanceof THREE.Texture && v !== this.shine()) v.dispose(); m.dispose(); }
    });
    this.all.clear();
  }
}
