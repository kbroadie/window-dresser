import { useState } from 'react';
import { categoryIcon, STATUSES, UNITS } from '../components/icons';
import { OptionThumb } from '../components/OptionThumb';
import { ColorField, Dialog, Field, IconButton, IconPicker, NumberField, Segmented, Stepper } from '../components/ui';
import { completeOption, newId, today } from '../io/schema';
import { parseSpecs, specsToSize } from '../io/specs';
import { safeUrl, storeName } from '../io/urls';
import { defaultQty } from '../model/budget';
import { CATEGORIES, categoryDef, categoryRank, isCovering } from '../model/categories';
import type { Option, Status, Unit } from '../model/types';
import { useMoney, useStore } from '../store';

export function ProductEditor({ option, category, onClose }: { option?: Option; category?: string; onClose: () => void }) {
  const { edit, say, open } = useStore.getState();
  const money = useMoney();
  const sets = useStore((s) => s.project.sets);
  const [o, setO] = useState<Option>(() => option ?? { ...completeOption({ category: category ?? 'Floor', name: '', store: '' }), id: newId('opt'), needsDetails: undefined });
  const [w, setW] = useState(o.sizeIn?.w);
  const [h, setH] = useState(o.sizeIn?.h);
  const [listing, setListing] = useState('');
  const [readMsg, setReadMsg] = useState('');
  const [error, setError] = useState('');
  const set = (p: Partial<Option>) => setO((x) => ({ ...x, ...p }));
  const covers = isCovering(o.category);
  const customCategory = !CATEGORIES.some((c) => c.name === o.category);

  const save = () => {
    if (!o.name.trim()) { setError('Give the product a name.'); return null; }
    if (o.url && !safeUrl(o.url)) { setError('The product link needs to start with https://'); return null; }
    if (o.imageUrl && !safeUrl(o.imageUrl)) { setError('The image link needs to start with https://'); return null; }
    const next: Option = {
      ...o, name: o.name.trim(), category: o.category.trim() || 'Other', url: safeUrl(o.url), imageUrl: safeUrl(o.imageUrl),
      store: o.store.trim() || (safeUrl(o.url) ? storeName(safeUrl(o.url)!) : 'Other'),
      sizeIn: w && h ? { w, h } : undefined,
      priceAsOf: option && option.price === o.price ? o.priceAsOf : today(),
      needsDetails: o.price > 0 ? undefined : o.needsDetails || (!option && !money) || undefined,
    };
    edit((p) => {
      const i = p.catalog.findIndex((x) => x.id === next.id);
      if (i >= 0) p.catalog[i] = next; else p.catalog.unshift(next);
    });
    return next;
  };

  const read = () => {
    const s = parseSpecs(listing);
    const size = specsToSize(s, o.category);
    const got: string[] = [];
    const patch: Partial<Option> = {};
    if (s.price) { patch.price = s.price; got.push('price'); }
    if (s.model) { patch.model = s.model; got.push('model'); }
    if (s.brand) { patch.brand = s.brand; got.push('brand'); }
    if (s.sqFtPerUnit) { patch.sqFtPerUnit = s.sqFtPerUnit; got.push('coverage'); }
    if (size.sizeIn) { setW(size.sizeIn.w); setH(size.sizeIn.h); got.push('size'); } else {
      if (s.width) { setW(s.width); got.push('width'); }
      if (s.height) { setH(s.height); got.push('height'); }
    }
    if (size.depthIn) { patch.depthIn = size.depthIn; got.push('depth'); }
    set(patch);
    setReadMsg(got.length ? `Filled in ${got.join(', ')}. Check them before saving.` : 'No sizes, price or model found in that text.');
  };

  return (
    <Dialog
      title={option ? 'Edit product' : 'Add product'} onClose={onClose}
      footer={
        <>
          {option && <IconButton icon="trash" size={20} className="danger" label={`Delete ${option.name}`} onClick={() => {
            edit((p) => {
              p.catalog = p.catalog.filter((x) => x.id !== option.id);
              for (const r of p.rooms) for (const s of r.slots) {
                if (s.optionId === option.id) s.optionId = null;
                s.shortlist = s.shortlist?.filter((x) => x !== option.id);
                if (s.kind === 'surface' && s.altOptionId === option.id) delete s.altOptionId;
              }
              delete p.qtyOverrides[option.id];
            });
            onClose(); say(`Deleted ${option.name}.`, true);
          }} />}
          <span className="spacer" />
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" onClick={() => { if (save()) onClose(); }}>Save</button>
        </>
      }
    >
      <div className="editor-top">
        <OptionThumb option={{ ...o, sizeIn: w && h ? { w, h } : undefined }} />
        <div className="icons">
          {(covers || o.gen || categoryDef(o.category).kind === 'object') && <IconButton icon="texture" size={20} label="Save and make a texture" onClick={() => { const saved = save(); if (saved) { onClose(); open({ kind: 'texture', id: saved.id }); } }} />}
          {option && <IconButton icon="rooms" size={20} label="Use in rooms" onClick={() => open({ kind: 'apply', id: option.id })} />}
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <details className="paste-specs">
        <summary>Fill in from listing text</summary>
        <Field label="Paste the Specifications section from the product page" wide><textarea rows={5} value={listing} onChange={(e) => setListing(e.target.value)} placeholder={'Product Width (in.) 30 in\nProduct Height (in.) 34 in'} /></Field>
        <button className="btn" disabled={!listing.trim()} onClick={read}>Read text</button>
        {readMsg && <p className="note" role="status">{readMsg}</p>}
      </details>
      <div className="form">
        <Field label="Name" wide><input value={o.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <IconPicker<string>
          label="Category" value={customCategory ? '+' : o.category}
          options={[...[...CATEGORIES].sort((a, b) => categoryRank(a.name) - categoryRank(b.name)).map((c) => ({ value: c.name, label: c.name, icon: categoryIcon(c.name) })), { value: '+', label: 'My own category', icon: 'plus' as const }]}
          onChange={(v) => { const c = v === '+' ? 'My category' : v; set({ category: c, unit: categoryDef(c).unit, qty: defaultQty(c) }); }}
        />
        {customCategory && <Field label="Category name" wide><input value={o.category} onChange={(e) => set({ category: e.target.value })} /></Field>}
        <IconPicker<Status> label="Status" value={o.status} options={STATUSES} onChange={(status) => set({ status })} />
        {money && <>
        <IconPicker<Unit> label="Sold by the" value={o.unit} options={UNITS} onChange={(unit) => set({ unit })} />
        <div className="nums wide">
        <NumberField label="Price" prefix="$" chars={7} value={o.price || undefined} placeholder="0.00" onChange={(n) => set({ price: n ?? 0 })} hint={option ? `As of ${o.priceAsOf}` : undefined} />
        {covers && <NumberField label={`Sq ft per ${o.unit}`} value={o.sqFtPerUnit} onChange={(n) => set({ sqFtPerUnit: n || undefined })} />}
        </div>
        </>}
        <div className="nums wide">
        {covers && (
          <div className="field"><span className="field-label">How many to buy</span><Segmented<'area' | 'fixed'>
            label="How many to buy" value={typeof o.qty === 'string' ? 'area' : 'fixed'}
            options={[{ value: 'area', label: 'Work out from room size', icon: 'area' }, { value: 'fixed', label: 'A set number per room', icon: 'each' }]}
            onChange={(v) => set({ qty: v === 'area' ? (o.category === 'Floor' ? 'floorBoxes' : 'coverage') : 1 })}
          /></div>
        )}
        {typeof o.qty !== 'string' && <div className="field"><span className="field-label">{covers ? 'How many per room' : 'How many each time'}</span><Stepper label={covers ? 'How many per room' : 'How many each time'} value={o.qty} auto={1} onChange={(n) => set({ qty: n })} /></div>}
        </div>
        <div className="nums wide">
        <NumberField label={covers ? 'Tile width' : 'Width'} suffix="in." value={w} onChange={setW} />
        <NumberField label={covers ? 'Tile height' : 'Height'} suffix="in." value={h} onChange={setH} hint={(w && !h) || (h && !w) ? 'Needs both width and height.' : undefined} />
        {!covers && <NumberField label="Depth" suffix="in." value={o.depthIn} onChange={(n) => set({ depthIn: n || undefined })} />}
        </div>
        <ColorField label="Swatch" value={o.swatch} onChange={(swatch) => set({ swatch })} />
        <Field label="Brand"><input value={o.brand ?? ''} onChange={(e) => set({ brand: e.target.value || undefined })} /></Field>
        <Field label="Model"><input value={o.model ?? ''} onChange={(e) => set({ model: e.target.value || undefined })} /></Field>
        <Field label="Store"><input value={o.store} onChange={(e) => set({ store: e.target.value })} placeholder="Taken from the link" /></Field>
        <Field label="Tags" hint="Separate with commas"><input value={(o.tags ?? []).join(', ')} onChange={(e) => set({ tags: e.target.value ? e.target.value.split(',').map((t) => t.trimStart()) : undefined })} /></Field>
        <Field label="Product link" wide><input type="url" value={o.url ?? ''} onChange={(e) => set({ url: e.target.value || undefined })} /></Field>
        <Field label="Image link" wide hint="On the product page, right-click the photo and choose Copy image address. Some stores block this, and the drawing shows instead."><input type="url" value={o.imageUrl ?? ''} onChange={(e) => set({ imageUrl: e.target.value || undefined })} /></Field>
        <Field label="Notes" wide><textarea rows={3} value={o.notes ?? ''} onChange={(e) => set({ notes: e.target.value || undefined })} /></Field>
        {sets.length > 0 && (
          <fieldset className="wide"><legend>Sets</legend>{sets.map((s) => (
            <label className="check" key={s.id}><input type="checkbox" checked={!!o.setIds?.includes(s.id)} onChange={(e) => set({ setIds: e.target.checked ? [...(o.setIds ?? []), s.id] : o.setIds?.filter((x) => x !== s.id) })} /> {s.name}</label>
          ))}</fieldset>
        )}
        {o.category === 'Floor' && <label className="check wide"><input type="checkbox" checked={!!o.checker} onChange={(e) => set({ checker: e.target.checked || undefined })} /> Already printed with a checker pattern</label>}
      </div>
    </Dialog>
  );
}
