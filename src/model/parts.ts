import type { Opening, Room, Slot, SurfaceSlot } from './types';

/** What can be selected in a room: one slot, all of its walls together, or a door or window. */

export const WALLS = 'walls';

export const isWall = (s: Slot): s is SurfaceSlot => s.kind === 'surface' && s.surface !== 'floor' && s.surface !== 'ceiling';
export const wallSlots = (room: Room) => room.slots.filter(isWall);

export const slotsFor = (room: Room, id: string | null): Slot[] => (id === WALLS ? wallSlots(room) : room.slots.filter((s) => s.id === id));
export const openingFor = (room: Room, id: string | null) => room.openings.find((o) => o.id === id);

export const OPENING_NAMES: Record<Opening['kind'], string> = { door: 'Door', window: 'Window', cased: 'Open doorway' };

/** Older projects named walls by compass direction, which only means something on the floor plan. */
export const slotLabel = (s: Slot) => (isWall(s) && /^(north|east|south|west) wall$/i.test(s.label) ? 'Wall' : s.label);

export function partLabel(room: Room, id: string | null): string {
  if (id === WALLS) return 'Walls';
  const o = openingFor(room, id), s = slotsFor(room, id)[0];
  return o ? OPENING_NAMES[o.kind] : s ? slotLabel(s) : '';
}
