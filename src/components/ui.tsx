import { Component, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { toHsl, toInputColor } from '../model/color';

/* ---------- Icons ---------- */

const PATHS = {
  undo: 'M9 7H4V2M4 7c2-3 5-4.500 8.500-4.500A7.500 7.500 0 1 1 5 13',
  redo: 'M15 7h5V2M20 7c-2-3-5-4.500-8.500-4.500A7.500 7.500 0 1 0 19 13',
  close: 'M5 5l14 14M19 5L5 19',
  plus: 'M12 4v16M4 12h16',
  minus: 'M4 12h16',
  star: 'M12 3l2.700 5.800 6.300.800-4.600 4.400 1.200 6.300L12 17.200 6.400 20.300l1.200-6.300L3 9.600l6.300-.800z',
  link: 'M14 4h6v6M20 4l-9 9M10 5H5v14h14v-5',
  edit: 'M4 20l1-5L16 4l4 4L9 19z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  turn: 'M20 12a8 8 0 1 1-2.500-5.800M20 3v5h-5',
  down: 'M6 9l6 6 6-6',
  more: 'M5 12h.010M12 12h.010M19 12h.010',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 9h.010',
  warn: 'M12 4l9 16H3zM12 10v4M12 17h.010',
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5',
  check: 'M5 12.500l4.500 4.500L19 7',
  turnLeft: 'M4 12a8 8 0 1 0 2.500-5.800M4 3v5h5',
  flip: 'M12 3v18M8.500 7v10L3 17zM15.500 7v10l5.500 0z',
  unlock: 'M6 11h12v9H6zM8.500 11V7.500a3.500 3.500 0 0 1 6.700-1.400',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  ruler: 'M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l2 2M13 6l2 2',
  share: 'M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2',
  layers: 'M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5',
  house: 'M3 11l9-7 9 7M6 9v11h12V9M10 20v-6h4v6',
  rooms: 'M3 11l9-7 9 7M6 9v11h12V9M12 11v6M9 14h6',
  door: 'M6 20V4h12v16M3 20h18M14.500 12h.010',
  window: 'M5 4h14v16H5zM12 4v16M5 12h14M3 20h18',
  plan: 'M4 4h16v16H4zM13 4v6M13 14v6M4 13h5',
  walls: 'M4 4h16v16H4zM8 8h8v8H8z',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  compare: 'M12 4v16M8 20h8M5 7h14M5 7l-3 7h6zM19 7l-3 7h6z',
  texture: 'M4 4h16v16H4zM4 12l8-8M4 20L20 4M12 20l8-8',
  import: 'M12 4v11M8 11l4 4 4-4M4 16v4h16v-4',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  grid: 'M4 4h16v16H4zM12 4v16M4 12h16',
  half: 'M4 4h16v16H4zM4 12h16M12 4v8M8 12v8M16 12v8',
  diagonal: 'M4 4h16v16H4zM12 4l8 8-8 8-8-8z',
  checker: 'M4 4h16v16H4z',
} as const;
export type IconName = keyof typeof PATHS;

export const Icon = ({ name, size = 20, fill }: { name: IconName; size?: number; fill?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={name === 'more' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={PATHS[name]} />
    {name === 'checker' && <path d="M4 4h8v8H4zM12 12h8v8h-8z" fill="currentColor" stroke="none" />}
  </svg>
);

/** An icon with a tooltip, which is also its name for screen readers. */
export function IconButton({ icon, label, onClick, pressed, disabled, className = '', size = 18, fill, type = 'button' }: {
  icon: IconName; label: string; onClick?: () => void; pressed?: boolean; disabled?: boolean; className?: string; size?: number; fill?: boolean; type?: 'button' | 'submit';
}) {
  return (
    <button type={type} className={`icon-btn ${className}`} aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
      <Icon name={icon} size={size} fill={fill} />
    </button>
  );
}

/* ---------- Layout helpers ---------- */

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (cb) => { const m = matchMedia(query); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); },
    () => matchMedia(query).matches,
  );
}
export const useNarrow = () => useMedia('(max-width: 799px)');

export function Dialog({ title, onClose, children, footer, size = 'side' }: {
  title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; size?: 'side' | 'wide';
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const el = ref.current!;
    if (!el.open) el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref} className={`dialog ${size}`} aria-labelledby={titleId}
      onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onClose(); } }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}
    >
      <div className="dialog-in">
        <header>
          <h2 id={titleId}>{title}</h2>
          <IconButton icon="close" label="Close" size={20} onClick={onClose} />
        </header>
        <div className="dialog-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </dialog>
  );
}

/* ---------- Form fields ---------- */

export function Field({ label, hint, children, wide }: { label: string; hint?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`field${wide ? ' wide' : ''}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

/** A number box that lets you clear it and retype without fighting back. */
export function NumberField({ label, value, onChange, suffix, prefix, min = 0, max, step = 'any', placeholder, hint, required, chars = 5 }: {
  label: string; value: number | undefined; onChange: (n: number | undefined) => void;
  /** Room for this many digits. */
  chars?: number;
  suffix?: string; prefix?: string; min?: number; max?: number; step?: number | 'any'; placeholder?: string; hint?: ReactNode; required?: boolean;
}) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setText(value === undefined ? '' : String(Math.round(value * 100) / 100)); }, [value]);
  const read = (t: string) => {
    if (t.trim() === '') { if (!required) onChange(undefined); return; }
    const n = Number(t);
    if (Number.isFinite(n) && n >= min && (max === undefined || n <= max)) onChange(n);
  };
  return (
    <Field label={label} hint={hint}>
      <span className="affix">
        {prefix && <span aria-hidden="true">{prefix}</span>}
        <input
          className="num" style={{ width: `calc(${chars}ch + 22px)` }} type="number" inputMode="decimal" value={text} min={min} max={max} step={step} placeholder={placeholder}
          onFocus={() => { focused.current = true; }}
          onChange={(e) => { setText(e.target.value); read(e.target.value); }}
          onBlur={() => { focused.current = false; setText(value === undefined ? '' : String(Math.round(value * 100) / 100)); }}
        />
        {suffix && <span aria-hidden="true">{suffix}</span>}
      </span>
    </Field>
  );
}

/** A small count with minus and plus. `auto` is the number used until someone picks their own. */
export function Stepper({ label, value, auto, unit, onChange, min = 0, max = 999 }: {
  label: string; value: number | undefined; auto: number; unit?: string; onChange: (n: number | undefined) => void; min?: number; max?: number;
}) {
  const shown = value ?? auto;
  const [text, setText] = useState<string | null>(null);
  const put = (n: number) => { const c = Math.min(max, Math.max(min, n)); onChange(c === auto ? undefined : c); };
  return (
    <span className="stepper" role="group" aria-label={label} data-own={value !== undefined && value !== auto ? '' : undefined}>
      <button type="button" aria-label={`Fewer: ${label}`} disabled={shown <= min} onClick={() => put(Math.ceil(shown) - 1)}><Icon name="minus" size={14} /></button>
      <input
        className="num" type="text" inputMode="decimal" aria-label={unit ? `${label}, ${unit}` : label} value={text ?? String(shown)}
        onFocus={(e) => e.target.select()}
        onChange={(e) => { setText(e.target.value); const n = Number(e.target.value); if (e.target.value.trim() === '') onChange(undefined); else if (Number.isFinite(n) && n >= min && n <= max) put(n); }}
        onBlur={() => setText(null)}
        onKeyDown={(e) => { const d = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); setText(null); put(shown + d); } }}
      />
      <button type="button" aria-label={`More: ${label}`} disabled={shown >= max} onClick={() => put(Math.floor(shown) + 1)}><Icon name="plus" size={14} /></button>
      {unit && <span className="unit" aria-hidden="true">{unit}</span>}
    </span>
  );
}

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (hsl: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <div className="field color-field" role="group" aria-label={label}>
      <span className="field-label">{label}</span>
      <span className="affix">
        <input type="color" aria-label={`${label}, color picker`} value={toInputColor(value)} onChange={(e) => onChange(toHsl(e.target.value))} />
        <input type="text" aria-label={`${label}, HSL or RGB value`} value={text} onChange={(e) => setText(e.target.value)} onBlur={() => { const c = toHsl(text, value); setText(c); if (c !== value) onChange(c); }} />
      </span>
    </div>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; onChange: (v: T) => void;
  /** With an icon, the label becomes a tooltip unless `text` keeps it on screen. */
  options: { value: T; label: string; disabled?: string; icon?: IconName; text?: boolean; /** Longer name, when the label is a letter. */ tip?: string }[];
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} disabled={!!o.disabled} aria-label={o.tip ?? o.label} title={o.disabled ? `${o.label}: ${o.disabled}` : o.tip ?? o.label} onClick={() => onChange(o.value)}>
          {o.icon && <Icon name={o.icon} size={18} />}{(!o.icon || o.text) && <span>{o.label}</span>}
        </button>
      ))}
    </div>
  );
}

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="crash">
        <h1>Something went wrong on this screen</h1>
        <p>Your saved work is still on this device. Reload to pick up where you left off.</p>
        <button className="btn primary" onClick={() => location.reload()}>Reload</button>
      </main>
    );
  }
}

export function download(name: string, content: string | Blob, type = 'application/json') {
  const blob = typeof content === 'string' ? new Blob([content], { type }) : content;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
