import { useId } from 'react';
import { wallDistances } from '../../model/arrange';
import { backSide, copies, elevationRect, footprint, formatIn, isDrawn, objectSize, wallLength, wallTop } from '../../model/geometry';
import { OPENING_NAMES } from '../../model/parts';
import type { ObjectSlot, Room, Side, SurfaceSlot, ZoneSlot } from '../../model/types';
import { MUTED, objectLook, safeId, slotText, surfaceFill, UNDECIDED_FLOOR, UNDECIDED_WALL } from '../common';
import { Distances } from '../Distances';
import type { RoomRendererProps } from '../RoomRenderer';
import { frontView } from '../shapes';
import { Target } from '../Target';

const SIDE_MARGIN = 14;
const TOP = 9;
const FLOOR = 12;
const BOTTOM = FLOOR + 10;
const CEIL = 3;
const LINE = 'hsla(165, 25%, 14%, 0.6)';

const topOf = (room: Room) => Math.max(room.ceiling.low, room.ceiling.high);
export const elevationExtent = (room: Room, side: Side = 'N') => ({ w: wallLength(room, side) + SIDE_MARGIN * 2, h: topOf(room) + TOP + BOTTOM });

/** Standing in the room, facing one wall. */
export function Elevation2D({ room, lookup, textures, side = 'N', interact, title, dims = true }: RoomRendererProps) {
  const uid = safeId(useId());
  const L = wallLength(room, side), H = topOf(room);
  const hl = wallTop(room, side, 0), hr = wallTop(room, side, L);
  const wallPath = `M0 ${H}V${H - hl}L${L} ${H - hr}V${H}Z`;

  const surface = (s: SurfaceSlot['surface']) => room.slots.find((x): x is SurfaceSlot => x.kind === 'surface' && x.surface === s);
  const wall = surface(side), floor = surface('floor'), ceiling = surface('ceiling');
  const wallFill = surfaceFill(`${uid}-wall`, wall, lookup, textures, UNDECIDED_WALL);
  const floorFill = surfaceFill(`${uid}-floor`, floor, lookup, textures, UNDECIDED_FLOOR, { x: 0, y: H });
  const ceilFill = surfaceFill(`${uid}-ceil`, ceiling, lookup, textures, 'hsl(60, 8%, 97%)');

  const zones = room.slots.filter((s): s is ZoneSlot => s.kind === 'zone' && s.resolution !== 'none' && s.rects.some((r) => r.wall === side));
  const depthOf = (s: ObjectSlot) => {
    const f = footprint(s, { w: 0, d: objectSize(s, lookup(s.optionId)).d });
    return { N: f.y + f.h, S: room.d - f.y, E: room.w - f.x, W: f.x + f.w }[side];
  };
  const objects = room.slots
    .filter((s): s is ObjectSlot => s.kind === 'object' && isDrawn(s, lookup(s.optionId)) && (backSide(s) === side))
    .sort((a, b) => Number(!!a.attachTo && a.attachTo === b.id) - Number(!!b.attachTo && b.attachTo === a.id) || depthOf(a) - depthOf(b));

  // Baseboard runs between the things that stand against the wall.
  const gaps: [number, number][] = [[0, L]];
  const cut = (x0: number, x1: number) => {
    for (let i = gaps.length - 1; i >= 0; i--) {
      const [a, b] = gaps[i];
      if (x1 <= a || x0 >= b) continue;
      gaps.splice(i, 1, ...([[a, x0], [x1, b]] as [number, number][]).filter(([p, q]) => q - p > 0.5));
    }
  };
  room.openings.filter((o) => o.wall === side && o.sill < 4).forEach((o) => cut(o.x, o.x + o.w));
  objects.filter((s) => s.shape === 'tub' || s.shape === 'cabinetBase').forEach((s) => {
    const r = elevationRect(room, s, objectSize(s, lookup(s.optionId)));
    cut(r.x, r.x + r.w);
  });

  const doorColor = lookup(room.slots.find((s) => s.category === 'Interior door')?.optionId)?.swatch ?? 'hsl(48, 18%, 93%)';

  return (
    <svg className="drawing" viewBox={`${-SIDE_MARGIN} ${-TOP} ${L + SIDE_MARGIN * 2} ${H + TOP + BOTTOM}`} role={interact ? 'group' : 'img'} aria-label={title ?? `${room.name}, facing a wall`}>
      <defs>
        {wallFill.defs}{floorFill.defs}{ceilFill.defs}
        <clipPath id={`${uid}-clip`}><path d={wallPath} /></clipPath>
        <linearGradient id={`${uid}-shade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="hsla(165, 30%, 10%, 0.22)" /><stop offset="0.5" stopColor="hsla(165, 30%, 10%, 0)" />
        </linearGradient>
      </defs>

      {ceiling && (
        <Target id={ceiling.id} slot={ceiling} roomId={room.id} interact={interact} label={slotText(ceiling, lookup(ceiling.optionId))} outline={<path d={`M0 ${H - hl}V${H - hl - CEIL}L${L} ${H - hr - CEIL}V${H - hr}Z`} />}>
          <path d={`M0 ${H - hl}V${H - hl - CEIL}L${L} ${H - hr - CEIL}V${H - hr}Z`} fill={ceilFill.fill} stroke={LINE} strokeWidth={0.3} />
        </Target>
      )}

      {wall ? (
        <Target id={wall.id} slot={wall} roomId={room.id} interact={interact} label={slotText(wall, lookup(wall.optionId))} outline={<path d={wallPath} />}>
          <path d={wallPath} fill={wallFill.fill} />
        </Target>
      ) : <path d={wallPath} fill={UNDECIDED_WALL} />}

      {zones.map((z) => {
        const opt = lookup(z.optionId);
        const shown = opt && !opt.isNone;
        return (
          <Target
            key={z.id} id={z.id} slot={z} roomId={room.id} interact={interact} movable="picked" label={slotText(z, opt)}
            outline={<g clipPath={`url(#${uid}-clip)`}>{z.rects.filter((r) => r.wall === side).map((r, i) => <rect key={i} x={r.x + 0.4} y={H - r.y - r.h + 0.4} width={r.w - 0.8} height={r.h - 0.8} />)}</g>}
          >
            <g clipPath={`url(#${uid}-clip)`}>
              {z.rects.filter((r) => r.wall === side).map((r, i) => {
                const id = `${uid}-${safeId(z.id)}-${i}`;
                const f = surfaceFill(id, z, lookup, textures, 'hsla(0, 0%, 100%, 0)', { x: r.x, y: H - r.y - r.h });
                return (
                  <g key={i}>
                    <defs>{f.defs}</defs>
                    <rect
                      x={r.x} y={H - r.y - r.h} width={r.w} height={r.h} fill={f.fill} stroke={shown ? LINE : 'hsla(165, 25%, 14%, 0.35)'}
                      strokeWidth={0.3} strokeDasharray={shown ? undefined : '2 1.6'}
                    />
                  </g>
                );
              })}
            </g>
          </Target>
        );
      })}

      {gaps.map(([a, b]) => <rect key={a} x={a} y={H - 3.5} width={b - a} height={3.5} fill="hsl(60, 8%, 97%)" stroke={LINE} strokeWidth={0.25} pointerEvents="none" />)}

      {room.openings.filter((o) => o.wall === side).map((o) => (
        <Target key={o.id} id={o.id} roomId={room.id} interact={interact} movable label={`${OPENING_NAMES[o.kind]}, ${formatIn(o.w)} wide`} outline={<rect x={o.x - 2.6} y={H - o.sill - o.h - 2.6} width={o.w + 5.2} height={o.h + 2.6 + (o.sill ? 2.6 : 0)} />}>
        <g transform={`translate(${o.x} ${H - o.sill - o.h})`} stroke={LINE} strokeWidth={0.35}>
          <rect x={-2.2} y={-2.2} width={o.w + 4.4} height={o.h + 2.2 + (o.sill ? 2.2 : 0)} fill="hsl(60, 8%, 97%)" />
          {o.kind === 'window' && <><rect width={o.w} height={o.h} fill="hsl(194, 50%, 86%)" /><path d={`M${o.w / 2} 0V${o.h}`} strokeWidth={1.2} /></>}
          {o.kind === 'door' && <><rect width={o.w} height={o.h} fill={doorColor} /><circle cx={o.w - 3} cy={o.h - 36} r={1.1} fill="hsl(42, 50%, 56%)" /></>}
          {o.kind === 'cased' && <rect width={o.w} height={o.h} fill="hsl(160, 8%, 76%)" />}
        </g>
        </Target>
      ))}

      {floor && (
        <Target id={floor.id} slot={floor} roomId={room.id} interact={interact} label={slotText(floor, lookup(floor.optionId))} outline={<rect x={0} y={H} width={L} height={FLOOR} />}>
          <rect x={0} y={H} width={L} height={FLOOR} fill={floorFill.fill} />
          <rect x={0} y={H} width={L} height={FLOOR} fill={`url(#${uid}-shade)`} />
          <path d={`M0 ${H}H${L}`} stroke={LINE} strokeWidth={0.5} />
        </Target>
      )}

      {objects.map((s) => {
        const opt = lookup(s.optionId);
        const size = objectSize(s, opt);
        const { defs, look } = objectLook(`${uid}-${safeId(s.id)}`, s, room, lookup, textures);
        const rects = copies(s).map((a) => elevationRect(room, s, size, a));
        return (
          <Target
            key={s.id} id={s.id} slot={s} roomId={room.id} interact={interact} movable={s.mount === 'ceiling' ? false : s.locked ? 'locked' : true} label={slotText(s, opt)}
            outline={rects.map((r, i) => <rect key={i} x={r.x - 0.6} y={H - r.y - r.h - 0.6} width={r.w + 1.2} height={r.h + 1.2} />)}
          >
            <defs>{defs}</defs>
            {rects.map((r, i) => (
              <g key={i} transform={`translate(${s.flip ? r.x + r.w : r.x} ${H - r.y - r.h})${s.flip ? ' scale(-1 1)' : ''}`} opacity={look.ghost ? 0.75 : 1}>
                {frontView(s.shape, r.w, r.h, look)}
              </g>
            ))}
          </Target>
        );
      })}

      <path d={wallPath} fill="none" stroke={LINE} strokeWidth={0.7} pointerEvents="none" />
      {dims && (
        <g fill={MUTED} stroke="none" fontSize={5} fontFamily="'Jost Variable', Futura, sans-serif" fontWeight={500} textAnchor="middle" pointerEvents="none">
          <text x={L / 2} y={H + FLOOR + 7.5}>{formatIn(L)}</text>
          <text transform={`translate(-4 ${H - hl / 2}) rotate(-90)`}>{formatIn(hl)}</text>
          {Math.abs(hl - hr) > 0.5 && <text transform={`translate(${L + 8} ${H - hr / 2}) rotate(-90)`}>{formatIn(hr)}</text>}
        </g>
      )}
      {interact?.selectedId && (
        <Distances
          size={Math.max(4, Math.max(L, H) / 34)}
          lines={wallDistances(room, side, interact.selectedId, lookup).map((l) => ({ ...l, y1: H - l.y1, y2: H - l.y2 }))}
        />
      )}
    </svg>
  );
}
