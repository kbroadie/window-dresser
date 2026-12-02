import { useRef, type PointerEvent } from 'react';
import { bounds, canTurn, hangs } from '../../model/arrange';
import { formatIn, objectSize, type Lookup } from '../../model/geometry';
import type { ObjectSlot, Room } from '../../model/types';
import type { Interaction } from '../RoomRenderer';

const INK = 'hsl(168, 70%, 22%)';

/** Distance from the selected object to each wall. */
export function Gaps({ room, slot, lookup }: { room: Room; slot: ObjectSlot; lookup: Lookup }) {
  const b = bounds(slot, lookup);
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  const size = Math.max(4, Math.max(room.w, room.d) / 34);
  const lines = [
    { x1: 0, y1: cy, x2: b.x0, y2: cy }, { x1: b.x1, y1: cy, x2: room.w, y2: cy },
    { x1: cx, y1: 0, x2: cx, y2: b.y0 }, { x1: cx, y1: b.y1, x2: cx, y2: room.d },
  ];
  return (
    <g data-ui pointerEvents="none" stroke={INK} strokeWidth={size * 0.09} fontSize={size} fontFamily="'Jost Variable', Futura, sans-serif" fontWeight={600} textAnchor="middle">
      {lines.map((l, i) => {
        const len = Math.abs(l.x2 - l.x1 + l.y2 - l.y1);
        if (len < 0.5 || l.x2 < l.x1 || l.y2 < l.y1) return null;
        const flat = l.y1 === l.y2;
        return (
          <g key={i}>
            <line {...l} strokeDasharray={`${size * 0.4} ${size * 0.3}`} />
            {len > size * 1.6 && (
              <text
                x={(l.x1 + l.x2) / 2} y={(l.y1 + l.y2) / 2 + (flat ? -size * 0.35 : size * 0.35)} dx={flat ? 0 : size * 1.4}
                fill={INK} stroke="hsla(0, 0%, 100%, 0.92)" strokeWidth={size * 0.3} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}
              >{formatIn(len)}</text>
            )}
          </g>
        );
      })}
    </g>
  );
}

/** Click to turn a quarter, or drag around the object. */
export function TurnHandle({ room, slot, lookup, interact, margin }: { room: Room; slot: ObjectSlot; lookup: Lookup; interact: Interaction; margin: number }) {
  const start = useRef<{ x: number; y: number; cx: number; cy: number; rot: ObjectSlot['rot']; moved: boolean } | null>(null);
  if (slot.locked || hangs(slot) || !canTurn(slot)) return null;
  const k = Math.max(1, Math.max(room.w, room.d) / 130);
  const b = bounds(slot, lookup);
  const reach = objectSize(slot, lookup(slot.optionId)).d + 8 * k;
  const a = (slot.rot * Math.PI) / 180;
  const keep = (v: number, max: number) => Math.min(max + margin - 5 * k, Math.max(-margin + 5 * k, v));
  const x = keep(slot.x - Math.sin(a) * reach, room.w), y = keep(slot.y + Math.cos(a) * reach, room.d);

  const aim = (e: PointerEvent<SVGGElement>): ObjectSlot['rot'] => {
    const s = start.current!;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.ownerSVGElement!.getScreenCTM()!.inverse());
    // The front of an object with its back to the north wall points down the page, at 90 degrees.
    const deg = (Math.atan2(p.y - s.cy, p.x - s.cx) * 180) / Math.PI - 90;
    return (((Math.round(deg / 90) * 90) % 360) + 360) % 360 as ObjectSlot['rot'];
  };
  const next = ((slot.rot + 90) % 360) as ObjectSlot['rot'];
  return (
    <g
      data-ui className="turn-handle" role="button" tabIndex={0} aria-label={`Turn ${slot.label}`} transform={`translate(${x} ${y}) scale(${k})`}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); interact.onTurn(slot.id, next, true); } }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        start.current = { x: e.clientX, y: e.clientY, cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, rot: slot.rot, moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const s = start.current;
        if (!s || (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 5)) return;
        s.moved = true;
        interact.onTurn(slot.id, aim(e), false);
      }}
      onPointerUp={(e) => {
        const s = start.current;
        if (!s) return;
        const rot = s.moved ? aim(e) : (((s.rot + 90) % 360) as ObjectSlot['rot']);
        start.current = null;
        interact.onTurn(slot.id, rot, true);
      }}
      onPointerCancel={() => { const s = start.current; start.current = null; if (s) interact.onTurn(slot.id, s.rot, true); }}
    >
      <title>Turn. Click for a quarter turn, or drag around.</title>
      <circle r={8} fill="transparent" />
      <circle r={4.4} fill="hsl(0, 0%, 100%)" stroke={INK} strokeWidth={0.6} />
      <path d="M20 12a8 8 0 1 1-2.500-5.800M20 3v5h-5" transform="scale(0.26) translate(-12 -12)" fill="none" stroke={INK} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}
