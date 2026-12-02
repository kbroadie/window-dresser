import { useMemo } from 'react';
import { OptionThumb } from '../../components/OptionThumb';
import { priceText, sizeText } from '../../components/ProductCard';
import { Icon, IconButton, NumberField, Segmented, Stepper } from '../../components/ui';
import { hangs, moveOnWall } from '../../model/arrange';
import { makeLookup } from '../../model/budget';
import { accepts } from '../../model/categories';
import { backSide, wallX } from '../../model/geometry';
import type { Layout, ObjectSlot, Room, Slot } from '../../model/types';
import { setChoice, useStore } from '../../store';
import { isTiled, layoutChoices } from '../../textures/pattern';

const gapBehind = (room: Room, o: ObjectSlot) => ({ N: o.y, E: room.w - o.x, S: room.d - o.y, W: o.x })[backSide(o)];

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
  const resolve = (r: 'keep' | 'none') => change((s) => setChoice(s, null, s.resolution === r ? undefined : r));
  const counted = (slot.kind === 'item' || slot.kind === 'object') && option && typeof option.qty !== 'string' && !option.isNone;

  return (
    <div className="slot-detail">
      <div className="slot-bar">
        <button className="chip" aria-pressed={slot.resolution === 'keep'} title="Keep what is there now" onClick={() => resolve('keep')}>Keep</button>
        <button className="chip" aria-pressed={slot.resolution === 'none'} title="This room doesn't need one" onClick={() => resolve('none')}>Skip</button>
        <span className="spacer" />
        {option && isWall && <IconButton icon="walls" label="Use on all four walls" onClick={() => change((_, r) => r.slots.forEach((s) => { if (s.kind === 'surface' && s.surface !== 'floor' && s.surface !== 'ceiling') setChoice(s, option.id); }))} />}
        {option && <IconButton icon="rooms" label="Use in other rooms" onClick={() => open({ kind: 'apply', id: option.id })} />}
        {option && <IconButton icon="edit" label="Edit product" onClick={() => open({ kind: 'edit', id: option.id })} />}
        {option?.url && <a className="icon-btn" href={option.url} target="_blank" rel="noopener noreferrer" aria-label={`Open at ${option.store}`} title={`Open at ${option.store}`}><Icon name="link" size={18} /></a>}
        <IconButton icon="trash" label={`Remove ${slot.label} from ${room.name}`} className="danger" onClick={() => {
          edit((p) => { const r = p.rooms.find((x) => x.id === room.id)!; r.slots = r.slots.filter((s) => s.id !== slot.id); r.slots.forEach((s) => { if (s.kind === 'object' && s.attachTo === slot.id) delete s.attachTo; }); });
          selectSlot(null);
          if (useStore.getState().dialogs.at(-1)?.kind === 'slot') close();
          useStore.getState().say(`Removed ${slot.label} from ${room.name}.`, true);
        }} />
      </div>

      {list.length ? (
        <ul className="pick-list" aria-label={`Products for ${slot.label}`}>
          {list.map((o) => {
            const starred = slot.shortlist?.includes(o.id), on = o.id === slot.optionId;
            return (
              <li key={o.id}>
                <button className="pick" aria-pressed={on} title={on ? 'Click again to clear this choice' : undefined} onClick={() => change((s) => setChoice(s, on ? null : o.id))}>
                  <OptionThumb option={o} />
                  <span><span className="pick-name">{o.name}</span><span className="meta">{[priceText(o), sizeText(o)].filter(Boolean).join(' · ')}</span></span>
                </button>
                <IconButton
                  icon="star" fill={starred} className="star" pressed={!!starred} label={`${starred ? 'Remove from' : 'Add to'} shortlist: ${o.name}`}
                  onClick={() => change((s) => { s.shortlist = starred ? s.shortlist!.filter((x) => x !== o.id) : [...(s.shortlist ?? []), o.id]; })}
                />
              </li>
            );
          })}
        </ul>
      ) : <p className="empty">No products in {slot.category} yet.</p>}
      <button className="btn quiet new-one" onClick={() => open({ kind: 'edit', id: null, category: slot.category })} aria-label={`New ${slot.category.toLowerCase()} product`}><Icon name="plus" size={16} /> New</button>

      {tiled && (slot.kind === 'surface' || slot.kind === 'zone') && (
        <div className="row">
          <span className="row-label">Layout</span>
          <Segmented<Layout>
            label="Tile layout" value={option.checker && layout === 'checker' ? 'grid' : layout}
            options={layoutChoices(option).map((c) => ({ value: c.layout, label: c.label, disabled: c.blocked, icon: c.layout }))}
            onChange={(v) => change((s) => { if (s.kind === 'surface' || s.kind === 'zone') s.layout = v; })}
          />
          <IconButton icon="turn" label="Turn the tile 90°" pressed={!!slot.turned} onClick={() => change((s) => { if (s.kind === 'surface' || s.kind === 'zone') s.turned = !s.turned; })} />
        </div>
      )}
      {tiled && layout === 'checker' && slot.kind === 'surface' && (
        <label className="field"><span className="field-label">Second color</span>
          <select value={slot.altOptionId ?? ''} onChange={(e) => { const v = e.target.value; change((s) => { if (s.kind === 'surface') { if (v) s.altOptionId = v; else delete s.altOptionId; } }); }}>
            <option value="">Darker version of the same tile (preview only)</option>
            {squares.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
      )}

      {slot.kind === 'object' && slot.resolution !== 'none' && (slot.locked
        ? <p className="hint row">Locked in place. Unlock it on the drawing to move it.</p>
        : (
          <div className="nums" role="group" aria-label="Position">
            <NumberField label="From left" suffix="in." value={wallX(room, slot)} required onChange={(n) => n !== undefined && setRoom(moveOnWall(room, slot.id, lookup, n - wallX(room, slot), 0), `x${slot.id}`)} />
            {hangs(slot) && <NumberField label="Off floor" suffix="in." value={slot.elev} required onChange={(n) => n !== undefined && change((s) => { if (s.kind === 'object') s.elev = n; }, `e${slot.id}`)} />}
            {slot.mount !== 'wall' && <NumberField label="Off wall" suffix="in." value={gapBehind(room, slot)} required onChange={(n) => {
              if (n === undefined) return;
              const d = n - gapBehind(room, slot), v = { N: [0, 1], E: [-1, 0], S: [0, -1], W: [1, 0] }[backSide(slot)];
              change((s, r) => { for (const x of r.slots) if (x.kind === 'object' && (x.id === s.id || (x.attachTo === s.id && !hangs(x)))) { x.x += v[0] * d; x.y += v[1] * d; } }, `o${slot.id}`);
            }} />}
            {slot.repeat && <NumberField label="Apart" suffix="in." value={slot.repeat.spacing} required onChange={(n) => n !== undefined && change((s) => { if (s.kind === 'object' && s.repeat) s.repeat.spacing = n; }, `r${slot.id}`)} />}
            {slot.fixedSize && <NumberField label="Length" suffix="in." min={6} value={slot.size.w} required onChange={(n) => n !== undefined && change((s) => { if (s.kind === 'object') s.size.w = n; }, `w${slot.id}`)} />}
          </div>
        ))}

      {slot.kind === 'zone' && slot.rects.map((r, i) => (
        <div className="nums" key={i} role="group" aria-label={`${r.wall} wall area`}>
          <span className="wall-tag">{r.wall}</span>
          {(['x', 'y', 'w', 'h'] as const).map((k) => (
            <NumberField key={k} chars={3} label={{ x: 'Left', y: 'Up', w: 'Wide', h: 'High' }[k]} value={r[k]} required onChange={(n) => n !== undefined && change((s) => { if (s.kind === 'zone') s.rects[i][k] = n; }, `z${slot.id}${i}${k}`)} />
          ))}
        </div>
      ))}

      {counted && (
        <div className="row">
          <span className="row-label">How many</span>
          <Stepper label="How many" unit={option.unit === 'each' ? undefined : option.unit} value={slot.qty} auto={typeof option.qty === 'number' ? option.qty : 1} onChange={(n) => change((s) => { if (n === undefined) delete s.qty; else s.qty = n; }, `q${slot.id}`)} />
        </div>
      )}
      {option && <p className="meta block">{[option.store, option.model, option.notes].filter(Boolean).join(' · ')}</p>}
    </div>
  );
}
