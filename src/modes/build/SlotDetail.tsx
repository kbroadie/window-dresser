import { useMemo } from 'react';
import { usePlaces, wallPlace, WallIcon } from '../../components/icons';
import { OptionThumb } from '../../components/OptionThumb';
import { sizeText } from '../../components/ProductCard';
import { Icon, IconButton, IconPicker, NumberField, Segmented, Stepper } from '../../components/ui';
import { hangs, moveOnWall } from '../../model/arrange';
import { makeLookup } from '../../model/budget';
import { accepts } from '../../model/categories';
import { backSide, wallLength, wallX } from '../../model/geometry';
import { isWall, openingFor, partLabel, slotsFor, WALLS, wallSlots } from '../../model/parts';
import { SIDES, type Layout, type ObjectSlot, type Opening, type Room, type Side, type Slot } from '../../model/types';
import { setChoice, useStore } from '../../store';
import { isTiled, layoutChoices } from '../../textures/pattern';
import { OpeningBar } from './ObjectBar';

const gapBehind = (room: Room, o: ObjectSlot) => ({ N: o.y, E: room.w - o.x, S: room.d - o.y, W: o.x })[backSide(o)];

/** Notes can quote a price, and prices stay in Buy. */
const plainNotes = (notes = '') => notes.split('. ').filter((x) => !x.includes('$')).join('. ');

/** Details for whatever is selected. */
export function PartDetail({ room }: { room: Room }) {
  const id = useStore((s) => s.slotId);
  const { selectSlot, setView, view } = useStore.getState();
  const places = usePlaces();
  const opening = openingFor(room, id), slots = slotsFor(room, id), walls = wallSlots(room);
  if (opening) return <OpeningDetail room={room} opening={opening} />;
  if (!slots.length) return null;
  return (
    <>
      {isWall(slots[0]) && walls.length > 1 && (
        <div className="row">
          <Segmented<string>
            label="Which walls" value={id!}
            options={[{ value: WALLS, label: 'All walls', picture: <WallIcon side="all" /> }, ...walls.map((w) => ({ value: w.id, label: wallPlace(places[w.surface as Side]), picture: <WallIcon side={w.surface as Side} /> }))]}
            onChange={(v) => { selectSlot(v); const w = walls.find((x) => x.id === v); if (w && view !== 'plan') setView(w.surface as Side); }}
          />
        </div>
      )}
      <SlotDetail key={id} room={room} slots={slots} name={partLabel(room, id)} />
    </>
  );
}

function OpeningDetail({ room, opening: o }: { room: Room; opening: Opening }) {
  const { edit } = useStore.getState();
  const put = (k: 'x' | 'w' | 'h' | 'sill', n: number | undefined) =>
    n !== undefined && edit((p) => { p.rooms.find((r) => r.id === room.id)!.openings.find((x) => x.id === o.id)![k] = n; }, `${o.id}${k}`);
  return (
    <div className="slot-detail">
      <div className="row"><OpeningBar room={room} opening={o} /></div>
      <div className="nums">
        <NumberField label="From left" suffix="in." value={o.x} max={wallLength(room, o.wall)} required onChange={(n) => put('x', n)} />
        <NumberField label="Wide" suffix="in." value={o.w} min={6} required onChange={(n) => put('w', n)} />
        <NumberField label="High" suffix="in." value={o.h} min={6} required onChange={(n) => put('h', n)} />
        {o.kind === 'window' && <NumberField label="Off floor" suffix="in." value={o.sill} required onChange={(n) => put('sill', n)} />}
      </div>
      <p className="hint">Drag it on the drawing to move it. From left is as you face that wall.</p>
    </div>
  );
}

/** Everything you can decide about one part of a room, or about several walls at once. */
function SlotDetail({ room, slots, name }: { room: Room; slots: Slot[]; name: string }) {
  const slot = slots[0];
  const catalog = useStore((s) => s.project.catalog);
  const { edit, open, selectSlot, close } = useStore.getState();
  const lookup = useMemo(() => makeLookup(catalog), [catalog]), places = usePlaces();
  const same = slots.every((s) => s.optionId === slot.optionId);
  const option = same ? lookup(slot.optionId) : undefined;
  const change = (f: (s: Slot, r: Room) => void, key?: string) =>
    edit((p) => { const r = p.rooms.find((x) => x.id === room.id)!; for (const { id } of slots) f(r.slots.find((s) => s.id === id)!, r); }, key);
  const setRoom = (next: Room, key?: string) => edit((p) => { p.rooms = p.rooms.map((r) => (r.id === room.id ? next : r)); }, key);

  const list = catalog.filter((o) => accepts(slot, o.category)).sort((a, b) => {
    const star = (id: string) => (slot.shortlist?.includes(id) ? 0 : 1);
    return star(a.id) - star(b.id) || Number(a.category !== slot.category) - Number(b.category !== slot.category);
  });
  const settled = (r: 'keep' | 'none') => slots.every((s) => s.resolution === r);
  const tiled = option && isTiled(option) && (slot.kind === 'surface' || slot.kind === 'zone');
  const layout: Layout = (slot.kind === 'surface' || slot.kind === 'zone' ? slot.layout : undefined) ?? (option?.category === 'Floor' ? 'half' : 'grid');
  const squares = catalog.filter((o) => o.id !== option?.id && o.category === option?.category && o.sizeIn && option?.sizeIn && o.sizeIn.w === option.sizeIn.w && o.sizeIn.h === option.sizeIn.h);
  const resolve = (r: 'keep' | 'none') => { const off = settled(r); change((s) => setChoice(s, null, off ? undefined : r)); };
  const counted = (slot.kind === 'item' || slot.kind === 'object') && option && typeof option.qty !== 'string' && !option.isNone;

  return (
    <div className="slot-detail">
      <div className="slot-bar">
        <button className="chip" aria-pressed={settled('keep')} title="Keep what is there now" onClick={() => resolve('keep')}>Keep</button>
        <button className="chip" aria-pressed={settled('none')} title="This room doesn't need one" onClick={() => resolve('none')}>Skip</button>
        <span className="spacer" />
        {option && <IconButton icon="rooms" label="Use in other rooms" onClick={() => open({ kind: 'apply', id: option.id })} />}
        {option && <IconButton icon="edit" label="Edit product" onClick={() => open({ kind: 'edit', id: option.id })} />}
        {option?.url && <a className="icon-btn" href={option.url} target="_blank" rel="noopener noreferrer" aria-label={`Open at ${option.store}`} title={`Open at ${option.store}`}><Icon name="link" size={18} /></a>}
        {!isWall(slot) && <IconButton icon="trash" label={`Remove ${slot.label} from ${room.name}`} className="danger" onClick={() => {
          edit((p) => { const r = p.rooms.find((x) => x.id === room.id)!; r.slots = r.slots.filter((s) => s.id !== slot.id); r.slots.forEach((s) => { if (s.kind === 'object' && s.attachTo === slot.id) delete s.attachTo; }); });
          selectSlot(null);
          if (useStore.getState().dialogs.at(-1)?.kind === 'slot') close();
          useStore.getState().say(`Removed ${slot.label} from ${room.name}.`, true);
        }} />}
      </div>

      {list.length ? (
        <ul className="pick-list" aria-label={`Products for ${name}`}>
          {list.map((o) => {
            const starred = slot.shortlist?.includes(o.id), on = same && o.id === slot.optionId;
            return (
              <li key={o.id}>
                <button className="pick" aria-pressed={on} title={on ? 'Click again to clear this choice' : undefined} onClick={() => change((s) => setChoice(s, on ? null : o.id))}>
                  <OptionThumb option={o} />
                  <span><span className="pick-name">{o.name}</span><span className="meta">{sizeText(o) || o.store}</span></span>
                </button>
                <IconButton
                  icon="star" fill={starred} className="star" pressed={!!starred} label={`${starred ? 'Remove from' : 'Add to'} shortlist: ${o.name}`}
                  onClick={() => change((s) => { s.shortlist = starred ? s.shortlist?.filter((x) => x !== o.id) : [...new Set([...(s.shortlist ?? []), o.id])]; })}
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
        <IconPicker
          label="Second color" value={slot.altOptionId ?? 'shade'}
          options={[{ value: 'shade', label: 'a darker version, for the preview only', icon: 'checker' }, ...squares.map((o) => ({ value: o.id, label: o.name, picture: <OptionThumb option={o} /> }))]}
          onChange={(v) => change((s) => { if (s.kind === 'surface') { if (v !== 'shade') s.altOptionId = v; else delete s.altOptionId; } })}
        />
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
        <div className="nums" key={i} role="group" aria-label={`Area ${i + 1}`}>
          <div className="full"><Segmented<Side>
            label="Wall" value={r.wall} options={SIDES.map((w) => ({ value: w, label: wallPlace(places[w]), picture: <WallIcon side={w} /> }))}
            onChange={(w) => { change((s) => { if (s.kind === 'zone') { const q = s.rects[i]; q.wall = w; q.x = Math.max(0, Math.min(q.x, wallLength(room, w) - q.w)); } }); if (useStore.getState().view !== 'plan') useStore.getState().setView(w); }}
          /></div>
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
      {option && <p className="meta block">{[option.store, option.model, plainNotes(option.notes)].filter(Boolean).join(' · ')}</p>}
    </div>
  );
}
