import { useDroppable } from '@dnd-kit/core';
import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { accepts } from '../model/categories';
import type { Slot } from '../model/types';
import type { Interaction } from './RoomRenderer';

interface Props {
  slot: Slot;
  roomId: string;
  label: string;
  interact?: Interaction;
  movable?: boolean;
  /** Outline drawn while selected or while a matching product is being dragged. */
  outline: ReactNode;
  children: ReactNode;
}

/** A part of the drawing you can select, drop a product on and, for fixtures, move. */
export function Target(props: Props) {
  return props.interact ? <LiveTarget {...props} interact={props.interact} /> : <g>{props.children}</g>;
}

function LiveTarget({ slot, roomId, label, interact, movable, outline, children }: Props & { interact: Interaction }) {
  const { setNodeRef, isOver } = useDroppable({ id: `draw:${slot.id}`, data: { type: 'slot', roomId, slotId: slot.id } });
  const start = useRef<{ x: number; y: number; scale: number; moved: boolean } | null>(null);
  const selected = interact.selectedId === slot.id;
  const welcome = !!interact.dragging && accepts(slot, interact.dragging);
  const canMove = movable && selected;

  const delta = (e: PointerEvent) => {
    const s = start.current!;
    return [Math.round((e.clientX - s.x) / s.scale), Math.round((e.clientY - s.y) / s.scale)] as const;
  };
  const down = (e: PointerEvent<SVGGElement>) => {
    if (!canMove || e.button !== 0) return;
    const m = e.currentTarget.ownerSVGElement?.getScreenCTM();
    if (!m) return;
    start.current = { x: e.clientX, y: e.clientY, scale: m.a, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!start.current) return;
    const [dx, dy] = delta(e);
    if (dx || dy || start.current.moved) { start.current.moved = true; interact.onMove(slot.id, dx, dy, false); }
  };
  const up = (e: PointerEvent) => {
    if (!start.current) return;
    const [dx, dy] = e.type === 'pointercancel' ? [0, 0] : delta(e);
    const moved = start.current.moved;
    start.current = null;
    if (moved) interact.onMove(slot.id, dx, dy, true);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); interact.onSelect(slot); return; }
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (step && canMove) { e.preventDefault(); interact.onMove(slot.id, step[0], step[1], true); }
  };

  const cursor: CSSProperties['cursor'] = canMove ? 'move' : 'pointer';
  return (
    <g
      ref={setNodeRef as unknown as (el: SVGGElement | null) => void}
      className="target" role="button" tabIndex={0} aria-label={label} aria-pressed={selected} data-slot={slot.id}
      style={{ cursor, touchAction: canMove ? 'none' : undefined }}
      onClick={(e) => { e.stopPropagation(); interact.onSelect(slot); }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}
    >
      <title>{label}</title>
      {children}
      {(selected || welcome) && (
        <g
          pointerEvents="none" fill={isOver && welcome ? 'hsla(42, 85%, 55%, 0.35)' : 'none'}
          stroke={welcome ? 'hsl(42, 90%, 42%)' : 'hsl(168, 70%, 26%)'} strokeWidth={welcome ? 0.9 : 0.8} strokeDasharray={welcome ? '2.4 1.6' : undefined}
        >
          {outline}
        </g>
      )}
    </g>
  );
}
