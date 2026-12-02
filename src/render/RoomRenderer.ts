import type { ComponentType } from 'react';
import type { Lookup } from '../model/geometry';
import type { Room, Side, Slot, Textures } from '../model/types';

/**
 * The contract every room view follows. A renderer gets a room in inches and reports
 * which slot was touched. It never stores anything and never decides what a drop means,
 * so a 3D view can be added by writing one more component and listing it below.
 */
export interface RoomRendererProps {
  room: Room;
  lookup: Lookup;
  textures: Textures;
  /** Which wall to face. Ignored by views that show the whole room. */
  side?: Side;
  /** Unset for still pictures: comparisons, shared links, thumbnails. */
  interact?: Interaction;
  title?: string;
  /** Measurements around the edge. */
  dims?: boolean;
}

export interface Interaction {
  selectedId: string | null;
  /** Category being dragged from the catalog, to light up where it can go. */
  dragging: string | null;
  onSelect: (slot: Slot) => void;
  /** Inches moved across the drawing: right and down. */
  onMove: (slotId: string, dx: number, dy: number, done: boolean) => void;
}

export interface RendererInfo {
  id: string;
  Component: ComponentType<RoomRendererProps>;
  /** Drawing size in inches, margins included. */
  extent: (room: Room, side?: Side) => { w: number; h: number };
}
