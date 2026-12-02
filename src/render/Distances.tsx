import { useNarrow } from '../components/ui';
import type { Distance } from '../model/arrange';
import { formatIn } from '../model/geometry';

const INK = 'hsl(168, 70%, 22%)';

/** Measured lines from the selected thing to whatever is nearest on each side. */
export function Distances({ lines, size: base }: { lines: Distance[]; size: number }) {
  // The drawing is small on a phone, so the numbers take up more of it.
  const size = base * (useNarrow() ? 1.6 : 1);
  return (
    <g data-ui data-distances pointerEvents="none" stroke={INK} strokeWidth={size * 0.1} fontSize={size} fontFamily="'Jost Variable', Futura, sans-serif" fontWeight={600} textAnchor="middle">
      {lines.map((l, i) => {
        const flat = l.y1 === l.y2, t = size * 0.35;
        const mx = (l.x1 + l.x2) / 2, my = (l.y1 + l.y2) / 2;
        return (
          <g key={i}>
            <path d={flat
              ? `M${l.x1} ${l.y1}H${l.x2}M${l.x1} ${l.y1 - t}v${t * 2}M${l.x2} ${l.y1 - t}v${t * 2}`
              : `M${l.x1} ${l.y1}V${l.y2}M${l.x1 - t} ${l.y1}h${t * 2}M${l.x1 - t} ${l.y2}h${t * 2}`} fill="none" />
            <text
              x={flat ? mx : mx + size * 0.5} y={flat ? my - size * 0.45 : my + size * 0.35} textAnchor={flat ? 'middle' : 'start'}
              fill={INK} stroke="hsla(0, 0%, 100%, 0.94)" strokeWidth={size * 0.34} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}
            >{formatIn(l.length)}</text>
          </g>
        );
      })}
    </g>
  );
}
