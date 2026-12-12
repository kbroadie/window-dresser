import { SAMPLES } from '../data/samples';
import type { Cover, Lookup, Option, Room } from './types';

const samples = new Map(SAMPLES.map((o) => [o.id, o]));

/** Finds a product by id, among yours or the samples. */
export const makeLookup = (catalog: Option[]): Lookup => {
  const map = new Map(catalog.map((o) => [o.id, o]));
  return (id) => (id ? map.get(id) ?? samples.get(id) : undefined);
};

/** The finish on one wall: its own, or the one for every wall of the room. */
export const coverFor = (room: Room, face: { id: string }): Cover | undefined => room.cover[face.id] ?? room.cover.walls;
