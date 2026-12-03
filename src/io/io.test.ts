import { withCombo } from '../model/budget';
import { describe, expect, it } from 'vitest';
import { compressToEncodedURIComponent } from 'lz-string';
import { defaultProject, plannedLook, SEED_OPTIONS } from '../data/defaultProject';
import { houseAt } from './carry';
import { findPeriod } from '../textures/photo';
import { parseImport, planImport } from './importer';
import { parseProject } from './schema';
import { decodeShare, encodeShare } from './share';
import { parseSpecs, slugToText } from './specs';
import { draftFromUrl, productKey } from './urls';

describe('reading specifications', () => {
  it('reads labelled sizes on the same or next line', () => {
    expect(parseSpecs('Product Depth (in.)\n18.5 in\nProduct Height (in.)\n34 in\nProduct Width (in.)\n30 in\nSink Width (in.)\n17 in')).toMatchObject({ width: 30, height: 34, depth: 18.5 });
    expect(parseSpecs('Width: 23-1/2 in.\nHeight: 2 ft')).toMatchObject({ width: 23.5, height: 24 });
  });
  it('reads lettered sizes, price, model and coverage', () => {
    expect(parseSpecs('60 in. W x 96 in. H x 42 in. D')).toMatchObject({ width: 60, height: 96, depth: 42 });
    expect(parseSpecs('$1,234.50\nModel # TYVS-30WD\nCoverage Area (sq. ft.): 17.7')).toMatchObject({ price: 1234.5, model: 'TYVS-30WD', sqFtPerUnit: 17.7 });
    expect(parseSpecs('12 in. x 24 in. tile, 19.1 sq. ft. / case')).toMatchObject({ width: 12, height: 24, sqFtPerUnit: 19.1 });
  });
  it('untangles numbers in web addresses', () => {
    expect(slugToText('Decor-6-88-in-1-Light')).toContain('6.88 in');
    expect(slugToText('NTQ-56-60-in-W-x-58-in-H')).toContain('60 in W x 58 in H');
  });
});

describe('product links', () => {
  it('builds a draft from the address alone', () => {
    const d = draftFromUrl('https://www.homedepot.com/p/FROM-PLAIN-TO-BEAUTIFUL-IN-HOURS-Aloha-60-in-W-x-96-in-H-x-42-in-D-3-Piece-Glue-Up-PVC-Tub-Surrounds-Wall-Panels-in-Gloss-White-133-WHITE-ALOHA-KIT/343650466')!;
    expect(d).toMatchObject({ store: 'Home Depot', category: 'Tub surround', sizeIn: { w: 60, h: 96 }, depthIn: 42, needsDetails: true });
  });
  it('picks up sizes and colors mentioned in passing', () => {
    expect(draftFromUrl('https://www.homedepot.com/p/Brand-36-in-Single-Sink-Walnut-Bath-Vanity-with-White-Quartz-Top/312345678')).toMatchObject({ category: 'Vanity', sizeIn: { w: 36, h: 34 }, swatch: 'hsl(24, 34%, 32%)' });
    expect(draftFromUrl('https://www.flooranddecor.com/porcelain-tile/jade-green-porcelain-tile-12-x-12-100999999.html')).toMatchObject({ sizeIn: { w: 12, h: 12 }, swatch: 'hsl(158, 42%, 36%)' });
  });
  it('handles addresses with only a number, and refuses anything that is not a web link', () => {
    expect(draftFromUrl('https://www.homedepot.com/p/327715772')).toMatchObject({ name: 'Home Depot item 327715772' });
    expect(draftFromUrl('javascript:alert(1)')).toBeNull();
  });
  it('recognizes the same product under different addresses', () => {
    expect(productKey('https://homedepot.com/p/Some-Name/204893652?src=x')).toBe(productKey('https://www.homedepot.com/p/204893652'));
  });
});

describe('import', () => {
  const { catalog } = defaultProject();
  it('tells the formats apart', () => {
    expect(parseImport('https://a.com/p/one-two-three-123456\nhttps://a.com/p/one-two-three-123456\nhttps://b.com/x').kind).toBe('urls');
    expect(parseImport('name,price,category\nFoo,12,Floor').kind).toBe('csv');
    expect(parseImport('[{"name":"Foo","price":12}]').kind).toBe('json');
    expect(parseImport('Product Width (in.) 30 in').kind).toBe('specs');
    expect(parseImport('{"wd":1,"title":"Round mirror 24 in.","price":"77.87","url":"https://homedepot.com/p/x/332066576"}').kind).toBe('capture');
  });
  it('drops repeated links', () => {
    expect(parseImport('https://a.com/p/one-two-three-123456\nhttps://a.com/p/one-two-three-123456?x=1').drafts).toHaveLength(1);
  });
  it('reads CSV with sizes, money and hex colors', () => {
    const { drafts, errors } = parseImport('Name,Price,Category,Width,Height,Color,Link\n"Tile, white","$1,059.99",Floor,24,12,#ffffff,javascript:alert(1)\n,,,,,,');
    expect(errors).toHaveLength(0);
    expect(drafts[0]).toMatchObject({ name: 'Tile, white', price: 1059.99, sizeIn: { w: 24, h: 12 }, swatch: 'hsl(0, 0%, 100%)' });
    expect(drafts[0].url).toBeUndefined();
  });
  it('merges by model number without erasing what is there', () => {
    const [p] = planImport(catalog, parseImport('model,price\nhode36cgv,449').drafts);
    expect(p.match?.id).toBe('vanity-cargrove-36');
    expect(p.result).toMatchObject({ price: 449, name: 'Cargrove 36 in. single oak vanity, composite top', sizeIn: { w: 36, h: 34.5 } });
  });
  it('merges by link, and a bare link never overwrites real details', () => {
    const [p] = planImport(catalog, parseImport('https://www.homedepot.com/p/333097106').drafts);
    expect(p.match?.id).toBe('vanity-cargrove-36');
    expect(p.changed).toEqual([]);
    expect(p.result.needsDetails).toBeUndefined();
  });
  it('fills in size, price and picture from a captured page', () => {
    const { drafts } = parseImport(JSON.stringify({
      wd: 1, url: 'https://www.homedepot.com/p/327715772', title: 'Lifeproof Morrison Limestone vinyl tile flooring', model: 'SI258705L', price: 60.1,
      image: 'https://images.example.com/a.jpg', specs: 'Product Length (in.) 23.8 in\nProduct Width (in.) 11.9 in\nCoverage Area (sq. ft./case) 17.7',
    }));
    expect(drafts[0]).toMatchObject({ category: 'Floor', price: 60.1, sizeIn: { w: 23.8, h: 11.9 }, sqFtPerUnit: 17.7, imageUrl: 'https://images.example.com/a.jpg' });
    expect(planImport(catalog, drafts)[0].match?.id).toBe('floor-morrison-limestone');
  });
  it('never replaces a real size or color with one guessed from a captured name', () => {
    const { drafts } = parseImport('{"wd":1,"title":"Cargrove 36 in. white vanity","model":"HODE36CGV","price":450}');
    const [p] = planImport(catalog, drafts);
    expect(p.result).toMatchObject({ price: 450, sizeIn: { w: 36, h: 34.5 }, swatch: p.match!.swatch });
  });
  it('reports broken input instead of guessing', () => {
    expect(parseImport('[{"name":').errors).toHaveLength(1);
    expect(parseImport('hello there').errors).toHaveLength(1);
    expect(parseImport('[{"price":-4,"name":"x"}]').errors).toHaveLength(1);
  });
});

describe('saving and sharing', () => {
  it('accepts its own project back unchanged', () => {
    const p = defaultProject();
    expect(parseProject(JSON.parse(JSON.stringify(p)))).toEqual(JSON.parse(JSON.stringify(p)));
  });
  it('carries a project over from the version before 3D', () => {
    const surface = (id: string, category: string, where: string, optionId: string | null, more = {}) => ({ id, label: category, category, kind: 'surface', surface: where, optionId, ...more });
    const old = {
      version: 1, catalog: [...SEED_OPTIONS, { ...SEED_OPTIONS[0], id: 'mine', name: 'My floor' }], sets: [], combos: [], settings: { ...defaultProject().settings, budget: 12345 }, qtyOverrides: {},
      rooms: [{
        id: 'hall-bath', name: 'Blue bath', type: 'bath', w: 110, d: 64, ceiling: { low: 96, high: 96, rise: 'flat' }, openings: [], budget: 900,
        slots: [
          surface('floor', 'Floor', 'floor', 'mine', { layout: 'half' }), ...['N', 'E', 'S', 'W'].map((w) => surface(w, 'Wall paint', w, 'paint-reef-green')),
          { id: 'toilet', label: 'Toilet', category: 'Toilet', kind: 'object', optionId: 'toilet-cadet3', x: 40, y: 0, rot: 0, elev: 0, size: { w: 18, d: 28, h: 30 } },
          { id: 'install', label: 'Surround install', category: 'Surround install', kind: 'item', optionId: 'install-allowance' },
        ],
      }],
    };
    const p = parseProject(JSON.parse(JSON.stringify(old))), r = p.rooms.find((x) => x.id === 'hall-bath')!;
    expect(p.version).toBe(2);
    expect(p.settings.budget).toBe(12345);
    expect(r).toMatchObject({ name: 'Blue bath', budget: 900, cover: { floor: { optionId: 'mine', layout: 'half' }, walls: { optionId: 'paint-reef-green' } }, extras: [{ optionId: 'install-allowance' }] });
    expect(p.things.find((t) => t.id === 'hall-toilet')!.optionId).toBe('toilet-cadet3');
  });
  describe('a house from the first measurements', () => {
    // Houses saved then had the planned products in the primary bath, and keep them.
    const planned = () => withCombo(defaultProject(), plannedLook());
    const before = () => { const { plan: _, ...p } = { ...defaultProject(), ...houseAt(1) }; return p; };
    const raw = (p: object) => parseProject(JSON.parse(JSON.stringify(p)));
    const blank = (p: ReturnType<typeof defaultProject>) => ({ walls: p.walls, openings: p.openings, rooms: p.rooms, low: p.low, roof: p.roof });
    const byId = (l: { id: string }[]) => [...l].sort((a, b) => (a.id < b.id ? -1 : 1));
    it('becomes the new one when nothing was changed', () => {
      const p = raw(before()), now = planned();
      expect(p.plan).toBe(now.plan);
      expect(blank(p)).toEqual(blank(now));
      expect(byId(p.things)).toEqual(byId(now.things));
    });
    it('keeps products, finishes and things that were added, moved or taken out', () => {
      const old = before(), at = (id: string) => old.things.find((t) => t.id === id)!, n = old.openings.find((o) => o.id === 'high-6')!;
      at('fridge').optionId = 'my-fridge'; at('hood').optionId = 'my-hood'; at('base-2').topId = 'my-top'; at('entry-cabinet').x += 12; n.optionId = 'my-window';
      old.things = old.things.filter((t) => t.id !== 'upper-3' && t.id !== 'hall-mirror');
      old.things.push({ id: 'my-sofa', category: 'Sofa', optionId: null, x: 100, y: 183, rot: 0, elev: 0, size: { w: 84, d: 36, h: 32 } });
      old.rooms.find((r) => r.id === 'living')!.cover = { 'front-': { optionId: 'my-paint' } };
      const p = raw(old), now = planned(), get = (id: string, q = p) => q.things.find((t) => t.id === id);
      expect(get('fridge')).toEqual({ ...get('fridge', now), optionId: 'my-fridge' });
      expect(get('base-2')!.topId).toBe('my-top');
      expect(get('entry-cabinet')!.x).toBe(get('entry-cabinet', now)!.x + 12);
      // Their hood stays, so the microwave doesn't go on top of it.
      expect([get('hood')!.optionId, get('microwave')]).toEqual(['my-hood', undefined]);
      expect([get('upper-3'), get('upper-corner'), get('hall-mirror')]).toEqual([undefined, undefined, undefined]);
      expect(get('my-sofa')!.y).toBe(184.75);
      expect(p.openings.find((o) => o.id === 'high-6')).toMatchObject({ wall: 'front-block', optionId: 'my-window' });
      expect(Object.keys(p.rooms.find((r) => r.id === 'living')!.cover)).toEqual(['front-stucco-', 'front-', 'front-block-']);
    });
    it('leaves walls where someone moved them', () => {
      const old = before(), w = old.walls.find((x) => x.id === 'closet-1')!;
      w.a[0] += 6; w.b[0] += 6;
      const p = raw(old);
      expect(p.walls.find((x) => x.id === 'closet-1')).toEqual(w);
      expect(p.walls.filter((x) => x.id.startsWith('front')).map((x) => x.id)).toEqual(['front-stucco', 'front', 'front-block']);
      for (const o of p.openings) expect(p.walls.some((x) => x.id === o.wall), o.id).toBe(true);
    });
    it('keeps what was changed since the second measurements', () => {
      const old = { ...defaultProject(), ...houseAt(2), plan: 2 }, now = planned(), get = (id: string, q: typeof now) => q.things.find((t) => t.id === id);
      const same = raw(old);
      expect(blank(same)).toEqual(blank(now));
      expect(byId(same.things)).toEqual(byId(now.things));
      get('hall-tub', old)!.optionId = 'my-tub';
      old.things.push({ id: 'my-shelf', category: 'Bookcase', optionId: null, x: 310, y: 71, rot: 0, elev: 0, size: { w: 12, d: 8, h: 40 } });
      old.rooms.find((r) => r.id === 'living')!.cover = { 'front-': { optionId: 'my-paint' } };
      const extra = { id: 'my-wall', a: [20, 200], b: [80, 200], t: 5.5 } as (typeof old.walls)[number];
      old.walls.push(extra);
      const p = raw(old);
      expect(get('hall-tub', p)).toEqual({ ...get('hall-tub', now), optionId: 'my-tub' });
      expect(get('my-shelf', p)!.y).toBe(76.25);
      expect(get('hall-skylight', p)).toBeTruthy();
      expect(p.walls).toEqual([...now.walls, extra]);
      expect(p.rooms.find((r) => r.id === 'living')!.cover).toEqual({ 'front-': { optionId: 'my-paint' } });
      // The bathroom stays as it is when someone has moved its walls.
      old.walls.find((w) => w.id === 'bath-2')!.t = 6;
      expect(raw(old).walls).toEqual(old.walls);
    });
    it('still opens links that were made then', () => {
      const code = compressToEncodedURIComponent(JSON.stringify({ v: 2, n: 'Then', h: { things: { c: { fridge: { optionId: 'x' } } } }, o: [] })), back = decodeShare(code, defaultProject());
      if (!back || back === 'old') throw new Error('unreadable');
      expect(back.project.walls).toEqual(planned().walls);
      expect(back.project.things.find((t) => t.id === 'fridge')!.optionId).toBe('x');
      const next = decodeShare(compressToEncodedURIComponent(JSON.stringify({ v: 2, p: 2, n: 'Later', h: { things: { x: ['hall-mirror'] } }, o: [] })), defaultProject());
      if (!next || next === 'old') throw new Error('unreadable');
      expect(byId(next.project.things)).toEqual(byId(planned().things.filter((t) => t.id !== 'hall-mirror' && t.id !== 'hall-wide-mirror')));
    });
    it('brings doors and fixtures from the third measurements up to date', () => {
      const old = { ...defaultProject(), ...houseAt(3), plan: 3 }, now = planned(), door = old.openings.find((o) => o.id === 'linen-door')!;
      expect(blank(raw(old))).toEqual(blank(now));
      expect(byId(raw(old).things)).toEqual(byId(now.things));
      door.optionId = 'my-door';
      expect(raw(old).openings.find((o) => o.id === 'linen-door')).toMatchObject({ kind: 'door', hinge: 'hi', w: 18, optionId: 'my-door' });
    });
    it('shows what is there now where the planned products were taken out', () => {
      const old = { ...defaultProject(), ...houseAt(4), plan: 4 };
      expect(byId(raw(old).things)).toEqual(byId(planned().things));
      for (const t of old.things) t.optionId = null;
      old.rooms.find((r) => r.id === 'primary-bath')!.cover = {};
      const p = raw(old), now = defaultProject();
      expect(byId(p.things)).toEqual(byId(now.things));
      expect(p.rooms.find((r) => r.id === 'primary-bath')!.cover).toEqual({});
    });
    it('adds the cooler to a house saved before it was drawn, and keeps what was changed', () => {
      const old = { ...defaultProject(), ...houseAt(5), plan: 5 }, now = defaultProject();
      old.things.find((t) => t.id === 'fridge')!.x += 6;
      const p = raw(old);
      expect(byId(p.things)).toEqual(byId(now.things.map((t) => (t.id === 'fridge' ? { ...t, x: t.x + 6 } : t))));
      expect(p.things.find((t) => t.id === 'living-cooler')).toMatchObject({ size: { w: 22, h: 15 }, rot: 270 });
    });
    it('turns the light in the primary bath into a heat lamp, unless a product was picked for it', () => {
      const old = { ...defaultProject(), ...houseAt(6), plan: 6 }, light = (q: typeof old) => raw(q).things.find((t) => t.id === 'primary-light')!;
      expect(light(old)).toEqual(defaultProject().things.find((t) => t.id === 'primary-light'));
      old.things.find((t) => t.id === 'primary-light')!.optionId = 'my-light';
      expect(light(old)).toMatchObject({ category: 'Ceiling light', optionId: 'my-light', size: { w: 8, d: 8, h: 1.5 } });
    });
    it('cuts the low front windows out of the big ones, and adds switches, outlets and vents', () => {
      const fresh = () => ({ ...defaultProject(), ...houseAt(7), plan: 7 }), now = defaultProject(), low = (q: typeof now) => q.openings.filter((o) => o.id.startsWith('front-low')).length;
      const old = fresh();
      old.openings.find((o) => o.id === 'front-window-1')!.optionId = 'my-window';
      const p = raw(old);
      expect(p.openings).toEqual(now.openings.map((o) => (o.id === 'front-window-1' ? { ...o, optionId: 'my-window' } : o)));
      expect(byId(p.things)).toEqual(byId(now.things));
      // One that was made smaller stays that way.
      const own = fresh();
      own.openings.find((o) => o.id === 'front-window-1')!.h = 50;
      expect(low(raw(own))).toBe(1);
    });
  });
  it('shares the whole house, including products of your own but not your photos', () => {
    const p = defaultProject();
    p.catalog.push({ ...SEED_OPTIONS[0], id: 'mine', name: 'My floor', textureId: 'private-photo', status: 'considering' });
    p.rooms.find((r) => r.id === 'living')!.cover.floor = { optionId: 'mine' };
    p.things.find((t) => t.id === 'primary-vanity')!.x += 3;
    p.things = p.things.filter((t) => t.id !== 'hall-mirror');
    const back = decodeShare(encodeShare(p, 'Option B'), defaultProject());
    if (!back || back === 'old') throw new Error('unreadable');
    expect(back.name).toBe('Option B');
    expect(back.project.rooms).toEqual(p.rooms);
    expect(back.project.things).toEqual(p.things);
    expect(back.project.walls).toEqual(p.walls);
    const mine = back.project.catalog.find((o) => o.id === 'mine')!;
    expect(mine.name).toBe('My floor');
    expect(mine.textureId).toBeUndefined();
  });
  it('keeps the link short enough to text and shrugs off junk', () => {
    const p = defaultProject();
    expect(encodeShare(p, 'x').length).toBeLessThan(200);
    expect(decodeShare('not-a-real-code', p)).toBeNull();
  });
});

it('finds the repeat in a striped pattern', () => {
  const N = 200;
  const g = Float32Array.from({ length: N * N }, (_, i) => ((i % N) % 50 < 20 ? 200 : 60));
  expect(findPeriod(g, N, N)).toBeCloseTo(0.25, 2);
  expect(findPeriod(new Float32Array(N * N).fill(90), N, N)).toBeNull();
});
