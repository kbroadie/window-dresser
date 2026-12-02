import { useRef, type PointerEvent } from 'react';
import { facing, wallName } from '../../data/rooms';
import { bounds, canTurn, hangs } from '../../model/arrange';
import { objectSize, type Lookup } from '../../model/geometry';
import { SIDES, type ObjectSlot, type Room } from '../../model/types';
import { useNarrow } from '../../components/ui';
import type { Interaction } from '../RoomRenderer';
import { holdTouch } from '../touch';
import { upright, type Turn } from '../turn';

const INK = 'hsl(168, 70%, 22%)';

/** The four directions, outside the walls. Choosing one turns you to face that wall. */
export function WallLetters({ room, interact, margin, wall, turn }: { room: Room; interact: Interaction; margin: number; wall: number; turn: Turn }) {
  const { w, d } = room, r = margin * 0.28, out = wall + (margin - wall) / 2;
  const at = { N: [w / 2, -out], E: [w + out, d / 2], S: [w / 2, d + out], W: [-out, d / 2] };
  // The whole strip beside a wall is the button, so it's easy to hit on a phone.
  const strip = {
    N: { x: 0, y: -margin, width: w, height: margin - wall }, S: { x: 0, y: d + wall, width: w, height: margin - wall },
    W: { x: -margin, y: 0, width: margin - wall, height: d }, E: { x: w + wall, y: 0, width: margin - wall, height: d },
  };
  return (
    <g data-ui fontFamily="'Jost Variable', Futura, sans-serif" fontWeight={600} fontSize={r * 1.25} textAnchor="middle">
      {SIDES.map((s) => (
        <g
          key={s} className="wall-letter" role="button" tabIndex={0} aria-label={`Face the ${wallName(s).toLowerCase()}`}
          onClick={(e) => { e.stopPropagation(); interact.onFace(s); }}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); interact.onFace(s); } }}
        >
          <title>{`Face the ${wallName(s).toLowerCase()}`}</title>
          <rect {...strip[s]} fill="transparent" />
          <circle cx={at[s][0]} cy={at[s][1]} r={r} />
          <text x={at[s][0]} y={at[s][1] + r * 0.44} transform={upright(at[s][0], at[s][1], turn)}>{facing(s)}</text>
        </g>
      ))}
    </g>
  );
}

/** Click to turn a quarter, or drag around the object. */
export function TurnHandle({ room, slot, lookup, interact, margin }: { room: Room; slot: ObjectSlot; lookup: Lookup; interact: Interaction; margin: number }) {
  const start = useRef<{ x: number; y: number; cx: number; cy: number; rot: ObjectSlot['rot']; moved: boolean } | null>(null);
  const narrow = useNarrow();
  if (slot.locked || hangs(slot) || !canTurn(slot)) return null;
  const k = Math.max(1, Math.max(room.w, room.d) / 130) * (narrow ? 1.3 : 1);
  const b = bounds(slot, lookup);
  // Off the front corner, clear of the distances, which run from the middle of each side.
  const size = objectSize(slot, lookup(slot.optionId)), across = size.w / 2 + 5 * k, reach = size.d + 5 * k;
  const a = (slot.rot * Math.PI) / 180;
  const keep = (v: number, max: number) => Math.min(max + margin - 5 * k, Math.max(-margin + 5 * k, v));
  const x = keep(slot.x + Math.cos(a) * across - Math.sin(a) * reach, room.w), y = keep(slot.y + Math.sin(a) * across + Math.cos(a) * reach, room.d);

  const aim = (e: PointerEvent<SVGGElement>): ObjectSlot['rot'] => {
    const s = start.current!;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform((e.currentTarget.parentNode as SVGGElement).getScreenCTM()!.inverse());
    // The front of an object with its back to the top wall points down the page, at 90 degrees.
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
        holdTouch();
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
