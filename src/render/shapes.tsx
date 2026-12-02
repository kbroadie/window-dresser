import type { ReactNode } from 'react';
import { lightness, shade } from '../model/color';
import type { Shape } from '../model/types';

/** Fixture drawings in inches. Each fills a box from 0,0 to w,h (front) or w,d (from above). */

export interface Look {
  /** Main color. */
  color: string;
  /** Face material: a pattern reference or the same color. */
  face: string;
  /** Countertop in the same room, when one is chosen. */
  top?: string;
  /** Not chosen yet, so drawn as a placeholder. */
  ghost?: boolean;
}

const LINE = 'hsla(165, 25%, 14%, 0.6)';
const SOFT = 'hsla(165, 25%, 14%, 0.28)';
const WHITE = 'hsl(60, 12%, 97%)';
const PORCELAIN = 'hsl(48, 14%, 95%)';
const STEEL = 'hsl(200, 5%, 72%)';
const BRASS = 'hsl(42, 50%, 56%)';
const line = { stroke: LINE, strokeWidth: 0.35, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
const soft = { ...line, stroke: SOFT };

const doors = (w: number, target: number) => Math.max(1, Math.round(w / target));

export function frontView(shape: Shape, w: number, h: number, look: Look): ReactNode {
  const { color, face } = look;
  switch (shape) {
    case 'vanity': {
      const leg = Math.min(7, h * 0.2), topH = 1.5, bodyH = h - leg - topH;
      const n = doors(w - 2, 15), pad = 1.6, dw = (w - 2 - pad) / n - pad;
      return (
        <>
          <path d={`M2.2 ${h - leg}h2.2l-.9 ${leg}h-.9zM${w - 4.4} ${h - leg}h2.2l-.4 ${leg}h-.9z`} fill={shade(color, -10)} {...line} />
          <rect x={1} y={topH} width={w - 2} height={bodyH} fill={color} {...line} />
          {Array.from({ length: n }, (_, i) => {
            const x = 1 + pad + i * (dw + pad), y = topH + pad;
            const knob = i < n / 2 ? x + dw - 1.3 : x + 1.3;
            return (
              <g key={i}>
                <rect x={x} y={y} width={dw} height={bodyH - pad * 2} fill={shade(color, 4)} {...soft} />
                <rect x={x + 1.3} y={y + 1.3} width={dw - 2.6} height={bodyH - pad * 2 - 2.6} fill={face} {...soft} />
                <circle cx={knob} cy={y + (bodyH - pad * 2) * 0.35} r={0.6} fill={BRASS} {...line} strokeWidth={0.2} />
              </g>
            );
          })}
          <rect width={w} height={topH} rx={0.3} fill={WHITE} {...line} />
        </>
      );
    }
    case 'toilet': {
      const c = w / 2, tankH = h * 0.47;
      return (
        <>
          <path d={`M${c - 4.6} ${h}C${c - 4.8} ${h * 0.82} ${c - 6.8} ${h * 0.72} ${c - 7} ${h * 0.54}H${c + 7}C${c + 6.8} ${h * 0.72} ${c + 4.8} ${h * 0.82} ${c + 4.6} ${h}Z`} fill={shade(color, -3)} {...line} />
          <path d={`M${c - w * 0.44} ${1.6}H${c + w * 0.44}L${c + w * 0.41} ${tankH}H${c - w * 0.41}Z`} fill={color} {...line} />
          <rect x={c - w * 0.47} width={w * 0.94} height={1.8} rx={0.6} fill={color} {...line} />
          <rect x={c - 7.3} y={tankH - 0.2} width={14.6} height={2.6} rx={1.2} fill={color} {...line} />
          <rect x={c - w * 0.36} y={4} width={2.8} height={0.8} rx={0.4} fill={STEEL} {...line} strokeWidth={0.2} />
        </>
      );
    }
    case 'tub':
      return (
        <>
          <rect x={0.4} y={1.4} width={w - 0.8} height={h - 1.4} fill={shade(color, -3)} {...line} />
          <rect x={w * 0.06} y={h * 0.32} width={w * 0.88} height={h * 0.48} rx={1} fill="none" {...soft} />
          <rect width={w} height={2} rx={0.8} fill={color} {...line} />
        </>
      );
    case 'tubDoor': {
      const metal = BRASS;
      return (
        <>
          <rect x={0.8} y={2} width={w * 0.53} height={h - 3} fill="hsla(188, 35%, 88%, 0.26)" stroke="hsla(188, 25%, 45%, 0.55)" strokeWidth={0.3} />
          <rect x={w * 0.47} y={2} width={w * 0.53 - 0.8} height={h - 3} fill="hsla(188, 35%, 92%, 0.24)" stroke="hsla(188, 25%, 45%, 0.55)" strokeWidth={0.3} />
          <path d={`M${w * 0.08} ${h * 0.62}L${w * 0.3} ${h * 0.12}M${w * 0.13} ${h * 0.68}L${w * 0.38} ${h * 0.12}`} stroke="hsla(0, 0%, 100%, 0.5)" strokeWidth={0.8} />
          <rect width={w} height={1.8} rx={0.5} fill={metal} {...line} />
          <rect y={h - 1.1} width={w} height={1.1} fill={metal} {...line} strokeWidth={0.25} />
          <rect width={0.9} height={h} fill={metal} {...line} strokeWidth={0.2} />
          <rect x={w - 0.9} width={0.9} height={h} fill={metal} {...line} strokeWidth={0.2} />
          <rect x={w * 0.57} y={h * 0.48} width={w * 0.3} height={0.9} rx={0.45} fill={metal} {...line} strokeWidth={0.25} />
        </>
      );
    }
    case 'trim': {
      const c = w / 2;
      return (
        <>
          <path d={`M${c} 1.2V3.4`} stroke={color} strokeWidth={1.1} strokeLinecap="round" />
          <path d={`M${c - 3.6} 5.4Q${c} 1.6 ${c + 3.6} 5.4Z`} fill={color} {...line} />
          <circle cx={c} cy={h * 0.56} r={3.4} fill={color} {...line} />
          <circle cx={c} cy={h * 0.56} r={1.3} fill={shade(color, 8)} {...line} />
          <rect x={c - 0.45} y={h * 0.56} width={0.9} height={4} rx={0.45} fill={shade(color, 6)} {...line} strokeWidth={0.25} />
          <path d={`M${c - 1.5} ${h - 4}h3l.4 3.6h-3.8z`} fill={color} {...line} />
        </>
      );
    }
    case 'faucet': {
      const c = w / 2;
      return (
        <>
          <rect x={w * 0.12} y={h - 0.6} width={w * 0.76} height={0.6} rx={0.3} fill={color} {...line} strokeWidth={0.2} />
          <path d={`M${c - 0.8} ${h - 0.6}V${h * 0.3}Q${c - 0.8} 0.6 ${c} 0.6T${c + 0.8} ${h * 0.3}V${h - 0.6}Z`} fill={color} {...line} strokeWidth={0.25} />
          <rect x={c - 0.6} y={h * 0.4} width={1.2} height={h * 0.2} rx={0.5} fill={shade(color, -10)} />
          <path d={`M${c + 0.8} ${h * 0.55}h1.9`} stroke={color} strokeWidth={0.8} strokeLinecap="round" />
        </>
      );
    }
    case 'mirror': {
      const round = Math.abs(w - h) < 0.6, f = 0.8;
      const glass = 'hsl(186, 18%, 86%)';
      const r = Math.min(w, h) / 2;
      return (
        <>
          {round ? (
            <>
              <circle cx={w / 2} cy={h / 2} r={r} fill={color} {...line} />
              <circle cx={w / 2} cy={h / 2} r={r - f} fill={glass} {...soft} />
            </>
          ) : (
            <>
              <rect width={w} height={h} rx={1.2} fill={color} {...line} />
              <rect x={f} y={f} width={w - f * 2} height={h - f * 2} rx={0.8} fill={glass} {...soft} />
            </>
          )}
          <path d={`M${w * 0.28} ${h * 0.62}L${w * 0.6} ${h * 0.22}M${w * 0.38} ${h * 0.68}L${w * 0.72} ${h * 0.28}`} stroke="hsla(0, 0%, 100%, 0.75)" strokeWidth={1.1} strokeLinecap="round" />
        </>
      );
    }
    case 'sconce': {
      const c = w / 2;
      return (
        <>
          {!look.ghost && <circle cx={c} cy={h * 0.62} r={w * 1.15} fill="hsla(44, 95%, 78%, 0.2)" />}
          <rect x={c - 1.4} width={2.8} height={h * 0.3} rx={1.4} fill={BRASS} {...line} strokeWidth={0.25} />
          <path d={`M${w * 0.26} ${h * 0.24}H${w * 0.74}L${w} ${h}H0Z`} fill={face} {...line} />
          <path d={`M${w * 0.4} ${h * 0.24}L${w * 0.31} ${h}M${w * 0.6} ${h * 0.24}L${w * 0.69} ${h}M${w * 0.17} ${h * 0.5}H${w * 0.83}M${w * 0.08} ${h * 0.76}H${w * 0.92}`} fill="none" {...soft} />
        </>
      );
    }
    case 'fan':
      return <rect width={w} height={h} rx={h * 0.45} fill={color} {...line} />;
    case 'cabinetBase': {
      const n = doors(w, 18), dw = w / n;
      return (
        <>
          <rect x={1} y={h - 4} width={w - 2} height={4} fill={shade(color, -35)} />
          <rect y={1.5} width={w} height={h - 5.5} fill={color} {...line} />
          {Array.from({ length: n }, (_, i) => (
            <g key={i}>
              <rect x={i * dw + 0.8} y={2.4} width={dw - 1.6} height={5.2} fill={face} {...soft} />
              <rect x={i * dw + 0.8} y={8.6} width={dw - 1.6} height={h - 13.6} fill={face} {...soft} />
              <path d={`M${i * dw + dw / 2 - 2} 5h4`} stroke={BRASS} strokeWidth={0.6} strokeLinecap="round" />
            </g>
          ))}
          <rect x={-0.5} width={w + 1} height={1.5} fill={look.top ?? WHITE} {...line} />
        </>
      );
    }
    case 'cabinetUpper': {
      const n = doors(w, 18), dw = w / n;
      return (
        <>
          <rect width={w} height={h} fill={color} {...line} />
          {Array.from({ length: n }, (_, i) => (
            <g key={i}>
              <rect x={i * dw + 0.8} y={0.8} width={dw - 1.6} height={h - 1.6} fill={face} {...soft} />
              <path d={`M${i * dw + (i % 2 ? 2.4 : dw - 2.4)} ${h - 6}v3`} stroke={BRASS} strokeWidth={0.6} strokeLinecap="round" />
            </g>
          ))}
        </>
      );
    }
    case 'sink':
      return <rect width={w} height={h} rx={1.5} fill="none" {...soft} strokeDasharray="1.2 1" />;
    case 'fridge':
      return (
        <>
          <rect width={w} height={h} rx={0.8} fill={color} {...line} />
          <path d={`M0 ${h * 0.66}H${w}M${w / 2} 0V${h * 0.66}`} fill="none" {...line} />
          <path d={`M${w / 2 - 1.8} ${h * 0.2}v${h * 0.3}M${w / 2 + 1.8} ${h * 0.2}v${h * 0.3}M${w * 0.25} ${h * 0.7}h${w * 0.5}`} stroke={shade(color, -25)} strokeWidth={0.9} strokeLinecap="round" />
        </>
      );
    case 'range':
      return (
        <>
          <rect y={0.8} width={w} height={h - 0.8} fill={color} {...line} />
          <rect width={w} height={1.4} fill="hsl(200, 6%, 20%)" />
          {[0.15, 0.32, 0.5, 0.68, 0.85].map((k) => <circle key={k} cx={w * k} cy={4} r={1.1} fill={shade(color, -25)} {...line} strokeWidth={0.2} />)}
          <rect x={w * 0.14} y={12} width={w * 0.72} height={h * 0.32} rx={0.8} fill="hsl(200, 8%, 22%)" {...soft} />
          <path d={`M${w * 0.1} 9h${w * 0.8}`} stroke={shade(color, -18)} strokeWidth={1} strokeLinecap="round" />
          <path d={`M0 ${h - 7}H${w}`} {...line} />
        </>
      );
    case 'hood':
      return (
        <>
          <rect x={w * 0.36} width={w * 0.28} height={h * 0.6} fill={color} {...line} />
          <path d={`M${w * 0.36} ${h * 0.55}H${w * 0.64}L${w} ${h * 0.88}V${h}H0V${h * 0.88}Z`} fill={color} {...line} />
        </>
      );
    case 'dishwasher':
      return (
        <>
          <rect x={0.3} y={1.6} width={w - 0.6} height={h - 5.5} fill={color} {...line} />
          <path d={`M${w * 0.15} 5h${w * 0.7}`} stroke={shade(color, -25)} strokeWidth={1} strokeLinecap="round" />
        </>
      );
    case 'washer':
    case 'dryer':
      return (
        <>
          <rect width={w} height={h} rx={1} fill={color} {...line} />
          <path d={`M0 6H${w}`} {...soft} />
          <circle cx={w * 0.8} cy={3} r={1.4} fill={shade(color, -15)} {...soft} />
          <circle cx={w / 2} cy={h * 0.55} r={w * 0.32} fill={shade(color, -12)} {...line} />
          <circle cx={w / 2} cy={h * 0.55} r={w * 0.23} fill={shape === 'washer' ? 'hsl(196, 22%, 68%)' : 'hsl(200, 6%, 34%)'} {...soft} />
        </>
      );
    case 'ceilingFan':
      return (
        <>
          <rect x={w / 2 - 0.6} width={1.2} height={h * 0.6} fill={BRASS} />
          <path d={`M0 ${h * 0.72}L${w / 2} ${h * 0.6}L${w} ${h * 0.72}V${h * 0.78}L${w / 2} ${h * 0.7}L0 ${h * 0.78}Z`} fill={color} {...line} />
          <ellipse cx={w / 2} cy={h * 0.76} rx={4} ry={h * 0.22} fill={BRASS} {...line} />
        </>
      );
    case 'ceilingLight':
      return (
        <>
          <rect x={w / 2 - 0.3} width={0.6} height={h * 0.35} fill={BRASS} />
          {!look.ghost && <circle cx={w / 2} cy={h * 0.65} r={w} fill="hsla(44, 95%, 78%, 0.16)" />}
          <ellipse cx={w / 2} cy={h * 0.65} rx={w / 2} ry={h * 0.35} fill={face} {...line} />
        </>
      );
    default:
      return <><rect width={w} height={h} fill={color} {...line} /><path d={`M0 0L${w} ${h}M${w} 0L0 ${h}`} {...soft} /></>;
  }
}

/** Seen from above, with the back edge along the top. */
export function topView(shape: Shape, w: number, d: number, look: Look): ReactNode {
  const { color } = look;
  const over = { fill: 'hsla(0, 0%, 100%, 0.3)', stroke: LINE, strokeWidth: 0.4, strokeDasharray: '2 1.4' };
  switch (shape) {
    case 'vanity':
      return (
        <>
          <rect width={w} height={d} rx={0.4} fill={WHITE} {...line} />
          <rect x={0.7} y={d - 1} width={w - 1.4} height={1.6} fill={color} {...line} strokeWidth={0.25} />
          <ellipse cx={w / 2} cy={d * 0.56} rx={Math.min(9, w * 0.32)} ry={d * 0.28} fill="hsl(190, 12%, 90%)" {...line} />
          <circle cx={w / 2} cy={d * 0.56} r={0.7} fill={STEEL} />
        </>
      );
    case 'toilet':
      return (
        <>
          <rect x={0} y={0.8} width={w} height={d * 0.27} rx={1} fill={color} {...line} />
          <path d={`M${w * 0.1} ${d * 0.3}H${w * 0.9}C${w} ${d * 0.6} ${w * 0.86} ${d} ${w / 2} ${d}S0 ${d * 0.6} ${w * 0.1} ${d * 0.3}Z`} fill={color} {...line} />
          <ellipse cx={w / 2} cy={d * 0.64} rx={w * 0.27} ry={d * 0.21} fill="hsl(190, 12%, 90%)" {...soft} />
        </>
      );
    case 'tub':
      return (
        <>
          <rect width={w} height={d} rx={0.6} fill={color} {...line} />
          <rect x={w * 0.05} y={d * 0.12} width={w * 0.9} height={d * 0.74} rx={d * 0.28} fill="hsl(190, 14%, 92%)" {...line} />
          <circle cx={w * 0.88} cy={d * 0.5} r={1} fill={STEEL} />
        </>
      );
    case 'tubDoor':
      return <><rect width={w} height={d} fill="hsla(188, 40%, 80%, 0.7)" {...line} strokeWidth={0.25} /><path d={`M0 ${d / 2}H${w}`} stroke={BRASS} strokeWidth={0.8} /></>;
    case 'trim':
      return <><rect x={w / 2 - 0.6} width={1.2} height={d} fill={color} {...line} strokeWidth={0.2} /><circle cx={w / 2} cy={d} r={2.2} fill={color} {...line} strokeWidth={0.25} /></>;
    case 'faucet':
      return <><rect x={w * 0.1} width={w * 0.8} height={1.8} rx={0.9} fill={color} {...line} strokeWidth={0.25} /><rect x={w / 2 - 0.7} y={0.8} width={1.4} height={d * 0.8} rx={0.7} fill={color} {...line} strokeWidth={0.25} /></>;
    case 'mirror':
      return <rect width={w} height={Math.max(1.2, d)} fill={color} {...line} strokeWidth={0.25} />;
    case 'sconce':
      return <><rect x={w / 2 - 0.5} width={1} height={d * 0.4} fill={BRASS} /><circle cx={w / 2} cy={d * 0.6} r={w / 2} fill={color} {...line} strokeWidth={0.25} /></>;
    case 'cabinetBase':
      return <><rect width={w} height={d} fill={look.top ?? WHITE} {...line} /><rect y={d - 0.6} width={w} height={1} fill={color} /></>;
    case 'cabinetUpper':
    case 'hood':
      return <rect width={w} height={d} {...over} />;
    case 'sink':
      return <><rect width={w} height={d} rx={1.5} fill={shade(color, -6)} {...line} /><rect x={1.5} y={1.5} width={w - 3} height={d - 3} rx={1.5} fill={shade(color, 3)} {...soft} /><circle cx={w / 2} cy={d / 2} r={1.4} fill={STEEL} /></>;
    case 'range':
      return (
        <>
          <rect width={w} height={d} fill={lightness(color) < 35 ? color : 'hsl(200, 6%, 26%)'} {...line} />
          {[[0.27, 0.3], [0.73, 0.3], [0.27, 0.72], [0.73, 0.72]].map(([x, y]) => <circle key={`${x}${y}`} cx={w * x} cy={d * y} r={3.6} fill="none" stroke="hsl(200, 6%, 62%)" strokeWidth={0.5} />)}
        </>
      );
    case 'dishwasher':
      return <rect x={0.3} width={w - 0.6} height={d} fill="none" {...soft} strokeDasharray="2 1.4" />;
    case 'fridge':
      return <><rect width={w} height={d} fill={color} {...line} /><path d={`M0 ${d - 3}H${w}M${w / 2} ${d - 3}V${d}`} {...line} /></>;
    case 'washer':
    case 'dryer':
      return <><rect width={w} height={d} rx={1} fill={color} {...line} /><circle cx={w / 2} cy={d * 0.55} r={w * 0.3} fill="none" {...soft} /></>;
    case 'fan':
      return <><circle cx={w / 2} cy={d / 2} r={w / 2} {...over} /><circle cx={w / 2} cy={d / 2} r={w / 4} fill="hsla(48, 90%, 90%, 0.6)" {...soft} /></>;
    case 'ceilingFan': {
      const r = w / 2;
      return (
        <g transform={`translate(${r} ${d / 2})`}>
          <circle r={r} fill="none" {...soft} strokeDasharray="2 1.6" />
          {[0, 72, 144, 216, 288].map((a) => <path key={a} transform={`rotate(${a})`} d={`M-1.6 -4L-2.8 ${-r + 1}Q0 ${-r - 1} 2.8 ${-r + 1}L1.6 -4Z`} fill={color} fillOpacity={0.8} {...soft} />)}
          <circle r={4} fill={BRASS} {...line} />
        </g>
      );
    }
    case 'ceilingLight':
      return <circle cx={w / 2} cy={d / 2} r={w / 2} {...over} fill="hsla(48, 90%, 88%, 0.55)" />;
    default:
      return <><rect width={w} height={d} fill={color} {...line} /><path d={`M0 0L${w} ${d}M${w} 0L0 ${d}`} {...soft} /></>;
  }
}

export const GHOST = 'hsl(160, 7%, 84%)';
export const EXISTING = PORCELAIN;
