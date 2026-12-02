import { useDroppable } from '@dnd-kit/core';
import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { accepts } from '../model/categories';
import { isWall, WALLS } from '../model/parts';
import type { Slot } from '../model/types';
import type { Interaction } from './RoomRenderer';

interface Props {
  id: string;
  /** Unset for doors and windows, which products don't go on. */
  slot?: Slot;
  roomId: string;
  label: string;
  interact?: Interaction;
  /** Can be dragged. "locked" means it could be, if it weren't locked. "picked" means only once it is selected. */
  movable?: boolean | 'locked' | 'picked';
  /** Outline drawn while selected or while a matching product is being dragged. */
  outline: ReactNode;
  children: ReactNode;
}

/** A part of the drawing you can select, drop a product on and move. */
export function Target(props: Props) {
  return props.interact ? <LiveTarget {...props} interact={props.interact} /> : <g>{props.children}</g>;
}

const SLOP = 3;

function LiveTarget({ id, slot, roomId, label, interact, movable, outline, children }: Props & { interact: Interaction }) {
  const { setNodeRef, isOver } = useDroppable({ id: `draw:${id}`, data: { type: 'slot', roomId, slotId: id }, disabled: !slot });
  const start = useRef<{ id: string; x: number; y: number; scale: number; moved: boolean } | null>(null);
  /** The click that ends a drag shouldn't select something else. */
  const dragged = useRef(false);
  const selected = interact.selectedId === id || (interact.selectedId === WALLS && !!slot && isWall(slot));
  const welcome = !!slot && !!interact.dragging && accepts(slot, interact.dragging);
  // On a touch screen you select first, so scrolling the page doesn't push the furniture around.
  const held = selected || (slot?.kind === 'object' && !!slot.attachTo && slot.attachTo === interact.selectedId);

  const delta = (e: PointerEvent) => {
    const s = start.current!;
    return [Math.round((e.clientX - s.x) / s.scale), Math.round((e.clientY - s.y) / s.scale)] as const;
  };
  const down = (e: PointerEvent<SVGGElement>) => {
    dragged.current = false;
    if (!movable || e.button !== 0 || ((e.pointerType === 'touch' || movable === 'picked') && !held)) return;
    const m = e.currentTarget.ownerSVGElement?.getScreenCTM();
    if (!m) return;
    start.current = { id: interact.grab(id), x: e.clientX, y: e.clientY, scale: m.a, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const s = start.current;
    if (!s) return;
    if (!s.moved) {
      if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < SLOP) return;
      s.moved = true;
      dragged.current = true;
      if (movable === 'locked') { start.current = null; interact.onLocked(id); return; }
    }
    interact.onMove(s.id, ...delta(e), { done: false, snap: !e.altKey });
  };
  const up = (e: PointerEvent) => {
    const s = start.current;
    if (!s) return;
    const d = e.type === 'pointercancel' ? ([0, 0] as const) : delta(e);
    start.current = null;
    if (s.moved) interact.onMove(s.id, ...d, { done: true, snap: !e.altKey });
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); interact.onSelect(id); return; }
    // Alt turns snapping off mid-drag. Keep the browser from opening its menu.
    if (e.key === 'Alt' && start.current) { e.preventDefault(); return; }
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!step || !movable || !selected) return;
    e.preventDefault();
    const k = e.shiftKey ? 6 : 1;
    if (movable === 'locked') interact.onLocked(id);
    else interact.onMove(id, step[0] * k, step[1] * k, { done: true, snap: false });
  };

  const cursor: CSSProperties['cursor'] = movable === true || (movable === 'picked' && selected) ? 'move' : 'pointer';
  return (
    <g
      ref={setNodeRef as unknown as (el: SVGGElement | null) => void}
      className="target" role="button" tabIndex={0} aria-label={label} aria-pressed={selected} data-slot={id}
      style={{ cursor, touchAction: movable && movable !== 'locked' && held ? 'none' : undefined }}
      onClick={(e) => { e.stopPropagation(); if (dragged.current) dragged.current = false; else interact.onSelect(id); }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}
    >
      <title>{label}</title>
      {movable && movable !== 'picked' && <g fill="transparent" data-ui>{outline}</g>}
      {children}
      {(selected || welcome) && (
        <g
          data-ui pointerEvents="none" fill={isOver && welcome ? 'hsla(42, 85%, 55%, 0.35)' : 'none'}
          stroke={welcome ? 'hsl(42, 90%, 42%)' : 'hsl(168, 70%, 26%)'} strokeWidth={welcome ? 0.9 : 0.8} strokeDasharray={welcome ? '2.4 1.6' : undefined}
        >
          {outline}
        </g>
      )}
    </g>
  );
}
