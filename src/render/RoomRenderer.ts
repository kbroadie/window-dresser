import type { ComponentType } from 'react';
import type { Lookup } from '../model/geometry';
import type { Turn } from './turn';
import type { ObjectSlot, Room, Side, Textures } from '../model/types';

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
  /** Which way up to draw it, for views from above. */
  turn?: Turn;
  /** Unset for still pictures: comparisons, shared links, thumbnails. */
  interact?: Interaction;
  title?: string;
  /** Measurements around the edge. */
  dims?: boolean;
}

export interface Interaction {
  /** A slot, a door or window, or WALLS for every wall at once. */
  selectedId: string | null;
  /** Category being dragged from the catalog, to light up where it can go. */
  dragging: string | null;
  onSelect: (id: string) => void;
  /** Which thing a drag on this one should move: itself, or what it is attached to. */
  grab: (id: string) => string;
  /** Inches moved across the page: right and down. Until `done`, it's only a preview. */
  onMove: (id: string, dx: number, dy: number, how: { done: boolean; snap: boolean }) => void;
  onTurn: (id: string, rot: ObjectSlot['rot'], done: boolean) => void;
  /** Someone tried to move something that is locked. */
  onLocked: (id: string) => void;
  /** Turn to look at a wall. The floor plan is where you say which one. */
  onFace: (side: Side) => void;
}

export interface RendererInfo {
  id: string;
  Component: ComponentType<RoomRendererProps>;
  /** Drawing size in inches, margins included. */
  extent: (room: Room, side?: Side) => { w: number; h: number };
}
