import { useRef, type PointerEvent } from 'react';
import { NORTH } from '../data/rooms';
import { SIDES } from '../model/types';
import { asTurn, type Turn } from '../render/turn';
import { useStore } from '../store';

/** Where the needle points before the plan is turned. */
const START = SIDES.indexOf(NORTH) * 90;

const POINTS: Record<Turn, string> = { 0: 'up', 90: 'right', 180: 'down', 270: 'left' };

/** Turns every top-down view on the page. Click for a quarter turn, or drag the needle around. */
export function Compass({ letter = true, inline }: { /** Mark north with an N. */ letter?: boolean; /** In a row of buttons instead of over the drawing. */ inline?: boolean }) {
  const turn = useStore((s) => s.turn);
  const { setTurn } = useStore.getState();
  const needle = asTurn(turn + START);
  const start = useRef<{ x: number; y: number } | null>(null);
  /** The click that ends a drag shouldn't add another turn. */
  const dragged = useRef(false);
  const aim = (e: PointerEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return asTurn((Math.atan2(e.clientX - r.x - r.width / 2, r.y + r.height / 2 - e.clientY) * 180) / Math.PI - START);
  };
  return (
    <button
      type="button" className={`compass-dial${inline ? ' inline' : ''}`} title="Turn the plan" aria-label={`Turn the plan. North points ${POINTS[needle]}.`}
      onPointerDown={(e) => { if (e.button !== 0) return; dragged.current = false; start.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => {
        const s = start.current;
        if (!s || (!dragged.current && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 8)) return;
        dragged.current = true;
        const to = aim(e);
        if (to !== useStore.getState().turn) setTurn(to);
      }}
      onPointerUp={() => { start.current = null; }} onPointerCancel={() => { start.current = null; }}
      onClick={(e) => { if (dragged.current && e.detail) dragged.current = false; else setTurn(asTurn(turn + 90)); }}
      onKeyDown={(e) => { const by = { ArrowRight: 90, ArrowLeft: -90 }[e.key]; if (by) { e.preventDefault(); setTurn(asTurn(turn + by)); } }}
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
