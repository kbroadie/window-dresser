import { useState } from 'react';
import { Dialog, Field, Icon } from '../components/ui';
import { completeOption, newId } from '../io/schema';
import { categoriesFor, put } from '../model/apply';
import { formatHsl, hslToRgb, parseColor, rgbToHsl, toInputColor, type Hsl } from '../model/color';
import { useStore } from '../store';

const round = (c: Hsl): Hsl => ({ h: Math.round(c.h), s: Math.round(c.s), l: Math.round(c.l), a: 1 });
/** Two paints stirred together, by how much of the second goes in. */
function stir(a: Hsl, b: Hsl, k: number): Hsl {
  const x = hslToRgb(a), y = hslToRgb(b);
  return round(rgbToHsl(...(x.map((v, i) => v + (y[i] - v) * k) as [number, number, number])));
}

/** Make a paint from a hex code or HSL numbers, or by stirring two together, and keep it with the wall paints for walls, ceilings and doors. */
export function PaintMixer({ onClose }: { onClose: () => void }) {
  const sel = useStore((s) => s.sel), project = useStore((s) => s.project);
  const [base, setBase] = useState<Hsl>({ h: 40, s: 20, l: 90, a: 1 }), [text, setText] = useState('hsl(40, 20%, 90%)');
  const [other, setOther] = useState(''), [much, setMuch] = useState(0), [name, setName] = useState('');
  const second = other ? parseColor(other) : null, mixed = second && much ? stir(base, second, much / 100) : base, color = formatHsl(mixed);
  const read = (t: string) => { setText(t); const c = parseColor(t.trim()); if (c) setBase(round(c)); };
  const set = (k: 'h' | 's' | 'l', v: number) => { const c = { ...base, [k]: v }; setBase(c); setText(formatHsl(c)); };
  const paints = !!sel && categoriesFor(project, sel).includes('Wall paint');
  const save = (onPicked: boolean) => {
    const s = useStore.getState(), o = completeOption({ id: newId('paint'), category: 'Wall paint', name: name.trim() || `Mixed ${color}`, store: 'Mixed', swatch: color, sample: true, price: 0, needsDetails: false, notes: `Mixed in Window Dresser: ${color}, ${toInputColor(color).toUpperCase()}.` });
    s.edit((p) => {
      const q = { ...p, catalog: [...p.catalog, o] };
      return (onPicked && s.sel && put(q, s.sel, s.scope, 'Wall paint', o.id)) || q;
    });
    s.say(onPicked ? `Painted with ${o.name}.` : `${o.name} is with the wall paints now, for walls, ceilings and doors.`, true);
    onClose();
  };
  const bad = text.trim() !== '' && !parseColor(text.trim());
  return (
    <Dialog title="Mix a paint" onClose={onClose}>
      <div className="mix-swatch" style={{ background: color }} role="img" aria-label={`The paint: ${color}`} />
      <p className="mix-codes"><output>{color}</output> <output>{toInputColor(color).toUpperCase()}</output></p>
      <Field label="Hex or HSL" hint={bad ? 'Type a hex code like #E8DCC8, or HSL like hsl(38, 40%, 85%).' : undefined}>
        <input value={text} onChange={(e) => read(e.target.value)} spellCheck={false} aria-invalid={bad} placeholder="#E8DCC8 or hsl(38, 40%, 85%)" />
      </Field>
      <label className="slide"><span className="field-label">Hue</span><input type="range" className="hue" min={0} max={359} value={base.h} onChange={(e) => set('h', Number(e.target.value))} /><output>{base.h}°</output></label>
      <label className="slide"><span className="field-label">Saturation</span><input type="range" min={0} max={100} value={base.s} onChange={(e) => set('s', Number(e.target.value))} /><output>{base.s}%</output></label>
      <label className="slide"><span className="field-label">Lightness</span><input type="range" min={0} max={100} value={base.l} onChange={(e) => set('l', Number(e.target.value))} /><output>{base.l}%</output></label>
      <h3>Stir in another color</h3>
      <Field label="Second color, hex or HSL"><input value={other} onChange={(e) => setOther(e.target.value)} spellCheck={false} placeholder="#FFFFFF" /></Field>
      <label className="slide"><span className="field-label">How much of it</span><input type="range" min={0} max={100} value={much} disabled={!second} onChange={(e) => setMuch(Number(e.target.value))} /><output>{much}%</output></label>
      <Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder={`Mixed ${color}`} /></Field>
      <div className="choice-row">
        {paints && <button className="btn primary" onClick={() => save(true)}><Icon name="paint" size={18} /> Paint what is picked</button>}
        <button className={`btn${paints ? '' : ' primary'}`} onClick={() => save(false)}><Icon name="plus" size={18} /> Keep with the wall paints</button>
      </div>
    </Dialog>
  );
}
