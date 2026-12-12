import { Component, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { toHsl, toInputColor } from '../model/color';
import { Icon, type IconName } from './icons';

export { Icon, type IconName };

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

export function Dialog({ title, onClose, onBack, children, footer, size = 'side' }: {
  title: string; onClose: () => void; /** Back to what it was opened from. */ onBack?: () => void; children: ReactNode; footer?: ReactNode; size?: 'side' | 'wide' | 'menu';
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
          {onBack && <IconButton icon="left" label="Back" size={20} onClick={onBack} />}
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

export function Field({ label, hint, children, wide, bare }: { label: string; hint?: ReactNode; children: ReactNode; wide?: boolean; /** Name it for screen readers only. */ bare?: boolean }) {
  return (
    <label className={`field${wide ? ' wide' : ''}`}>
      <span className={bare ? 'sr' : 'field-label'}>{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

/** A number box that lets you clear it and retype without fighting back. */
export function NumberField({ label, value, onChange, suffix, prefix, min = 0, max, step = 'any', placeholder, hint, required, bare, lazy, chars = 5 }: {
  label: string; value: number | undefined; onChange: (n: number | undefined) => void;
  /** Room for this many digits. */
  chars?: number;
  /** Wait until you leave the box or press Enter, for numbers that move things around. */
  lazy?: boolean;
  suffix?: string; prefix?: string; min?: number; max?: number; step?: number | 'any'; placeholder?: string; hint?: ReactNode; required?: boolean; bare?: boolean;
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
    <Field label={label} hint={hint} bare={bare}>
      <span className="affix">
        {prefix && <span aria-hidden="true">{prefix}</span>}
        <input
          className="num" style={{ width: `calc(${chars}ch + 22px)` }} type="number" inputMode="decimal" value={text} min={min} max={max} step={step} placeholder={placeholder}
          onFocus={() => { focused.current = true; }}
          onChange={(e) => { setText(e.target.value); if (!lazy) read(e.target.value); }}
          onKeyDown={(e) => { if (lazy && e.key === 'Enter') { e.preventDefault(); read(text); } }}
          onBlur={() => { focused.current = false; if (lazy) read(text); setText(value === undefined ? '' : String(Math.round(value * 100) / 100)); }}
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

export interface Choice<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
  /** Drawn in place of an icon: a wall diagram, a swatch. */
  picture?: ReactNode;
  /** Keep the label on screen next to the icon. */
  text?: boolean;
  /** Longer name, when the label is short. */
  tip?: string;
  /** Why it can't be picked. */
  disabled?: string;
}

const ChoiceButton = <T extends string>({ o, on, onPick }: { o: Choice<T>; on: boolean; onPick: () => void }) => (
  <button type="button" aria-pressed={on} disabled={!!o.disabled} aria-label={o.tip ?? o.label} title={o.disabled ? `${o.label}: ${o.disabled}` : o.tip ?? o.label} onClick={onPick}>
    {o.picture ?? (o.icon && <Icon name={o.icon} size={18} />)}{((!o.icon && !o.picture) || o.text) && <span>{o.label}</span>}
  </button>
);

/** A few choices joined in one strip. */
export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T | ''; onChange: (v: T) => void; options: Choice<T>[] }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => <ChoiceButton key={o.value} o={o} on={value === o.value} onPick={() => onChange(o.value)} />)}
    </div>
  );
}

/** Many choices as icons that wrap, with the picked one spelled out beside the label. */
export function IconPicker<T extends string>({ label, value, options, onChange, children }: { label: string; value: T | ''; onChange: (v: T) => void; options: Choice<T>[]; children?: ReactNode }) {
  return (
    <div className="field wide" role="group" aria-label={label}>
      <span className="field-label">{label}: <span className="picked-name">{options.find((o) => o.value === value)?.label ?? 'not set'}</span></span>
      <div className="icon-grid">{options.map((o) => <ChoiceButton key={o.value} o={o} on={value === o.value} onPick={() => onChange(o.value)} />)}{children}</div>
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
