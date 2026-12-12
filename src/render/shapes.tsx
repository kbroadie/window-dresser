import type { ReactNode } from 'react';
import { shade } from '../model/color';
import type { Shape } from '../model/types';

/** Small front-on drawings for products without a photo, in inches. Each fills a box from 0,0 to w,h. */

export interface Look {
  /** Main color. */
  color: string;
  /** Face material: a pattern reference or the same color. */
  face: string;
  /** Which way it is made, for a kind that comes in more than one. */
  form?: string;
}

const LINE = 'hsla(165, 25%, 14%, 0.6)';
const SOFT = 'hsla(165, 25%, 14%, 0.28)';
const WHITE = 'hsl(60, 12%, 97%)';
const STEEL = 'hsl(200, 5%, 72%)';
const BRASS = 'hsl(42, 50%, 56%)';
const line = { stroke: LINE, strokeWidth: 0.35, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
const soft = { ...line, stroke: SOFT };

const doors = (w: number, target: number) => Math.max(1, Math.round(w / target));

export function frontView(shape: Shape, w: number, h: number, look: Look): ReactNode {
  const { color, face, form } = look;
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
          <circle cx={c} cy={h * 0.62} r={w * 1.15} fill="hsla(44, 95%, 78%, 0.2)" />
          <rect x={c - 1.4} width={2.8} height={h * 0.3} rx={1.4} fill={BRASS} {...line} strokeWidth={0.25} />
          <path d={`M${w * 0.26} ${h * 0.24}H${w * 0.74}L${w} ${h}H0Z`} fill={face} {...line} />
          <path d={`M${w * 0.4} ${h * 0.24}L${w * 0.31} ${h}M${w * 0.6} ${h * 0.24}L${w * 0.69} ${h}M${w * 0.17} ${h * 0.5}H${w * 0.83}M${w * 0.08} ${h * 0.76}H${w * 0.92}`} fill="none" {...soft} />
        </>
      );
    }
    case 'skylight':
      return <><rect width={w} height={h} rx={1} fill={color} {...line} /><rect x={1.5} y={1.5} width={w - 3} height={h - 3} rx={Math.min(w, h) * 0.18} fill="hsl(200, 52%, 82%)" {...soft} /><path d={`M${w * 0.24} ${h * 0.4}L${w * 0.44} ${h * 0.2}`} stroke={WHITE} strokeWidth={1} strokeLinecap="round" /></>;
    case 'towelBar':
      return <><rect x={1} y={h * 0.3} width={w - 2} height={h * 0.4} fill={color} {...line} /><rect width={h} height={h} rx={0.2} fill={color} {...line} /><rect x={w - h} width={h} height={h} rx={0.2} fill={color} {...line} /></>;
    case 'paperHolder':
      return <><rect width={w} height={h} rx={0.4} fill={color} {...line} /><rect x={w * 0.14} y={h * 0.2} width={w * 0.72} height={h * 0.7} rx={0.3} fill={WHITE} {...soft} /></>;
    case 'vent':
      return <><rect width={w} height={h} rx={0.3} fill={color} {...line} /><path d={Array.from({ length: Math.floor((w - 3) / 0.7) }, (_, i) => `M${1.6 + i * 0.7} ${h * 0.2}V${h * 0.8}`).join('')} stroke={LINE} strokeWidth={0.3} /></>;
    case 'ventHole':
      return <circle cx={w / 2} cy={h / 2} r={Math.min(w, h) / 2} fill="hsl(30, 5%, 12%)" {...line} />;
    case 'switch': case 'outlet': {
      const n = Math.max(1, Math.round((w - 0.9) / 1.82)), thin = { ...soft, strokeWidth: 0.12 };
      return <><rect width={w} height={h} rx={0.25} fill={color} {...line} strokeWidth={0.16} />{Array.from({ length: n }, (_, i) => {
        const x = w / 2 + (i - (n - 1) / 2) * 1.82, y = h / 2;
        if (shape === 'switch') return <g key={i}><rect x={x - 0.65} y={y - 1.3} width={1.3} height={2.6} rx={0.1} fill={shade(color, 3)} {...thin} /><path d={`M${x - 0.65} ${y}h1.3`} {...thin} /></g>;
        return <g key={i}>{[-0.77, 0.77].map((s) => <g key={s}><circle cx={x} cy={y + s} r={0.67} fill={shade(color, 3)} {...thin} /><path d={`M${x - 0.25} ${y + s - 0.25}v.34M${x + 0.25} ${y + s - 0.22}v.28`} stroke={LINE} strokeWidth={0.12} /></g>)}</g>;
      })}</>;
    }
    case 'heatLamp':
      return <><rect width={w} height={h * 0.3} rx={h * 0.1} fill={color} {...line} /><path d={`M${w * 0.19} ${h * 0.3}C${w * 0.22} ${h * 1.15} ${w * 0.78} ${h * 1.15} ${w * 0.81} ${h * 0.3}Z`} fill="hsl(8, 74%, 44%)" {...line} /></>;
    case 'cooler':
      return <><rect width={w} height={h} rx={0.6} fill={color} {...line} /><rect x={w * 0.04} y={h * 0.6} width={w * 0.76} height={h * 0.11} rx={h * 0.05} fill={shade(color, -8)} {...soft} /></>;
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
          <rect x={-0.5} width={w + 1} height={1.5} fill={WHITE} {...line} />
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
      if (form === 'top-freezer') return (
        <>
          <rect width={w} height={h} rx={0.8} fill={color} {...line} />
          <path d={`M${w * 0.05} ${h * 0.345}L${w * 0.13} ${h * 0.372}H${w * 0.87}L${w * 0.95} ${h * 0.345}Z`} fill={shade(color, -10)} {...soft} />
          <path d={`M0 ${h * 0.345}H${w}`} {...line} strokeWidth={0.7} />
          <rect x={w * 0.83} y={2.4} width={w * 0.11} height={0.8} fill={shade(color, -25)} />
        </>
      );
      return (
        <>
          <rect width={w} height={h} rx={0.8} fill={color} {...line} />
          <rect y={h * 0.573} width={w} height={h * 0.027} fill="hsl(200, 6%, 20%)" />
          <path d={`M${w / 2} 0V${h * 0.573}`} fill="none" {...line} strokeWidth={0.6} />
        </>
      );
    case 'range':
      if (form === 'slide-in') return (
        <>
          <rect y={h - 2} x={1} width={w - 2} height={2} fill="hsl(200, 6%, 14%)" />
          <rect width={w} height={h - 1.1} fill="hsl(200, 8%, 10%)" {...line} />
          {[0.07, 0.165, 0.26, 0.82, 0.92].map((k) => <circle key={k} cx={w * k} cy={2.8} r={1.2} fill="hsl(200, 6%, 24%)" />)}
          <rect x={w * 0.34} y={1.7} width={w * 0.3} height={2.2} fill="hsl(200, 8%, 5%)" /><rect x={w * 0.45} y={2.4} width={w * 0.1} height={0.7} fill="hsl(200, 20%, 86%)" />
          <rect y={5.4} width={w} height={3.2} fill={color} {...soft} /><rect y={6.7} width={w} height={1.5} fill={shade(color, 10)} />
          <rect x={w * 0.17} y={12} width={w * 0.66} height={h * 0.26} fill="hsl(200, 6%, 20%)" />
          <rect y={h - 6.1} width={w} height={5} fill={color} {...soft} />
        </>
      );
      if (form === 'guard') return (
        <>
          <rect y={0.8} width={w} height={h - 0.8} fill={color} {...line} />
          <rect width={w} height={1.8} fill="hsl(200, 6%, 14%)" />
          {[0.16, 0.29, 0.5, 0.71, 0.84].map((k) => <circle key={k} cx={w * k} cy={3.7} r={1.25} fill={shade(color, 8)} {...line} strokeWidth={0.3} />)}
          <rect y={8.6} width={w} height={h * 0.49} fill="hsl(200, 8%, 10%)" />
          <rect x={w * 0.17} y={12} width={w * 0.66} height={h * 0.27} fill="hsl(200, 6%, 20%)" />
          <path d={`M1 7h${w - 2}`} stroke={shade(color, 10)} strokeWidth={1.3} strokeLinecap="round" />
          <path d={`M0 ${h - 6.2}H${w}`} {...line} strokeWidth={0.8} />
        </>
      );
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
    case 'microwave':
    case 'dishwasher':
      if (form === 'pocket') return (
        <>
          <rect x={0.3} y={0.3} width={w - 0.6} height={h - 2.6} fill={color} {...line} />
          <rect x={1.2} y={h - 2.3} width={w - 2.4} height={2.1} fill="hsl(200, 6%, 14%)" />
          <rect x={w * 0.06} y={2.2} width={w * 0.88} height={2.1} fill={shade(color, -18)} {...soft} />
          <rect x={w * 0.28} y={2.2} width={w * 0.44} height={2.1} fill={shade(color, 8)} {...soft} /><rect x={w * 0.46} y={2.8} width={w * 0.08} height={0.8} fill="hsl(200, 6%, 14%)" />
          <rect x={w * 0.44} y={h - 6.4} width={w * 0.12} height={1} fill="hsl(224, 52%, 27%)" />
        </>
      );
      return (
        <>
          <rect x={0.3} y={1.6} width={w - 0.6} height={h - 5.5} fill={color} {...line} />
          <path d={`M${w * 0.15} 5h${w * 0.7}`} stroke={shade(color, -25)} strokeWidth={1} strokeLinecap="round" />
        </>
      );
    case 'washer':
    case 'dryer':
      if (form === 'stacked') return (
        <>
          <rect width={w} height={h} rx={0.6} fill={color} {...line} />
          <rect x={2.5} y={2.5} width={w - 5} height={h * 0.3} rx={0.6} fill={shade(color, 3)} {...line} />
          <path d={`M0 ${h * 0.37}H${w}M0 ${h * 0.44}H${w}M0 ${h * 0.54}H${w}`} {...line} />
          {[0.18, 0.4, 0.64, 0.84].map((k) => <circle key={k} cx={w * k} cy={h * 0.405} r={1} fill={shade(color, -20)} {...soft} />)}
        </>
      );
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
          <circle cx={w / 2} cy={h * 0.65} r={w} fill="hsla(44, 95%, 78%, 0.16)" />
          <ellipse cx={w / 2} cy={h * 0.65} rx={w / 2} ry={h * 0.35} fill={face} {...line} />
        </>
      );
    case 'cabinetTall':
      return (
        <>
          <rect width={w} height={h - 4} fill={color} {...line} /><rect x={1} y={h - 4} width={w - 2} height={4} fill={shade(color, -35)} />
          {[0, 1].map((i) => <rect key={i} x={(w / 2) * i + 0.8} y={0.8} width={w / 2 - 1.6} height={h - 5.6} fill={face} {...soft} />)}
          <path d={`M${w / 2 - 2} ${h * 0.45}v5M${w / 2 + 2} ${h * 0.45}v5`} stroke={BRASS} strokeWidth={0.7} strokeLinecap="round" />
        </>
      );
    case 'sofa': case 'armchair': {
      const arm = Math.min(7, w * 0.14), leg = h * 0.18, seat = h * 0.48, n = shape === 'sofa' ? doors(w - arm * 2, 26) : 1, cw = (w - arm * 2) / n;
      return (
        <>
          <path d={`M${arm} ${h - leg}v${leg}M${w - arm} ${h - leg}v${leg}`} stroke="hsl(24, 38%, 32%)" strokeWidth={1.6} />
          <rect x={arm * 0.6} width={w - arm * 1.2} height={h - leg} rx={2.5} fill={shade(color, -5)} {...line} />
          {Array.from({ length: n }, (_, i) => <g key={i}><rect x={arm + i * cw} y={1.5} width={cw} height={seat} rx={2} fill={color} {...soft} /><rect x={arm + i * cw} y={seat} width={cw} height={h * 0.2} rx={1.6} fill={shade(color, 5)} {...soft} /></g>)}
          <rect y={h * 0.3} width={arm} height={h * 0.7 - leg} rx={2} fill={shade(color, -8)} {...line} /><rect x={w - arm} y={h * 0.3} width={arm} height={h * 0.7 - leg} rx={2} fill={shade(color, -8)} {...line} />
        </>
      );
    }
    case 'coffeeTable': case 'diningTable': case 'desk':
      return <><path d={`M${w * 0.08} 1.5L${w * 0.04} ${h}h1.800l${w * 0.05} ${1.5 - h}zM${w * 0.92} 1.500L${w * 0.96} ${h}h-1.800l${-w * 0.05} ${1.5 - h}z`} fill={shade(color, -8)} {...line} />{shape === 'desk' && <rect x={w * 0.55} y={1.6} width={w * 0.36} height={h * 0.2} fill={face} {...soft} />}<rect width={w} height={1.8} rx={0.6} fill={color} {...line} /></>;
    case 'chair':
      return <><path d={`M${w * 0.14} 0V${h}M${w * 0.86} 0V${h}`} stroke={shade(color, -8)} strokeWidth={1.4} strokeLinecap="round" /><rect x={w * 0.1} y={1} width={w * 0.8} height={h * 0.22} rx={1.5} fill={color} {...line} /><rect y={h * 0.54} width={w} height={2.2} rx={0.8} fill={shade(color, 6)} {...line} /></>;
    case 'bed':
      return <><rect width={w} height={h * 0.86} rx={1.5} fill={face} {...line} /><rect x={w * 0.03} y={h * 0.4} width={w * 0.94} height={h * 0.44} rx={3} fill="hsl(44, 20%, 93%)" {...soft} /><rect x={w * 0.08} y={h * 0.28} width={w * 0.38} height={h * 0.2} rx={3} fill={WHITE} {...soft} /><rect x={w * 0.54} y={h * 0.28} width={w * 0.38} height={h * 0.2} rx={3} fill={WHITE} {...soft} /><path d={`M2 ${h * 0.84}V${h}M${w - 2} ${h * 0.84}V${h}`} stroke={shade(color, -10)} strokeWidth={2} /></>;
    case 'nightstand': case 'dresser': {
      const leg = h * 0.18, n = shape === 'dresser' ? doors(w, 28) : 1, rows = h - leg > 22 ? 3 : 2, dw = w / n, dh = (h - leg - 1) / rows;
      return (
        <>
          <path d={`M2.5 ${h - leg}L1.500 ${h}M${w - 2.5} ${h - leg}L${w - 1.5} ${h}`} stroke={shade(color, -10)} strokeWidth={1.4} />
          <rect width={w} height={h - leg} rx={0.6} fill={color} {...line} />
          {Array.from({ length: n * rows }, (_, i) => { const x = (i % n) * dw, y = 1 + Math.floor(i / n) * dh; return <g key={i}><rect x={x + 0.8} y={y} width={dw - 1.6} height={dh - 0.8} fill={face} {...soft} /><circle cx={x + dw / 2} cy={y + dh / 2 - 0.4} r={0.6} fill={BRASS} /></g>; })}
        </>
      );
    }
    case 'bookcase': {
      const n = doors(h, 13);
      return <><rect width={w} height={h} fill={color} {...line} />{Array.from({ length: n }, (_, i) => <rect key={i} x={1} y={1 + (i * (h - 1)) / n} width={w - 2} height={(h - 1) / n - 1} fill={shade(color, -14)} {...soft} />)}{Array.from({ length: n }, (_, i) => <path key={i} d={`M${4 + ((i * 7) % 11)} ${((i + 1) * (h - 1)) / n - 4}h9`} stroke={['hsl(184, 34%, 42%)', 'hsl(42, 60%, 55%)', 'hsl(14, 50%, 48%)'][i % 3]} strokeWidth={7} />)}</>;
    }
    case 'tv':
      return <><rect width={w} height={h} rx={0.6} fill="hsl(220, 6%, 12%)" {...line} /><rect x={0.7} y={0.7} width={w - 1.4} height={h - 1.8} fill="hsl(215, 14%, 20%)" /><path d={`M${w * 0.1} ${h * 0.8}L${w * 0.45} 2`} stroke="hsla(0, 0%, 100%, 0.12)" strokeWidth={4} /></>;
    case 'rug': case 'art':
      return <><rect width={w} height={h} fill={shape === 'art' ? 'hsl(24, 38%, 30%)' : color} {...line} /><rect x={1.4} y={1.4} width={w - 2.8} height={h - 2.8} fill={shape === 'art' ? WHITE : face} {...soft} />{shape === 'art' && <><circle cx={w * 0.42} cy={h * 0.42} r={Math.min(w, h) * 0.2} fill={color} /><path d={`M${w * 0.18} ${h * 0.7}h${w * 0.64}`} stroke={shade(color, -22)} strokeWidth={h * 0.06} /></>}</>;
    case 'plant': {
      const pot = h * 0.24, c = w / 2;
      return <>{[-60, -38, -16, 10, 34, 58].map((a, i) => <path key={a} transform={`rotate(${a} ${c} ${h - pot})`} d={`M${c} ${h - pot}Q${c - w * 0.16} ${h * 0.4} ${c} ${h * (0.04 + Math.abs(a) * 0.004)}Q${c + w * 0.16} ${h * 0.4} ${c} ${h - pot}`} fill={shade(color, i % 2 ? 6 : -4)} {...soft} />)}<path d={`M${c - w * 0.24} ${h - pot}h${w * 0.48}l${-w * 0.05} ${pot}h${-w * 0.38}z`} fill="hsl(20, 30%, 84%)" {...line} /></>;
    }
    case 'floorLamp': case 'tableLamp': {
      const c = w / 2, sh = shape === 'floorLamp' ? h * 0.2 : h * 0.46;
      return <><circle cx={c} cy={sh * 0.6} r={w * 0.8} fill="hsla(44, 95%, 78%, 0.2)" />{shape === 'floorLamp' ? <path d={`M${c} ${sh}V${h}`} stroke={color} strokeWidth={1} /> : <path d={`M${c - 1.2} ${sh}h2.400c0 ${h * 0.12} ${w * 0.22} ${h * 0.2} ${w * 0.12} ${h - sh}h${-w * 0.24 - 2.4}c${-w * 0.1} ${-(h - sh) * 0.7} ${w * 0.12} ${-(h - sh) * 0.8} ${w * 0.12} ${-(h - sh)}`} fill={color} {...line} />}<path d={`M${w * 0.2} 0H${w * 0.8}L${w} ${sh}H0Z`} fill="hsl(44, 40%, 92%)" {...line} />{shape === 'floorLamp' && <rect x={w * 0.15} y={h - 1.2} width={w * 0.7} height={1.2} fill={color} />}</>;
    }
    case 'curtain':
      return <><rect width={w} height={1.2} rx={0.6} fill={BRASS} />{[0, 1].map((side) => Array.from({ length: 4 }, (_, i) => <rect key={`${side}${i}`} x={side ? w - (i + 1) * w * 0.075 : i * w * 0.075} y={1.2} width={w * 0.075} height={h - 1.2} fill={shade(color, i % 2 ? -5 : 2)} {...soft} />))}</>;
    default:
      return <><rect width={w} height={h} fill={color} {...line} /><path d={`M0 0L${w} ${h}M${w} 0L0 ${h}`} {...soft} /></>;
  }
}
