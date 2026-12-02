import type { ReactNode } from 'react';
import { wallLength, type Lookup } from '../model/geometry';
import { slotLabel } from '../model/parts';
import type { ObjectSlot, Option, Room, Slot, SurfaceSlot, Textures, ZoneSlot } from '../model/types';
import { covering } from './Covering';
import { EXISTING, GHOST, type Look } from './shapes';

export const UNDECIDED_WALL = 'hsl(150, 6%, 91%)';
export const UNDECIDED_FLOOR = 'hsl(150, 5%, 82%)';
/** Text outside the walls. The fallback is for pictures saved to a file, which have a white background. */
export const MUTED = 'var(--ink-2, hsl(165, 12%, 34%))';

export const slotText = (slot: Slot, opt: Option | undefined, label = slotLabel(slot)) =>
  `${label}: ${opt ? opt.name : slot.resolution === 'keep' ? 'keep existing' : slot.resolution === 'none' ? 'not needed' : 'not chosen yet'}`;

/** Fill for a floor, wall, ceiling or zone, falling back to a neutral when nothing is chosen. */
export function surfaceFill(
  id: string, slot: SurfaceSlot | ZoneSlot | undefined, lookup: Lookup, textures: Textures, fallback: string, at?: { x: number; y: number },
): { defs: ReactNode; fill: string } {
  const option = lookup(slot?.optionId);
  if (!slot || !option || option.isNone) return { defs: null, fill: fallback };
  const layout = slot.layout ?? (option.category === 'Floor' ? 'half' : 'grid');
  return covering({
    id, option, textures, turned: slot.turned, layout: option.checker ? 'grid' : layout,
    alt: slot.kind === 'surface' ? lookup(slot.altOptionId) : undefined, ...at,
  });
}

/** Colors for a fixture: the product's own, plain white for "keep", gray until something is chosen. */
export function objectLook(id: string, slot: ObjectSlot, room: Room, lookup: Lookup, textures: Textures): { defs: ReactNode; look: Look } {
  const option = lookup(slot.optionId);
  const top = lookup(room.slots.find((s) => s.category === 'Countertop')?.optionId);
  if (!option) return { defs: null, look: { color: slot.resolution === 'keep' ? EXISTING : GHOST, face: slot.resolution === 'keep' ? EXISTING : GHOST, ghost: slot.resolution !== 'keep' } };
  const { defs, fill } = covering({ id, option, textures });
  return { defs, look: { color: option.swatch, face: fill, top: top?.swatch } };
}

/** SVG ids can't hold the characters React puts in generated ids. */
export const safeId = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '');

export const openingRoomRect = (room: Room, o: { wall: string; x: number; w: number }, t: number) => {
  const len = wallLength(room, o.wall as 'N');
  switch (o.wall) {
    case 'N': return { x: o.x, y: -t, w: o.w, h: t };
    case 'E': return { x: room.w, y: o.x, w: t, h: o.w };
    case 'S': return { x: len - o.x - o.w, y: room.d, w: o.w, h: t };
    default: return { x: -t, y: len - o.x - o.w, w: t, h: o.w };
  }
};
