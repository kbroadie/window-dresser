import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { defaultProject } from '../data/defaultProject';
import { parseProject } from '../io/schema';
import { decodeShare, encodeShare } from '../io/share';
import { CATEGORIES } from '../model/categories';
import { FILE, safeAsset } from './address';
import { find, GROUPS, groupsFor, lookOf, sourceOf, toOption, wear, type Item } from './library';
import { mapKind, titled } from './open';

const all = JSON.parse(readFileSync('public/library/index.json', 'utf8')) as Item[];
const get = (id: string) => all.find((i) => i.id === id)!;

describe('the free library', () => {
  it('only lists things the app has a place for, at a real size, from addresses it trusts', () => {
    const names = new Set(CATEGORIES.map((c) => c.name)), wrong: string[] = [];
    for (const i of all) {
      const look = lookOf(i), files = [look.thumb, look.model, look.maps?.color, look.maps?.normal, look.maps?.rough].filter((f): f is string => !!f);
      const fine = !!sourceOf(i) && (i.category ? names.has(i.category) && i.size.length === 3 : i.group! in GROUPS && i.size.length === 2 && !!look.maps?.color)
        && i.size.every((v) => v >= 0.2 && v < 240) && files.every(safeAsset) && files.every((f) => !f.startsWith('library/') || existsSync(`public/${f}`));
      if (!fine) wrong.push(i.id);
    }
    expect(wrong).toEqual([]);
    expect(new Set(all.map((i) => i.id)).size).toBe(all.length);
  });
  it('finds models of a thing, or materials that suit it', () => {
    expect(find(all, 'Sofa', 'models', 'chesterfield').map((i) => i.id)).toEqual(['grab3d/chesterfield-sofa']);
    expect(find(all, 'Sofa', 'fabric', '').every((i) => i.group === 'fabric')).toBe(true);
    expect(find(all, 'Floor', null, 'lazy textures').length).toBeGreaterThan(10);
    expect(find(all, 'Floor', null, '').every((i) => groupsFor('Floor').includes(i.group!))).toBe(true);
    expect(find(all, 'Floor', null, '')[0].name).toMatch(/floor|plank|tile|parquet|terrazzo|laminate|herringbone/i);
  });
  it('makes the same free sample every time, at its own size', () => {
    const i = get('grab3d/chesterfield-sofa'), o = toOption(i, 'Sofa');
    expect(toOption(i, 'Sofa').id).toBe(o.id);
    expect(o).toMatchObject({ price: 0, sample: true, sizeIn: { w: i.size[0], h: i.size[2] }, depthIn: i.size[1], look: { model: 'library/grab3d/chesterfield-sofa.glb', from: 'Grab3D' } });
  });
  it("changes how a product looks without touching its price or size", () => {
    const o = defaultProject().catalog.find((c) => c.category === 'Vanity' && c.sizeIn)!, worn = wear(o, find(all, 'Vanity', 'models', '')[0]);
    expect(worn).toMatchObject({ id: o.id, price: o.price, sizeIn: o.sizeIn });
    expect(worn.look?.model).toBeTruthy();
    expect(worn.gen).toBeUndefined();
  });
});

describe('where files may come from', () => {
  it('trusts the libraries, this site and the project, and nothing else', () => {
    for (const ok of ['library/grab3d/sofa.glb', `${FILE}file-abc123`, 'https://cdn.3dassets.dev/assets/1/v1/model.glb']) expect(safeAsset(ok)).toBe(true);
    for (const no of ['https://example.com/a.glb', 'library/../secret', 'javascript:alert(1)', 'https://dl.polyhaven.org.example.com/file/ph-assets/', '//cdn.3dassets.dev/assets/x', 'data:text/html,x']) expect(safeAsset(no)).toBe(false);
  });
  it('keeps looks through a backup, and drops ones from elsewhere', () => {
    const p = defaultProject(), good = toOption(get('lazytextures/marble10'), 'Floor');
    p.catalog.push(good, { ...good, id: 'bad', look: { from: 'x', model: 'https://example.com/a.glb' } });
    const back = parseProject(JSON.parse(JSON.stringify(p))).catalog;
    expect(back.find((o) => o.id === good.id)).toEqual(good);
    expect(back.find((o) => o.id === 'bad')?.look).toBeUndefined();
  });
  it('shares looks from the library, but not files opened from a device', () => {
    const p = defaultProject(), sofa = toOption(get('grab3d/chesterfield-sofa'), 'Sofa'), mine = { ...sofa, id: 'mine', look: { from: 'a file', model: `${FILE}abc` } };
    p.catalog.push(sofa, mine);
    const room = p.rooms[0];
    for (const o of [sofa, mine]) p.things.push({ id: `t-${o.id}`, category: 'Sofa', optionId: o.id, x: room.shape[0][0] + 60, y: room.shape[0][1] + 60, rot: 0, elev: 0, size: { w: 84, d: 36, h: 32 } });
    const back = decodeShare(encodeShare(p, 'Mine'), defaultProject());
    if (!back || back === 'old') throw new Error('unreadable');
    const got = back.project.catalog;
    expect(got.find((o) => o.id === sofa.id)?.look?.model).toBe(sofa.look!.model);
    expect(got.find((o) => o.id === 'mine')).toBeTruthy();
    expect(got.find((o) => o.id === 'mine')!.look).toBeUndefined();
  });
});

describe('opening a download', () => {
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
