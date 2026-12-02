import { useId } from 'react';
import { wallName } from '../../data/rooms';
import { planDistances } from '../../model/arrange';
import { copies, formatIn, isDrawn, objectSize, wallLength } from '../../model/geometry';
import { OPENING_NAMES } from '../../model/parts';
import { SIDES, type ObjectSlot, type Room, type Side, type SurfaceSlot, type ZoneSlot } from '../../model/types';
import { MUTED, objectLook, openingRoomRect, safeId, slotText, surfaceFill, UNDECIDED_FLOOR, UNDECIDED_WALL } from '../common';
import { Distances } from '../Distances';
import type { RoomRendererProps } from '../RoomRenderer';
import { topView } from '../shapes';
import { Target } from '../Target';
import { turnBox } from '../turn';
import { TurnHandle, WallLetters } from './PlanTools';

/** Wall thickness, in inches. */
export const T = 5;
const marginOf = (room: Room) => Math.max(17, Math.max(room.w, room.d) * 0.12);

export const planExtent = (room: Room) => ({ w: room.w + marginOf(room) * 2, h: room.d + marginOf(room) * 2 });

const wallShape = (r: Room, s: Side) => ({
  N: `M${-T} ${-T}H${r.w + T}L${r.w} 0H0Z`,
  E: `M${r.w + T} ${-T}V${r.d + T}L${r.w} ${r.d}V0Z`,
  S: `M${r.w + T} ${r.d + T}H${-T}L0 ${r.d}H${r.w}Z`,
  W: `M${-T} ${r.d + T}V${-T}L0 0V${r.d}Z`,
})[s];

const LINE = 'hsla(165, 25%, 14%, 0.65)';

/** Everything inside the outside edge of the walls. The whole-house view puts several of these side by side. */
export function PlanBody({ room, lookup, textures, interact }: Pick<RoomRendererProps, 'room' | 'lookup' | 'textures' | 'interact'>) {
  const uid = safeId(useId());
  const { w, d } = room;
  const surface = (s: SurfaceSlot['surface']) => room.slots.find((x): x is SurfaceSlot => x.kind === 'surface' && x.surface === s);
  const floor = surface('floor');
  const floorFill = surfaceFill(`${uid}-floor`, floor, lookup, textures, UNDECIDED_FLOOR);
  const rank = { floor: 0, wall: 1, ceiling: 2 };
  const tall = (s: ObjectSlot) => rank[s.mount] * 1000 + s.elev + (s.attachTo ? 1 : 0);
  const objects = room.slots
    .filter((s): s is ObjectSlot => s.kind === 'object' && isDrawn(s, lookup(s.optionId)))
    .sort((a, b) => tall(a) - tall(b));
  const zones = room.slots.filter((s): s is ZoneSlot => s.kind === 'zone');

  return (
    <>
      <defs>{floorFill.defs}</defs>
      {floor && (
        <Target id={floor.id} slot={floor} roomId={room.id} interact={interact} label={slotText(floor, lookup(floor.optionId))} outline={<rect x={0.4} y={0.4} width={w - 0.8} height={d - 0.8} />}>
          <rect width={w} height={d} fill={floorFill.fill} data-part="floor" />
        </Target>
      )}

      {SIDES.map((s) => {
        const slot = surface(s);
        const opt = lookup(slot?.optionId);
        const shape = <path d={wallShape(room, s)} />;
        const body = <path d={wallShape(room, s)} fill={opt && !opt.isNone ? opt.swatch : UNDECIDED_WALL} stroke={LINE} strokeWidth={0.4} />;
        return slot
          ? <Target key={s} id={slot.id} slot={slot} roomId={room.id} interact={interact} label={slotText(slot, opt, wallName(s))} outline={shape}>{body}</Target>
          : <g key={s}>{body}</g>;
      })}

      {zones.map((z) => {
        const opt = lookup(z.optionId);
        if (!opt || opt.isNone) return null;
        return z.rects.map((r, i) => {
          const b = openingRoomRect(room, r, 1.8);
          return <rect key={z.id + i} x={b.x} y={b.y} width={b.w} height={b.h} fill={opt.swatch} stroke={LINE} strokeWidth={0.25} pointerEvents="none" />;
        });
      })}

      {room.openings.map((o) => {
        const b = openingRoomRect(room, o, T);
        const flat = o.wall === 'N' || o.wall === 'S';
        const a = { N: 0, E: 90, S: 180, W: 270 }[o.wall];
        // Draw the swing in wall coordinates, then turn it into place.
        const origin = { N: [o.x, 0], E: [w, o.x], S: [w - o.x, d], W: [0, wallLength(room, 'W') - o.x] }[o.wall];
        const grip = openingRoomRect(room, o, T + 6);
        return (
          <Target key={o.id} id={o.id} roomId={room.id} interact={interact} movable label={`${OPENING_NAMES[o.kind]}, ${formatIn(o.w)} wide`} outline={<rect x={b.x - 0.6} y={b.y - 0.6} width={b.w + 1.2} height={b.h + 1.2} />}>
            {interact && <rect data-ui x={grip.x} y={grip.y} width={grip.w} height={grip.h} fill="transparent" />}
            <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={o.kind === 'window' ? 'hsl(190, 45%, 88%)' : 'hsl(150, 8%, 96%)'} stroke={LINE} strokeWidth={0.3} />
            {o.kind === 'window' && <path d={flat ? `M${b.x} ${b.y + T / 2}h${b.w}` : `M${b.x + T / 2} ${b.y}v${b.h}`} stroke={LINE} strokeWidth={0.4} />}
            {o.kind === 'door' && (
              <g transform={`translate(${origin[0]} ${origin[1]}) rotate(${a})`} fill="none" stroke={LINE} pointerEvents="none">
                <path d={`M0 0V${o.w}`} strokeWidth={1} />
                <path d={`M0 ${o.w}A${o.w} ${o.w} 0 0 0 ${o.w} 0`} strokeWidth={0.35} strokeDasharray="1.6 1.2" />
              </g>
            )}
          </Target>
        );
      })}

      {objects.map((s) => {
        const opt = lookup(s.optionId);
        const size = objectSize(s, opt);
        const { defs, look } = objectLook(`${uid}-${safeId(s.id)}`, s, room, lookup, textures);
        const place = `translate(${s.x} ${s.y}) rotate(${s.rot})`;
        return (
          <Target
            key={s.id} id={s.id} slot={s} roomId={room.id} interact={interact} movable={s.locked ? 'locked' : true} label={slotText(s, opt)}
            outline={<g transform={place}>{copies(s).map((a) => <rect key={a} x={a - size.w / 2 - 0.6} y={-0.6} width={size.w + 1.2} height={Math.max(2, size.d) + 1.2} />)}</g>}
          >
            <defs>{defs}</defs>
            <g transform={place} opacity={look.ghost ? 0.75 : 1}>
              {copies(s).map((a) => <g key={a} transform={s.flip ? `translate(${a + size.w / 2} 0) scale(-1 1)` : `translate(${a - size.w / 2} 0)`}>{topView(s.shape, size.w, size.d, look)}</g>)}
            </g>
          </Target>
        );
      })}
    </>
  );
}

/** Looking straight down, with the floor at true size. */
export function Plan2D({ room, lookup, textures, interact, title, dims = true, turn = 0 }: RoomRendererProps) {
  const { w, d } = room, M = marginOf(room), size = M * 0.3;
  const out = T + (M - T) / 2;
  const picked = interact && room.slots.find((s): s is ObjectSlot => s.kind === 'object' && s.id === interact.selectedId && isDrawn(s, lookup(s.optionId)));
  const box = turnBox(-M, -M, w + M * 2, d + M * 2, turn);
  const pageW = box.w - M * 2, pageH = box.h - M * 2;
  return (
    <svg className="drawing" viewBox={box.viewBox} role={interact ? 'group' : 'img'} aria-label={title ?? `${room.name}, floor plan`}>
      <g transform={box.transform}>
        <PlanBody room={room} lookup={lookup} textures={textures} interact={interact} />
        {interact && <WallLetters room={room} interact={interact} margin={M} wall={T} turn={turn} />}
      </g>
      {dims && (
        <g fill={MUTED} fontSize={size} fontFamily="'Jost Variable', Futura, sans-serif" fontWeight={500} textAnchor={interact ? 'start' : 'middle'} pointerEvents="none">
          <text x={box.x + box.w / 2 + (interact ? M * 0.42 : 0)} y={box.y + M - out + size * 0.35}>{formatIn(pageW)}</text>
          <text transform={`translate(${box.x + M - out + size * 0.35} ${box.y + box.h / 2 - (interact ? M * 0.42 : 0)}) rotate(-90)`}>{formatIn(pageH)}</text>
        </g>
      )}
      {interact?.selectedId && <Distances lines={planDistances(room, interact.selectedId, lookup).map((l) => { const [x1, y1] = box.at(l.x1, l.y1), [x2, y2] = box.at(l.x2, l.y2); return { ...l, x1, y1, x2, y2 }; })} size={Math.max(4, Math.max(w, d) / 34)} />}
      {picked && <g transform={box.transform}><TurnHandle room={room} slot={picked} lookup={lookup} interact={interact} margin={M} /></g>}
    </svg>
  );
}
