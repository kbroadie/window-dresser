import { useRef, type PointerEvent } from 'react';
import { NORTH } from '../data/house';

const POINTS = ['up', 'up and to the right', 'right', 'down and to the right', 'down', 'down and to the left', 'left', 'up and to the left'];

/** From a corner, where it goes to next: the corner a quarter turn on. */
const corner = (turn: number, by: number) => Math.round((turn - 45) / 90) * 90 + 45 + by;

/** Turns the house as seen from above. Click to look from the next corner, or drag the needle around. */
export function Compass({ turn, onTurn, letter = true }: { /** Degrees clockwise. */ turn: number; onTurn: (deg: number) => void; /** Mark north with an N. */ letter?: boolean }) {
  const needle = turn + NORTH;
  const start = useRef<{ x: number; y: number } | null>(null);
  /** The click that ends a drag shouldn't add another turn. */
  const dragged = useRef(false);
  const aim = (e: PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), deg = (Math.atan2(e.clientX - r.x - r.width / 2, r.y + r.height / 2 - e.clientY) * 180) / Math.PI - NORTH, square = Math.round(deg / 45) * 45;
    return Math.abs(((deg - square + 540) % 360) - 180) < 8 ? square : deg;
  };
  return (
    <button
      type="button" className="compass-dial" title="Look from the next corner" aria-label={`Turn the house. North points ${POINTS[((Math.round(needle / 45) % 8) + 8) % 8]}.`}
      onPointerDown={(e) => { if (e.button !== 0) return; dragged.current = false; start.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => {
        const s = start.current;
        if (!s || (!dragged.current && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 8)) return;
        dragged.current = true;
        onTurn(aim(e));
      }}
      onPointerUp={() => { start.current = null; }} onPointerCancel={() => { start.current = null; }}
      onClick={(e) => { if (dragged.current && e.detail) dragged.current = false; else onTurn(corner(turn, 90)); }}
      onKeyDown={(e) => { const by = { ArrowRight: 90, ArrowLeft: -90 }[e.key]; if (by) { e.preventDefault(); e.stopPropagation(); onTurn(corner(turn, by)); } }}
    >
      <svg viewBox="-26 -26 52 52" aria-hidden="true">
        <path className="ticks" d="M0 -25v4M0 25v-4M-25 0h4M25 0h-4" />
        <g transform={`rotate(${needle})`}>
          <path className="north" d={letter ? 'M0 -8L5 5H-5z' : 'M0 -18L5.500 0H-5.500z'} />
          <path className="south" d={letter ? 'M0 18L5 5H-5z' : 'M0 18L5.500 0H-5.500z'} />
          {letter && <text y={-10.5} textAnchor="middle" transform={`rotate(${-needle} 0 -14.500)`}>N</text>}
        </g>
      </svg>
    </button>
  );
}
