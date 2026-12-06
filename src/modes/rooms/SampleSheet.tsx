import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon, IconButton } from '../../components/ui';
import { newId, today } from '../../io/schema';
import { formatHsl, rgbToHsl } from '../../model/color';
import type { Option, Unit } from '../../model/types';
import { useStore } from '../../store';
import { averageColor, loadPhoto, makeTile, type Quad } from '../../textures/photo';
import { KINDS, kindOf } from './kinds';

/**
 * A sample in a few taps, standing in a store: what it is, a photo, and what it is called. Everything else can wait.
 * The middle square of the photo becomes its texture, as wide as you say it is.
 */

const UNITS: { unit: Unit; label: string }[] = [{ unit: 'sq ft', label: 'sq ft' }, { unit: 'each', label: 'each' }, { unit: 'box', label: 'box' }, { unit: 'linear ft', label: 'linear ft' }];
const TILED = new Set(['Floor', 'Backsplash', 'Wall tile']);

/** The biggest square in the middle of the photo. */
const middleSquare = (w: number, h: number): Quad => {
  const a = Math.min(w, h), x0 = (w - a) / 2 / w, y0 = (h - a) / 2 / h, x1 = 1 - x0, y1 = 1 - y0;
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
};

const num = (s: string) => { const n = Number(s); return s.trim() && Number.isFinite(n) && n > 0 ? n : undefined; };

export function SampleSheet({ category: start, option, onClose, onSaved }: { category?: string; option?: Option; onClose: () => void; onSaved: (o: Option) => void }) {
  const catalog = useStore((s) => s.project.catalog);
  const [category, setCategory] = useState(option?.category ?? (start && kindOf(start) ? start : ''));
  const [photo, setPhoto] = useState<ImageData | null>(null);
  const [preview, setPreview] = useState('');
  const [width, setWidth] = useState(String(option?.textureWidthIn ?? kindOf(category)?.width ?? 12));
  const [name, setName] = useState(option?.name ?? '');
  const [store, setStore] = useState(option?.store ?? '');
  const [model, setModel] = useState(option?.model ?? '');
  const [price, setPrice] = useState(option?.price ? String(option.price) : '');
  const [unit, setUnit] = useState<Unit>(option?.unit ?? 'sq ft');
  const [tileW, setTileW] = useState(option?.sizeIn ? String(option.sizeIn.w) : '');
  const [tileH, setTileH] = useState(option?.sizeIn ? String(option.sizeIn.h) : '');
  const [notes, setNotes] = useState(option?.notes ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const stores = useMemo(() => [...new Set(catalog.filter((o) => !o.sample && o.store).map((o) => o.store))].slice(-6), [catalog]);
  const paint = category === 'Wall paint';

  useEffect(() => {
    if (!photo) { setPreview(''); return; }
    const c = document.createElement('canvas');
    c.width = photo.width; c.height = photo.height;
    c.getContext('2d')!.putImageData(photo, 0, 0);
    setPreview(c.toDataURL('image/jpeg', 0.8));
  }, [photo]);
  // Back closes the sheet rather than leaving the app.
  const closing = useRef(onClose);
  closing.current = onClose;
  const live = useRef(false);
  useEffect(() => {
    live.current = true;
    if (!history.state?.sheet) history.pushState({ sheet: true }, '');
    const back = () => closing.current();
    addEventListener('popstate', back);
    // Wait a moment before stepping back, in case the sheet is only being put up again.
    return () => { live.current = false; removeEventListener('popstate', back); setTimeout(() => { if (!live.current && history.state?.sheet) history.back(); }); };
  }, []);

  const take = async (file?: File | null) => {
    if (!file) return;
    setBusy(true);
    try { setPhoto(await loadPhoto(file, 1600)); setError(''); } catch { setError("That picture couldn't be opened. Try taking it again."); }
    setBusy(false);
  };

  const save = () => {
    if (!category) { setError('Pick what it is first.'); return; }
    if (!option && !photo) { setError(paint ? 'Take a photo of the paint chip.' : 'Take a photo of the sample.'); return; }
    const wide = num(width);
    if (photo && !paint && !wide) { setError('Say about how wide the square is, in inches.'); return; }
    const s = useStore.getState(), id = option?.id ?? newId('opt'), quad = photo ? middleSquare(photo.width, photo.height) : undefined;
    let texture: { textureId: string; textureWidthIn: number; textureHeightIn: number } | undefined;
    if (photo && quad && !paint && wide) {
      // A little blending at the edges hides the seam where the square repeats.
      const t = makeTile(photo, { quad, widthIn: wide, heightIn: wide, blend: 0.12, even: true }), tex = newId('tex');
      s.saveTexture(tex, { src: t.src, w: t.w, h: t.h });
      texture = { textureId: tex, textureWidthIn: wide, textureHeightIn: wide };
    }
    const swatch = photo && quad ? formatHsl(rgbToHsl(...averageColor(photo, quad))) : option?.swatch ?? 'hsl(40, 10%, 80%)';
    const tw = num(tileW), th = num(tileH);
    const next: Option = {
      ...(option ?? { status: 'considering', priceAsOf: today() }),
      id, category, name: name.trim() || `${kindOf(category)?.label ?? 'Sample'} ${catalog.filter((o) => !o.sample && o.category === category).length + (option ? 0 : 1)}`,
      store: store.trim(), model: model.trim() || undefined, price: num(price) ?? 0, unit, notes: notes.trim() || undefined, swatch,
      ...(texture ?? {}), ...(texture ? { textureMode: 'seamless' as const, scaleVerified: false } : {}),
      ...(TILED.has(category) && tw && th ? { sizeIn: { w: tw, h: th } } : {}),
      priceAsOf: option && num(price) === option.price ? option.priceAsOf : today(),
    };
    if (!(TILED.has(category) && tw && th)) delete next.sizeIn;
    if (paint) for (const k of ['textureId', 'textureWidthIn', 'textureHeightIn', 'textureMode'] as const) delete next[k];
    s.edit((p) => { const i = p.catalog.findIndex((o) => o.id === id); if (i >= 0) p.catalog[i] = next; else p.catalog.push(next); });
    onSaved(next);
  };

  return (
    <section className="rooms-sheet add" role="dialog" aria-modal="true" aria-label={option ? `Change ${option.name}` : 'Add a sample'}>
      <div className="rooms-sheet-head"><h2>{option ? 'Change sample' : 'Add a sample'}</h2><IconButton size={22} icon="close" label="Close" onClick={onClose} /></div>

      <fieldset className="rooms-field">
        <legend>What it is</legend>
        <div className="rooms-kinds wrap">{KINDS.map((k) => <button key={k.category} type="button" aria-pressed={k.category === category} onClick={() => { setCategory(k.category); if (!option) setWidth(String(k.width)); }}><Icon name={k.icon} size={18} />{k.label}</button>)}</div>
      </fieldset>

      <div className="rooms-field">
        <span className="rooms-label">Photo</span>
        {preview ? (
          <figure className="rooms-photo"><img src={preview} alt="The photo, with the square that becomes the texture" /><span className="square" style={{ aspectRatio: '1', [photo!.width > photo!.height ? 'height' : 'width']: '100%' }} /></figure>
        ) : option?.textureId ? <p className="rooms-note">It has a photo. Take another to replace it.</p> : null}
        <div className="rooms-dock-row">
          <label className="rooms-pill primary"><Icon name="camera" size={20} /> {preview || option?.textureId ? 'Take again' : 'Take a photo'}<input type="file" accept="image/*" capture="environment" className="sr" onChange={(e) => void take(e.target.files?.[0])} /></label>
          <label className="rooms-pill"><Icon name="image" size={20} /> From photos<input type="file" accept="image/*" className="sr" onChange={(e) => void take(e.target.files?.[0])} /></label>
        </div>
        {busy && <p className="rooms-note">Reading the photo…</p>}
        {!paint && (
          <label className="rooms-inline">
            <span>The square is about</span>
            <input inputMode="decimal" value={width} onChange={(e) => setWidth(e.target.value)} aria-label="How wide the square is, in inches" size={4} />
            <span>in. across</span>
          </label>
        )}
        <p className="rooms-note">{paint ? 'Fill the frame with the chip, in daylight.' : 'Shoot straight down in even light, with a tape measure in the picture, so it shows at its real size.'}</p>
      </div>

      <label className="rooms-field"><span className="rooms-label">Name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Collection and color" autoComplete="off" /></label>
      <div className="rooms-field">
        <label><span className="rooms-label">Store</span><input value={store} onChange={(e) => setStore(e.target.value)} autoComplete="off" /></label>
        {stores.length > 0 && <div className="rooms-kinds wrap small">{stores.map((x) => <button key={x} type="button" aria-pressed={x === store} onClick={() => setStore(x)}>{x}</button>)}</div>}
      </div>
      <label className="rooms-field"><span className="rooms-label">Item or SKU</span><input value={model} onChange={(e) => setModel(e.target.value)} autoComplete="off" /></label>
      <div className="rooms-field">
        <span className="rooms-label">Price</span>
        <div className="rooms-inline">
          <span>$</span><input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} aria-label="Price" size={6} />
          <div className="rooms-kinds small" role="radiogroup" aria-label="Per">{UNITS.map((u) => <button key={u.unit} type="button" role="radio" aria-checked={u.unit === unit} onClick={() => setUnit(u.unit)}>{u.label}</button>)}</div>
        </div>
        <p className="rooms-note">Kept with the sample. Prices only show in Buy.</p>
      </div>
      {TILED.has(category) && (
        <div className="rooms-field">
          <span className="rooms-label">Tile or plank size</span>
          <div className="rooms-inline"><input inputMode="decimal" value={tileW} onChange={(e) => setTileW(e.target.value)} aria-label="Width, in inches" size={4} /><span>×</span><input inputMode="decimal" value={tileH} onChange={(e) => setTileH(e.target.value)} aria-label="Length, in inches" size={4} /><span>in.</span></div>
        </div>
      )}
      <label className="rooms-field"><span className="rooms-label">Notes</span><textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Finish, thickness, wear layer, slab size, lead time" /></label>

      {error && <p className="rooms-error" role="alert">{error}</p>}
      <div className="rooms-sheet-foot"><button className="rooms-pill primary wide" onClick={save} disabled={busy}><Icon name="check" size={20} /> Save</button></div>
    </section>
  );
}
