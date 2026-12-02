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
} as const;

export const Icon = ({ name, size = 20, fill }: { name: keyof typeof PATHS; size?: number; fill?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={name === 'more' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);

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
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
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
export function NumberField({ label, value, onChange, suffix, prefix, min = 0, max, step = 'any', placeholder, hint, required }: {
  label: string; value: number | undefined; onChange: (n: number | undefined) => void;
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
          type="number" inputMode="decimal" value={text} min={min} max={max} step={step} placeholder={placeholder}
          onFocus={() => { focused.current = true; }}
          onChange={(e) => { setText(e.target.value); read(e.target.value); }}
          onBlur={() => { focused.current = false; setText(value === undefined ? '' : String(Math.round(value * 100) / 100)); }}
        />
        {suffix && <span aria-hidden="true">{suffix}</span>}
      </span>
    </Field>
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
  label: string; value: T; options: { value: T; label: string; disabled?: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} disabled={!!o.disabled} title={o.disabled} onClick={() => onChange(o.value)}>{o.label}</button>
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
