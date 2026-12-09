import { describe, expect, it } from 'vitest';
import { defaultProject, withRemodel } from '../data/defaultProject';
import { PRESETS } from '../data/presets';
import { parseProject } from '../io/schema';
import { tileCell } from '../textures/pattern';
import { makeLookup } from './budget';
import { categoryDef } from './categories';
import { fitIssues } from './place';
import { isFurnishing, lookOf, wears, withLook } from './presets';
import { faces, formatIn, roomAt } from './structure';

const house = () => withRemodel(defaultProject());
const academia = () => { const p = house(); return { p, look: PRESETS[0].look(p) }; };

describe('whole-house presets', () => {
  it('starts with dark academia alone, every product real and of a kind that fits where it goes', () => {
    const { look } = academia(), lookup = makeLookup([]);
    expect(PRESETS.map((x) => x.name)).toEqual(['Dark academia']);
    const kind = (id: string | null | undefined) => (id ? lookup(id)?.category : undefined);
    for (const [room, r] of Object.entries(look.rooms)) {
      expect(kind(r.cover.floor.optionId), room).toBe('Floor');
      expect(['Wall paint', 'Accent wallpaper'], room).toContain(kind(r.cover.walls.optionId));
      expect(kind(r.cover.ceiling.optionId), room).toBe('Ceiling');
      if (r.trimId) expect(kind(r.trimId), room).toBe('Baseboard & trim');
      for (const [face, c] of Object.entries(r.cover)) if (c.area) expect(['Wainscoting', 'Wall tile'], `${room} ${face}`).toContain(kind(c.optionId));
    }
    for (const t of look.furnish) {
      expect(lookup(t.optionId), t.id).toBeDefined();
      expect(isFurnishing(t), t.id).toBe(true);
      expect(lookup(t.optionId)!.category, t.id).toBe(t.category);
    }
    for (const [id, t] of Object.entries(look.things)) {
      if (t.optionId) expect(lookup(t.optionId), id).toBeDefined();
      if (t.topId) expect(kind(t.topId), id).toBe(id.endsWith('surround') ? 'Wall tile' : 'Countertop');
    }
    for (const [id, d] of Object.entries(look.doors)) if (d.optionId) expect(['Interior door', 'Closet door'], id).toContain(kind(d.optionId));
  });

  it('styles every room, fixture and door inside, and furnishes the house with nothing in the way', () => {
    const { p, look } = academia(), { project, kept } = withLook(p, look), lookup = makeLookup(project.catalog);
    expect(kept).toEqual([]);
    expect(wears(project, look)).toBe(true);
    for (const r of project.rooms.filter((x) => x.shape.length && !x.sky)) for (const part of ['floor', 'walls', 'ceiling']) expect(r.cover[part]?.optionId, `${r.id} ${part}`).toBeTruthy();
    // The paper behind the bed is on a wall the room has.
    expect(faces(project).some((f) => f.room === 'primary-bedroom' && f.id === 'patio-side-')).toBe(true);
    const styled = ['Cabinets', 'Cupboards', 'Tall cabinet', 'Vanity', 'Sink faucet', 'Kitchen faucet', 'Kitchen sink', 'Tub/shower trim', 'Towel bar', 'Toilet paper holder', 'Sconces', 'Ceiling light', 'Ceiling fan', 'Wall shelf', 'Hanging shelf'];
    for (const t of project.things) if (styled.includes(t.category)) expect(t.optionId, t.id).toBeTruthy();
    for (const o of project.openings) if (look.doors[o.id] && (o.kind === 'door' || o.kind === 'closet')) expect(o.optionId, o.id).toBeTruthy();
    expect(project.openings.find((o) => o.id === 'front-door')!.optionId).toBe(p.openings.find((o) => o.id === 'front-door')!.optionId);
    // The hall bath is 58.5 in. across by laser, too little for 15 in. on both sides of its toilet beside the vanity.
    expect(fitIssues(project, project.things, lookup).map((i) => i.id)).toEqual(['hall-toilet']);
    // Every piece stands in a room of the house.
    for (const t of project.things.filter(isFurnishing)) expect(roomAt(project.rooms.filter((r) => !r.sky), t.x, t.y), t.id).toBeDefined();
    expect(project.things.filter((t) => t.category === 'Bookcase')).toHaveLength(4);
  });

  it('lights rooms from what the light falls on, warm where people rest, with no ceiling lights in the bedrooms and no checkerboard floors', () => {
    const { p, look } = academia(), { project } = withLook(p, look), lookup = makeLookup(project.catalog);
    for (const id of ['primary-bedroom-light', 'bedroom-2-light', 'bedroom-3-light']) expect(lookup(project.things.find((t) => t.id === id)!.optionId)?.isNone, id).toBe(true);
    const lit = project.things.filter((t) => ['Strip light', 'Picture light', 'Uplight'].includes(t.category));
    expect(lit.length).toBeGreaterThanOrEqual(14);
    // The cove in the hall bath is colored light, for the sky.
    for (const t of [...lit, ...project.things.filter((x) => ['Floor lamp', 'Table lamp'].includes(x.category))].filter((x) => lookup(x.optionId)?.form !== 'cove')) {
      const k = lookup(t.optionId)!.kelvin!;
      expect(k, t.id).toBeGreaterThanOrEqual(2700);
      expect(k, t.id).toBeLessThanOrEqual(3000);
    }
    for (const r of Object.values(look.rooms)) expect(lookup(r.cover.floor.optionId)?.gen?.kind).not.toBe('checker');
    // No marble anywhere.
    const used = [...Object.values(look.rooms).flatMap((r) => Object.values(r.cover).flatMap((c) => [c.optionId, c.altOptionId])), ...project.things.flatMap((t) => [t.optionId, t.topId])];
    for (const id of used) expect(lookup(id)?.gen?.kind, id ?? '').not.toBe('marble');
    expect(project.things.find((t) => t.id === 'hall-surround')!.topId).toBe(look.things['hall-surround'].topId);
  });

  it('takes away the furniture of the look before, but not the shelves of the kitchen', () => {
    const { p, look } = academia(), styled = withLook(p, look).project;
    const bare = withLook(styled, { ...lookOf(p), furnish: [] }).project;
    expect(bare.things.filter(isFurnishing)).toEqual([]);
    expect(bare.things.filter((t) => t.category === 'Wall shelf').length).toBe(p.things.filter((t) => t.category === 'Wall shelf').length);
    expect(categoryDef('Wall shelf').group).toBe('Furniture');
  });

  it('saves what the house has now, so an edited one comes back the same', () => {
    const { p, look } = academia(), styled = withLook(p, look).project;
    const edited = { ...styled, things: styled.things.filter((t) => t.id !== 'da-trunk').map((t) => (t.category === 'Cabinets' ? { ...t, optionId: 'sample-base-cabinets-sage-base-cabinets' } : t)) };
    const mine = lookOf(edited);
    expect(wears(edited, look)).toBe(false);
    const saved = parseProject(JSON.parse(JSON.stringify({ ...edited, presets: [{ id: 'mine', name: 'Dark academia, sage', savedAt: '2026-12-08', look: mine }, { id: 'old', name: 'From before', savedAt: '2026-12-01', picks: { Floor: null } }] })));
    expect(saved.presets!.map((x) => x.id)).toEqual(['mine']);
    const again = withLook(house(), saved.presets![0].look).project;
    expect(wears(again, mine)).toBe(true);
    expect(again.things.some((t) => t.id === 'da-trunk')).toBe(false);
  });
});

describe('sizes and planks', () => {
  it('shows sizes in inches only', () => {
    expect([formatIn(42), formatIn(150.26), formatIn(6.5)]).toEqual(['42"', '150.5"', '6.5"']);
  });

  it('steps plank ends over by 30 percent', () => {
    const c = tileCell({ w: 48, h: 7 }, 'half', false, 0.3);
    expect(c.tiles.map((t) => [t.x, t.y])).toEqual([[0, 0], [-48 * 0.3, 7], [48 * 0.7, 7]]);
  });
});
