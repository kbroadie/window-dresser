import { useMemo } from 'react';
import { OptionThumb } from '../../components/OptionThumb';
import { priceText, sizeText } from '../../components/ProductCard';
import { Icon, NumberField, Segmented } from '../../components/ui';
import { makeLookup } from '../../model/budget';
import { accepts } from '../../model/categories';
import { wallX } from '../../model/geometry';
import type { Layout, Room, Slot } from '../../model/types';
import { moveOnWall, turnObject } from '../../render/common';
import { setChoice, useStore } from '../../store';
import { isTiled, layoutChoices } from '../../textures/pattern';

/** Everything you can decide about one part of a room. */
export function SlotDetail({ room, slot }: { room: Room; slot: Slot }) {
  const catalog = useStore((s) => s.project.catalog);
  const { edit, open, selectSlot, close } = useStore.getState();
  const lookup = useMemo(() => makeLookup(catalog), [catalog]);
  const option = lookup(slot.optionId);
  const change = (f: (s: Slot, r: Room) => void, key?: string) =>
    edit((p) => { const r = p.rooms.find((x) => x.id === room.id)!; f(r.slots.find((s) => s.id === slot.id)!, r); }, key);
  const setRoom = (next: Room, key?: string) => edit((p) => { p.rooms = p.rooms.map((r) => (r.id === room.id ? next : r)); }, key);

  const list = catalog.filter((o) => accepts(slot, o.category)).sort((a, b) => {
    const star = (id: string) => (slot.shortlist?.includes(id) ? 0 : 1);
    return star(a.id) - star(b.id) || Number(a.category !== slot.category) - Number(b.category !== slot.category);
  });
  const isWall = slot.kind === 'surface' && slot.surface !== 'floor' && slot.surface !== 'ceiling';
  const tiled = option && isTiled(option) && (slot.kind === 'surface' || slot.kind === 'zone');
  const layout: Layout = (slot.kind === 'surface' || slot.kind === 'zone' ? slot.layout : undefined) ?? (option?.category === 'Floor' ? 'half' : 'grid');
  const squares = catalog.filter((o) => o.id !== option?.id && o.category === option?.category && o.sizeIn && option?.sizeIn && o.sizeIn.w === option.sizeIn.w && o.sizeIn.h === option.sizeIn.h);

  return (
    <div className="slot-detail">
      <div className="choice-row">
        <button className="chip" aria-pressed={slot.resolution === 'keep'} onClick={() => change((s) => setChoice(s, null, s.resolution === 'keep' ? undefined : 'keep'))}>Keep existing</button>
        <button className="chip" aria-pressed={slot.resolution === 'none'} onClick={() => change((s) => setChoice(s, null, s.resolution === 'none' ? undefined : 'none'))}>Not needed</button>
        {(slot.optionId || slot.resolution) && <button className="chip" onClick={() => change((s) => setChoice(s, null))}>Clear</button>}
      </div>

      {list.length ? (
        <ul className="pick-list" aria-label={`Products for ${slot.label}`}>
          {list.map((o) => {
            const starred = slot.shortlist?.includes(o.id);
            return (
              <li key={o.id}>
                <button className="pick" aria-pressed={o.id === slot.optionId} onClick={() => change((s) => setChoice(s, o.id))}>
                  <OptionThumb option={o} />
                  <span><span className="pick-name">{o.name}</span><span className="meta">{[priceText(o), sizeText(o)].filter(Boolean).join(' · ')}</span></span>
                </button>
                <button
                  className="icon-btn star" aria-pressed={!!starred} aria-label={`${starred ? 'Remove from' : 'Add to'} shortlist: ${o.name}`}
                  onClick={() => change((s) => { s.shortlist = starred ? s.shortlist!.filter((x) => x !== o.id) : [...(s.shortlist ?? []), o.id]; })}
                ><Icon name="star" size={18} fill={starred} /></button>
              </li>
            );
          })}
        </ul>
      ) : <p className="empty">No products in {slot.category} yet.</p>}
      <button className="btn quiet" onClick={() => open({ kind: 'edit', id: null, category: slot.category })}><Icon name="plus" size={16} /> New {slot.category.toLowerCase()} product</button>

      {tiled && (slot.kind === 'surface' || slot.kind === 'zone') && (
        <fieldset>
          <legend>Tile layout</legend>
          <Segmented<Layout>
            label="Tile layout" value={option.checker && layout === 'checker' ? 'grid' : layout}
            options={layoutChoices(option).map((c) => ({ value: c.layout, label: c.label, disabled: c.blocked }))}
            onChange={(v) => change((s) => { if (s.kind === 'surface' || s.kind === 'zone') s.layout = v; })}
          />
          {layoutChoices(option).find((c) => c.blocked) && <p className="hint">Checkerboard: {layoutChoices(option).find((c) => c.blocked)!.blocked}</p>}
          <label className="check"><input type="checkbox" checked={!!slot.turned} onChange={(e) => { const on = e.target.checked; change((s) => { if (s.kind === 'surface' || s.kind === 'zone') s.turned = on; }); }} /> Turn the tile 90°</label>
          {layout === 'checker' && slot.kind === 'surface' && (
            <label className="field"><span className="field-label">Second color</span>
              <select value={slot.altOptionId ?? ''} onChange={(e) => { const v = e.target.value; change((s) => { if (s.kind === 'surface') { if (v) s.altOptionId = v; else delete s.altOptionId; } }); }}>
                <option value="">Darker version of the same tile (preview only)</option>
                {squares.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </label>
          )}
        </fieldset>
      )}

      {slot.kind === 'object' && slot.resolution !== 'none' && (
        <fieldset>
          <legend>Position</legend>
          {slot.locked ? <p className="hint">Locked in place.</p> : (
            <div className="grid2">
              <NumberField label="Center from left" suffix="in." value={wallX(room, slot)} required onChange={(n) => n !== undefined && setRoom(moveOnWall(room, slot.id, lookup, n - wallX(room, slot), 0), `x${slot.id}`)} />
              {slot.mount === 'wall' && <NumberField label="Height off floor" suffix="in." value={slot.elev} required onChange={(n) => n !== undefined && change((s) => { if (s.kind === 'object') s.elev = n; }, `e${slot.id}`)} />}
              {slot.repeat && <NumberField label="Space between" suffix="in." value={slot.repeat.spacing} required onChange={(n) => n !== undefined && change((s) => { if (s.kind === 'object' && s.repeat) s.repeat.spacing = n; }, `r${slot.id}`)} />}
              {slot.fixedSize && <NumberField label="Run length" suffix="in." min={6} value={slot.size.w} required onChange={(n) => n !== undefined && change((s) => { if (s.kind === 'object') s.size.w = n; }, `w${slot.id}`)} />}
            </div>
          )}
          <div className="choice-row">
            {!slot.locked && <button className="chip" onClick={() => setRoom(turnObject(room, slot.id, lookup))}><Icon name="turn" size={16} /> Next wall</button>}
            <button className="chip" aria-pressed={!!slot.locked} onClick={() => change((s) => { if (s.kind === 'object') s.locked = !s.locked; })}><Icon name="lock" size={16} /> Lock</button>
          </div>
        </fieldset>
      )}

      {slot.kind === 'zone' && (
        <fieldset>
          <legend>Area covered</legend>
          {slot.rects.map((r, i) => (
            <div className="grid4" key={i} role="group" aria-label={`${r.wall} wall area`}>
              <span className="wall-tag">{r.wall}</span>
              {(['x', 'y', 'w', 'h'] as const).map((k) => (
                <NumberField key={k} label={{ x: 'Left', y: 'Up', w: 'Wide', h: 'High' }[k]} value={r[k]} required onChange={(n) => n !== undefined && change((s) => { if (s.kind === 'zone') s.rects[i][k] = n; }, `z${slot.id}${i}${k}`)} />
              ))}
            </div>
          ))}
        </fieldset>
      )}

      {(slot.kind === 'item' || slot.kind === 'object') && option && typeof option.qty !== 'string' && !option.isNone && (
        <NumberField label={`How many (${option.unit})`} value={slot.qty} placeholder={String(option.qty ?? 1)} onChange={(n) => change((s) => { if (n === undefined) delete s.qty; else s.qty = n; }, `q${slot.id}`)} />
      )}

      <div className="choice-row">
        {option && isWall && <button className="chip" onClick={() => change((_, r) => r.slots.forEach((s) => { if (s.kind === 'surface' && s.surface !== 'floor' && s.surface !== 'ceiling') setChoice(s, option.id); }))}>Use on all four walls</button>}
        {option && <button className="chip" onClick={() => open({ kind: 'apply', id: option.id })}>Use in other rooms</button>}
        {option && <button className="chip" onClick={() => open({ kind: 'edit', id: option.id })}><Icon name="edit" size={16} /> Edit product</button>}
        {option?.url && <a className="chip" href={option.url} target="_blank" rel="noopener noreferrer"><Icon name="link" size={16} /> {option.store}</a>}
        <button className="chip danger" onClick={() => {
          edit((p) => { const r = p.rooms.find((x) => x.id === room.id)!; r.slots = r.slots.filter((s) => s.id !== slot.id); r.slots.forEach((s) => { if (s.kind === 'object' && s.attachTo === slot.id) delete s.attachTo; }); });
          selectSlot(null);
          if (useStore.getState().dialogs.at(-1)?.kind === 'slot') close();
          useStore.getState().say(`Removed ${slot.label} from ${room.name}.`, true);
        }}><Icon name="trash" size={16} /> Remove from room</button>
      </div>
      {option && <p className="meta block">{[option.store, option.model, option.notes].filter(Boolean).join(' · ')}</p>}
    </div>
  );
}
