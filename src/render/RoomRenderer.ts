import type { ComponentType } from 'react';
import type { Lookup } from '../model/geometry';
import type { ObjectSlot, Room, Side, Slot, Textures } from '../model/types';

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
  /** Which thing a drag on this slot should move: itself, or what it is attached to. */
  grab: (slot: Slot) => string;
  /** Inches moved across the drawing: right and down. Until `done`, it's only a preview. */
  onMove: (slotId: string, dx: number, dy: number, done: boolean) => void;
  onTurn: (slotId: string, rot: ObjectSlot['rot'], done: boolean) => void;
  /** Someone tried to move a locked slot. */
  onLocked: (slot: Slot) => void;
}

export interface RendererInfo {
  id: string;
  Component: ComponentType<RoomRendererProps>;
  /** Drawing size in inches, margins included. */
  extent: (room: Room, side?: Side) => { w: number; h: number };
}
