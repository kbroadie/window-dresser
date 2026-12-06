import { describe, expect, it } from 'vitest';
import { defaultProject } from '../data/defaultProject';
import { SAMPLES } from '../data/samples';
import { categoryDef } from '../model/categories';
import type { Option } from '../model/types';
import { FILE, safeAsset } from './address';
import { hasFree } from './free';
import { mapKind, titled, wear } from './open';
import { parseProject } from './schema';
import { decodeShare, encodeShare } from './share';

const json = (x: unknown) => JSON.parse(JSON.stringify(x));

describe('files you open', () => {
  it('only come from the project itself', () => {
    expect(safeAsset(`${FILE}file-abc123`)).toBe(true);
    for (const no of ['https://example.com/a.glb', 'library/a.glb', 'javascript:alert(1)', 'data:text/html,x', `${FILE}../a`]) expect(safeAsset(no)).toBe(false);
  });
  it("change how a product looks without touching its price or size", () => {
    const { catalog } = defaultProject(), vanity = catalog.find((o) => o.category === 'Vanity' && o.sizeIn)!, floor = catalog.find((o) => o.category === 'Floor' && o.sizeIn)!;
    const file = { src: 'data:image/png;base64,', w: 200, h: 100 };
    const model = wear(vanity, { kind: 'model', name: 'Vanity', file, size: [10, 10, 10] }, 'a'), tile = wear(floor, { kind: 'texture', name: 'Tile', file, color: [128, 128, 128] }, 'b');
    expect(model).toMatchObject({ id: vanity.id, price: vanity.price, sizeIn: vanity.sizeIn, look: { model: 'file:a' } });
    expect(model.gen).toBeUndefined();
    expect(tile).toMatchObject({ price: floor.price, sizeIn: floor.sizeIn, textureId: 'b', textureWidthIn: floor.sizeIn!.w, scaleVerified: false });
  });
  it('stay in backups and out of links', () => {
    const p = defaultProject(), mine: Option = { ...p.catalog.find((o) => o.category === 'Vanity')!, id: 'mine', look: { model: `${FILE}abc`, turn: 90 } };
    p.catalog.push(mine);
    p.things.push({ id: 't', category: 'Vanity', optionId: 'mine', x: 60, y: 300, rot: 0, elev: 0, size: { w: 30, d: 19, h: 34 } });
    expect(parseProject(json(p)).catalog.find((o) => o.id === 'mine')?.look).toEqual(mine.look);
    const back = decodeShare(encodeShare(p, 'Mine'), defaultProject());
    if (!back || back === 'old') throw new Error('unreadable');
    expect(back.project.catalog.find((o) => o.id === 'mine')).toMatchObject({ name: mine.name });
    expect(back.project.catalog.find((o) => o.id === 'mine')!.look).toBeUndefined();
  });
  it('tells what each picture in a set is for', () => {
    expect(['Wood_1K-JPG_Color.jpg', 'a/oak_diff_1k.jpg', 'Tiles_BaseColor.png', 'brick_albedo.png'].map(mapKind)).toEqual(['color', 'color', 'color', 'color']);
    expect(['Wood_1K-JPG_NormalGL.jpg', 'oak_nor_gl_1k.jpg', 'tile_normal.png', 'Wood_1K-JPG_Roughness.jpg'].map(mapKind)).toEqual(['normal', 'normal', 'normal', 'rough']);
    expect(['Wood_1K-JPG_NormalDX.jpg', 'Wood_preview.jpg', 'oak_disp_1k.png'].map(mapKind)).toEqual([undefined, undefined, undefined]);
  });
  it('names it after the file', () => {
    expect(titled('Green_Marble_1K-JPG.zip')).toBe('Green Marble');
    expect(titled('wooden_stool_01_1k.gltf.zip')).toBe('Wooden stool 01');
    expect(titled('loungeSofa.glb')).toBe('Lounge Sofa');
  });
});

describe('the free textures that used to be here', () => {
  it('keeps the common floors and tile, each with a size to lay it by', () => {
    const tiles = SAMPLES.filter((o) => categoryDef(o.category).kind === 'surface' && /tile|LVP|hardwood|porcelain/i.test(o.name));
    expect(tiles.length).toBeGreaterThan(20);
    expect(tiles.filter((o) => !o.sizeIn)).toEqual([]);
    expect(new Set(SAMPLES.map((o) => o.id)).size).toBe(SAMPLES.length);
  });
  it('come off a saved house, and real products and stand-ins stay', () => {
    const p = json(defaultProject()), [living, bath] = p.rooms, floor = p.catalog.find((o: Option) => o.category === 'Floor'), vanity = p.catalog.find((o: Option) => o.category === 'Vanity');
    expect(hasFree(p)).toBe(false);
    p.catalog.push({ ...floor, id: 'lib-polyhaven-oak-floor', sample: true, look: { from: 'Poly Haven', maps: { color: 'https://dl.polyhaven.org/file/ph-assets/a.jpg', w: 40, h: 40 } } });
    vanity.look = { from: 'Grab3D', model: 'library/grab3d/vanity.glb' };
    living.cover = { floor: { optionId: 'lib-polyhaven-oak-floor' }, 'front-': { optionId: 'sample-wall-paint-sage' }, ceiling: { optionId: floor.id, altOptionId: 'sample-floor-slate' } };
    bath.cover = { floor: { optionId: floor.id } };
    bath.trimId = 'sample-baseboard-trim-white-4-in-';
    const lamp = SAMPLES.find((o) => o.category === 'Floor lamp')!;
    p.things.push({ id: 'lamp', category: 'Floor lamp', optionId: lamp.id, x: 60, y: 300, rot: 0, elev: 0, size: { w: 15, d: 15, h: 60 } });
    expect(hasFree(p)).toBe(true);
    const now = parseProject(p);
    expect(now.rooms[0].cover).toEqual({ ceiling: { optionId: floor.id } });
    expect(now.rooms[1].cover).toEqual({ floor: { optionId: floor.id } });
    expect(now.rooms[1].trimId).toBeUndefined();
    expect(now.things.find((t) => t.id === 'lamp')?.optionId).toBe(lamp.id);
    expect(now.catalog.map((o) => o.id)).toEqual(defaultProject().catalog.map((o) => o.id));
    expect(now.catalog.find((o) => o.id === vanity.id)).toMatchObject({ name: vanity.name, price: vanity.price });
    expect(now.catalog.some((o) => o.look)).toBe(false);
    expect(hasFree(json(now))).toBe(false);
  });
});
