import { categoryDef } from '../model/categories';
import { faces, isFlat } from '../model/structure';
import { makeLookup } from '../model/budget';
import { roomOf } from '../model/things';
import { carry, houseAt } from './carry';
import type { Cover, House, Layout, Option, Room } from '../model/types';

/** Carries a project from the flat, one-room-at-a-time version into the house. Choices come along; positions and sizes now come from the house itself. */

interface OldSlot { kind: string; category: string; optionId: string | null; surface?: string; layout?: Layout; turned?: boolean; altOptionId?: string; qty?: number }
export interface OldRoom { id: string; name: string; type: Room['type']; slots: OldSlot[]; budget?: number; notes?: string }

/** Which way the old walls faced, as the sign of the side you see from inside. */
const FACING: Record<string, { flat: boolean; side: '-' | '+' }> = { N: { flat: true, side: '+' }, S: { flat: true, side: '-' }, W: { flat: false, side: '+' }, E: { flat: false, side: '-' } };

export function fromOld(rooms: OldRoom[], catalog: Option[]): House {
  // Those rooms were laid out for what was planned then.
  const house = houseAt(4), lookup = makeLookup(catalog);
  for (const old of rooms) {
    let room = house.rooms.find((r) => r.id === old.id);
    // Rooms people added themselves had no place in the real house, so they keep their products and budget without one.
    if (!room) house.rooms.push(room = { id: old.id, name: old.name, type: old.type, now: 'concrete', shape: [], cover: {}, extras: [] });
    room.name = old.name;
    room.cover = {};
    room.extras = [];
    if (old.budget === undefined) delete room.budget; else room.budget = old.budget;
    if (old.notes) room.notes = old.notes;
    const things = house.things.filter((t) => roomOf(house, t, lookup) === room.id), taken = new Set<string>();
    for (const t of things) t.optionId = null;
    const extra = (s: OldSlot) => { if (s.optionId) room.extras.push({ optionId: s.optionId, ...(s.qty === undefined ? {} : { qty: s.qty }) }); };
    const cover = (s: OldSlot): Cover => ({ optionId: s.optionId, ...(s.layout ? { layout: s.layout } : {}), ...(s.turned ? { turned: true } : {}), ...(s.altOptionId ? { altOptionId: s.altOptionId } : {}) });
    const walls = old.slots.filter((s) => s.kind === 'surface' && FACING[s.surface ?? '']);
    if (walls.some((s) => s.optionId)) {
      if (walls.every((s) => JSON.stringify(cover(s)) === JSON.stringify(cover(walls[0])))) room.cover.walls = cover(walls[0]);
      else for (const s of walls) {
        if (!s.optionId) continue;
        const f = FACING[s.surface!];
        for (const face of faces(house)) if (face.room === room.id && face.side === f.side && isFlat(face.wall) === f.flat) room.cover[face.id] = cover(s);
      }
    }
    for (const s of old.slots) {
      if (s.kind === 'surface') {
        if (s.optionId && (s.surface === 'floor' || s.surface === 'ceiling')) room.cover[s.surface] = cover(s);
        continue;
      }
      if (!s.optionId) continue;
      const def = categoryDef(s.category), option = lookup(s.optionId);
      if (def.kind === 'trim') { room.trimId = s.optionId; continue; }
      if (def.kind === 'top') { for (const t of things) if (categoryDef(t.category).shape === 'cabinetBase') t.topId = s.optionId; continue; }
      const on = things.find((t) => !taken.has(t.id) && (t.category === s.category || (t.category === 'Wall area' && s.kind === 'zone' && option?.category === 'Accent wallpaper')));
      if (!on) { if (!option?.isNone) extra(s); continue; }
      taken.add(on.id);
      on.optionId = s.optionId;
      if (s.qty !== undefined) on.qty = s.qty;
    }
  }
  return carry(house, [], 4).house;
}
