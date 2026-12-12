import { useRef, useState } from 'react';
import { categoryIcon } from '../components/icons';
import { OptionThumb } from '../components/OptionThumb';
import { ColorField, Dialog, Field, IconButton, IconPicker, NumberField } from '../components/ui';
import { completeOption, newId } from '../io/schema';
import { openFile, wear } from '../io/open';
import { forget } from '../model/apply';
import { CATEGORIES, categoryDef, categoryRank, isCovering } from '../model/categories';
import type { Option } from '../model/types';
import { useStore } from '../store';

export function ProductEditor({ option, category, onClose }: { option?: Option; category?: string; onClose: () => void }) {
  const { edit, say, open, saveTexture } = useStore.getState();
  const [o, setO] = useState<Option>(() => option ?? completeOption({ category: category ?? 'Floor', name: '' }));
  const [w, setW] = useState(o.sizeIn?.w);
  const [h, setH] = useState(o.sizeIn?.h);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false), picker = useRef<HTMLInputElement>(null);
  const set = (p: Partial<Option>) => setO((x) => ({ ...x, ...p }));
  const covers = isCovering(o.category), object = categoryDef(o.category).kind === 'object';

  const save = () => {
    if (!o.name.trim()) { setError('Give the product a name.'); return null; }
    const next: Option = { ...o, name: o.name.trim(), sizeIn: w && h ? { w, h } : undefined };
    edit((p) => {
      const i = p.catalog.findIndex((x) => x.id === next.id);
      if (i >= 0) p.catalog[i] = next; else p.catalog.unshift(next);
    });
    return next;
  };

  /** A 3D model or texture the maker offers for this product. */
  const useFile = async (f: File | undefined) => {
    if (!f) return;
    setError(''); setBusy(true);
    try {
      const got = await openFile(f), id = newId('file');
      if (got.kind === 'model' && object === false) throw new Error(`${got.name} is a 3D model, and this is something you spread over a surface. Use a picture or a zip of textures.`);
      saveTexture(id, got.file);
      const next = wear({ ...o, sizeIn: w && h ? { w, h } : undefined }, got, id);
      setO(next); setW(next.sizeIn?.w); setH(next.sizeIn?.h);
    } catch (e) { setError(e instanceof Error && e.message ? e.message : "That file couldn't be read."); }
    setBusy(false);
  };

  return (
    <Dialog
      title={option ? 'Edit product' : 'Add product'} onClose={onClose}
      footer={
        <>
          {option && <IconButton icon="trash" size={20} className="danger" label={`Delete ${option.name}`} onClick={() => {
            edit((p) => forget(p, option.id));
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
          {(covers || o.gen || object) && <IconButton icon="texture" size={20} label="Save and make a texture" onClick={() => { const saved = save(); if (saved) { onClose(); open({ kind: 'texture', id: saved.id }); } }} />}
          {(covers || object) && <IconButton icon="folder" size={20} label={object ? 'Open a 3D model or texture from its maker' : 'Open a texture from its maker'} disabled={busy} onClick={() => picker.current?.click()} />}
          <input ref={picker} type="file" hidden accept={`${object ? '.glb,' : ''}.zip,image/jpeg,image/png,image/webp`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void useFile(f); }} />
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {o.look && <LookRow onOff={() => set({ look: undefined })} onTurn={() => { const turn = ((o.look!.turn ?? 0) + 90) % 360; set({ look: { ...o.look!, turn }, ...(w && o.depthIn && { depthIn: w }) }); if (w && o.depthIn) setW(o.depthIn); }} />}
      <div className="form">
        <Field label="Name" wide><input value={o.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <IconPicker<string>
          label="Kind" value={o.category} onChange={(c) => set({ category: c })}
          options={[...CATEGORIES].sort((a, b) => categoryRank(a.name) - categoryRank(b.name)).map((c) => ({ value: c.name, label: c.name, icon: categoryIcon(c.name) }))}
        />
        <div className="nums wide">
        <NumberField label={covers ? 'Tile width' : 'Width'} suffix="in." value={w} onChange={setW} />
        <NumberField label={covers ? 'Tile height' : 'Height'} suffix="in." value={h} onChange={setH} hint={(w && !h) || (h && !w) ? 'Needs both width and height.' : undefined} />
        {!covers && <NumberField label="Depth" suffix="in." value={o.depthIn} onChange={(n) => set({ depthIn: n || undefined })} />}
        </div>
        <ColorField label="Swatch" value={o.swatch} onChange={(swatch) => set({ swatch })} />
        <Field label="Brand"><input value={o.brand ?? ''} onChange={(e) => set({ brand: e.target.value || undefined })} /></Field>
        <Field label="Model"><input value={o.model ?? ''} onChange={(e) => set({ model: e.target.value || undefined })} /></Field>
        <Field label="Notes" wide><textarea rows={3} value={o.notes ?? ''} onChange={(e) => set({ notes: e.target.value || undefined })} /></Field>
        {o.category === 'Floor' && <label className="check wide"><input type="checkbox" checked={!!o.checker} onChange={(e) => set({ checker: e.target.checked || undefined })} /> Already printed with a checker pattern</label>}
      </div>
    </Dialog>
  );
}

/** It is drawn from a 3D model, which can face the wrong way. */
const LookRow = ({ onOff, onTurn }: { onOff: () => void; onTurn: () => void }) => (
  <div className="look-row" role="group" aria-label="3D model">
    <span className="look-from">Shown with your 3D model</span>
    <IconButton icon="turn" size={20} label="Turn it a quarter, if it faces the wrong way" onClick={onTurn} />
    <IconButton icon="undo" size={20} label="Take the model off and use the drawing" onClick={onOff} />
  </div>
);
