import { describe, expect, it } from 'vitest';
import { defaultProject, withRemodel } from '../data/defaultProject';
import { PRESETS } from '../data/presets';
import { parseProject } from '../io/schema';
import { tileCell } from '../textures/pattern';
import { makeLookup } from './budget';
import { blockedBy } from './place';
import { PARTS, presetOf, wears, withPreset } from './presets';
import { formatIn } from './structure';

const house = () => withRemodel(defaultProject());

describe('whole-house presets', () => {
  it('has ten, each picking a real finish of the right kind for every part', () => {
    const lookup = makeLookup([]);
    expect(PRESETS).toHaveLength(10);
    expect(new Set(PRESETS.map((p) => p.name)).size).toBe(10);
    for (const p of PRESETS) {
      expect(Object.keys(p.picks).sort(), p.name).toEqual([...PARTS].sort());
      for (const [part, id] of Object.entries(p.picks)) {
        const o = lookup(id);
        expect(o, `${p.name}: ${id}`).toBeDefined();
        const want = part === 'Bath floor' ? 'Floor' : part;
        expect(o!.category, `${p.name}: ${part}`).toBe(want);
      }
    }
  });

  it('puts every pick on the house, and the house then wears it', () => {
    for (const preset of PRESETS) {
      const { project, kept } = withPreset(house(), preset.picks);
      expect(kept, preset.name).toEqual([]);
      expect(wears(project, preset.picks), preset.name).toBe(true);
      const lookup = makeLookup(project.catalog);
      for (const t of project.things) expect(blockedBy(project, t, lookup), `${preset.name}: ${t.id}`).toBeUndefined();
    }
  });

  it('gives baths their own floor and leaves the front door alone', () => {
    const p = house(), picks = PRESETS[1].picks, { project } = withPreset(p, picks);
    const room = (id: string) => project.rooms.find((r) => r.id === id)!;
    expect(room('hall-bath').cover.floor.optionId).toBe(picks['Bath floor']);
    expect(room('living').cover.floor.optionId).toBe(picks.Floor);
    expect(room('kitchen').cover.walls.optionId).toBe(picks['Wall paint']);
    expect(project.openings.find((o) => o.id === 'front-door')!.optionId).toBe(p.openings.find((o) => o.id === 'front-door')!.optionId);
    expect(project.openings.find((o) => o.id === 'bedroom-2-door')!.optionId).toBe(picks['Interior door']);
    // The vanities keep their own tops.
    expect(project.things.find((t) => t.id === 'hall-vanity')!.topId).toBe(p.things.find((t) => t.id === 'hall-vanity')!.topId);
    expect(project.things.find((t) => t.id === 'counter-over-wall')!.topId).toBe(picks.Countertop);
  });

  it('saves what the house has now, so an edited one comes back the same', () => {
    const { project } = withPreset(house(), PRESETS[4].picks);
    const edited = { ...project, things: project.things.map((t) => (t.category === 'Cabinets' ? { ...t, optionId: 'sample-base-cabinets-sage-base-cabinets' } : t)) };
    const picks = presetOf(edited);
    expect(picks.Cabinets).toBe('sample-base-cabinets-sage-base-cabinets');
    expect(wears(edited, PRESETS[4].picks)).toBe(false);
    const saved = parseProject(JSON.parse(JSON.stringify({ ...edited, presets: [{ id: 'mine', name: 'Coastal, sage', savedAt: '2026-12-08', picks }] })));
    const again = withPreset(withPreset(house(), PRESETS[0].picks).project, saved.presets![0].picks).project;
    expect(presetOf(again)).toEqual(picks);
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
