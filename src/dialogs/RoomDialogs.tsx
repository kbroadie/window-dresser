import { useMemo, useState } from 'react';
import { categoryIcon, ROOM_TYPES } from '../components/icons';
import { Dialog, Field, Icon, IconButton, IconPicker, NumberField, Segmented } from '../components/ui';
import { item, object, templateSlots, zone } from '../data/rooms';
import { newId } from '../io/schema';
import { addOpening } from '../model/arrange';
import { makeLookup } from '../model/budget';
import { CATEGORIES, categoryDef, isCovering } from '../model/categories';
import { openFloorSqFt, paintableSqFt, SIDE_ROT, wallLength, wallToRoom } from '../model/geometry';
import { OPENING_NAMES, slotLabel } from '../model/parts';
import type { Opening, Option, Room, RoomType, Side, Slot } from '../model/types';
import { setChoice, naturalSlots, useStore } from '../store';

export function NewRoomDialog({ onClose }: { onClose: () => void }) {
  const { edit, openRoom } = useStore.getState();
  const [name, setName] = useState('');
  const [type, setType] = useState<RoomType>('bedroom');
  const [w, setW] = useState<number | undefined>(144);
  const [d, setD] = useState<number | undefined>(120);
  const ok = name.trim() && w && d && w >= 24 && d >= 24;
  return (
    <Dialog title="Add a room" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!ok} onClick={() => {
      const id = newId('room');
      edit((p) => {
        const bottom = Math.max(...p.rooms.map((r) => r.map.y + r.map.h));
        const row = p.rooms.filter((r) => r.map.y >= 370);
        const x = row.length ? Math.max(...row.map((r) => r.map.x + r.map.w)) + 14 : 0;
        p.rooms.push({ id, name: name.trim(), type, w: w!, d: d!, ceiling: { low: 96, high: 96, rise: 'flat' }, openings: [], slots: templateSlots(type, w!, d!), map: { x, y: row.length ? row[0].map.y : bottom + 20, w: w!, h: d! } });
      });
      onClose(); openRoom(id);
    }}>Add room</button></>}>
      <div className="form">
        <Field label="Name" wide><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Guest room" /></Field>
        <IconPicker<RoomType> label="Kind of room" value={type} options={ROOM_TYPES} onChange={setType} />
        <div className="nums wide">
          <NumberField label="Width" suffix="in." min={24} value={w} onChange={setW} />
          <NumberField label="Depth" suffix="in." min={24} value={d} onChange={setD} />
        </div>
      </div>
    </Dialog>
  );
}

export function RoomDialog({ room, onClose }: { room: Room; onClose: () => void }) {
  const { edit, say, openRoom } = useStore.getState();
  const { catalog, rooms } = useStore((s) => s.project);
  const lookup = useMemo(() => makeLookup(catalog), [catalog]);
  const change = (f: (r: Room) => void, key: string) => edit((p) => f(p.rooms.find((r) => r.id === room.id)!), `room-${key}`);
  const resize = (k: 'w' | 'd', n: number | undefined) => {
    if (!n || n < 24) return;
    change((r) => {
      const old = r[k];
      r[k] = n;
      delete r.estimated;
      // Keep things on the far wall against the far wall.
      for (const s of r.slots) {
        if (s.kind !== 'object') continue;
        if (k === 'w' && s.rot === 90) s.x += n - old;
        if (k === 'd' && s.rot === 180) s.y += n - old;
      }
    }, k);
  };
  return (
    <Dialog title={room.name} onClose={onClose} footer={
      <>
        <IconButton icon="trash" size={20} className="danger" label={`Delete ${room.name}`} disabled={rooms.length < 2} onClick={() => {
          edit((p) => { p.rooms = p.rooms.filter((r) => r.id !== room.id); p.combos = p.combos.filter((c) => c.roomId !== room.id); });
          openRoom(rooms.find((r) => r.id !== room.id)!.id); onClose(); say(`Deleted ${room.name}.`, true);
        }} />
        <span className="spacer" />
        <button className="btn primary" onClick={onClose}>Done</button>
      </>
    }>
      <div className="form">
        <Field label="Name" wide><input value={room.name} onChange={(e) => { const v = e.target.value; change((r) => { r.name = v; }, 'name'); }} /></Field>
        <div className="nums wide">
        <NumberField label="Width" suffix="in." min={24} value={room.w} required onChange={(n) => resize('w', n)} />
        <NumberField label="Depth" suffix="in." min={24} value={room.d} required onChange={(n) => resize('d', n)} />
        </div>
        {room.estimated && <label className="check wide"><input type="checkbox" checked={false} onChange={() => change((r) => { delete r.estimated; }, 'est')} /> I measured this room and these sizes are right</label>}
        <h3 className="wide">Ceiling</h3>
        <div className="nums wide">
        <div className="field"><span className="field-label">Shape</span><Segmented<Room['ceiling']['rise']>
          label="Ceiling shape" value={room.ceiling.rise}
          options={[{ value: 'flat', label: 'Flat', icon: 'flat' }, { value: 'N', label: 'Rises toward the top of the plan', icon: 'north' }, { value: 'E', label: 'Rises toward the right of the plan', icon: 'east' }, { value: 'S', label: 'Rises toward the bottom of the plan', icon: 'south' }, { value: 'W', label: 'Rises toward the left of the plan', icon: 'west' }]}
          onChange={(v) => change((r) => { r.ceiling.rise = v; if (v !== 'flat' && r.ceiling.high <= r.ceiling.low) r.ceiling.high = r.ceiling.low + 18; }, 'rise')}
        /></div>
        <NumberField label={room.ceiling.rise === 'flat' ? 'Height' : 'Low side'} suffix="in." min={60} value={room.ceiling.low} required onChange={(n) => n && change((r) => { r.ceiling.low = n; if (r.ceiling.rise === 'flat') r.ceiling.high = n; }, 'low')} />
        {room.ceiling.rise !== 'flat' && <NumberField label="High side" suffix="in." min={60} value={room.ceiling.high} required onChange={(n) => n && change((r) => { r.ceiling.high = n; }, 'high')} />}
        </div>
        <h3 className="wide">Areas to buy for</h3>
        <NumberField label="Floor" suffix="sq ft" value={room.floorSqFt} placeholder={openFloorSqFt(room, lookup).toFixed(1)} hint={room.floorSqFt !== undefined ? `Set by hand. Calculated: ${openFloorSqFt(room, lookup).toFixed(1)}. Clear it to use that.` : 'Calculated, less the tub, vanity and cabinets.'} onChange={(n) => change((r) => { if (n === undefined) delete r.floorSqFt; else r.floorSqFt = n; }, 'floor')} />
        <NumberField label="Paintable wall" suffix="sq ft" value={room.wallSqFt} placeholder={paintableSqFt(room, lookup).toFixed(0)} hint={room.wallSqFt !== undefined ? 'Set by hand. Clear it to calculate.' : 'Calculated, less doors, windows and covered areas.'} onChange={(n) => change((r) => { if (n === undefined) delete r.wallSqFt; else r.wallSqFt = n; }, 'wall')} />
      </div>
      <Field label="Notes" wide><textarea rows={3} value={room.notes ?? ''} onChange={(e) => { const v = e.target.value; change((r) => { r.notes = v || undefined; }, 'notes'); }} /></Field>
    </Dialog>
  );
}

/** A new spot of a category, in the middle of a wall or the ceiling. */
export function buildSlot(room: Room, category: string, label = category, wall: Side = 'N'): Slot {
  const d = categoryDef(category);
  const unique = { id: newId('slot'), label };
  if (d.kind === 'object') {
    const size = d.size!;
    if (d.mount === 'ceiling') return object(category, { ...unique, x: room.w / 2, y: room.d / 2 - size.d / 2 });
    return object(category, { ...unique, ...wallToRoom(room, wall, wallLength(room, wall) / 2), rot: SIDE_ROT[wall] });
  }
  if (isCovering(category)) return zone(category, [{ wall, x: 0, y: 0, w: Math.min(48, wallLength(room, wall)), h: room.ceiling.low }], unique);
  return item(category, unique);
}

export function AddSlotDialog({ room, onClose }: { room: Room; onClose: () => void }) {
  const { edit, selectSlot, setView, view, wall: last } = useStore.getState();
  const wall = view === 'plan' ? last : view;
  const custom = [...new Set(useStore((s) => s.project.catalog).map((o) => o.category))].filter((c) => !CATEGORIES.some((d) => d.name === c));
  const groups = [...new Set(CATEGORIES.map((c) => c.group))];
  const [label, setLabel] = useState('');
  const add = (category: string) => {
    const slot = buildSlot(room, category, label.trim() || category, wall);
    edit((p) => { p.rooms.find((r) => r.id === room.id)!.slots.push(slot); });
    onClose();
    selectSlot(slot.id);
  };
  const cut = (kind: Opening['kind']) => {
    const id = newId('op');
    edit((p) => { p.rooms = p.rooms.map((r) => (r.id === room.id ? addOpening(r, id, kind, wall, makeLookup(p.catalog)) : r)); });
    onClose();
    const side = useStore.getState().project.rooms.find((r) => r.id === room.id)?.openings.find((o) => o.id === id)?.wall;
    if (side && view !== 'plan') setView(side);
    selectSlot(id);
  };
  const usable = CATEGORIES.filter((c) => !['Floor', 'Ceiling', 'Wall paint'].includes(c.name));
  return (
    <Dialog title={`Add to ${room.name}`} onClose={onClose}>
      <Field label="Your name for it, if you want one" wide><input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Second sink" /></Field>
      <section><h3>In the wall</h3><div className="choice-row">{(['door', 'window', 'cased'] as const).map((k) => <button key={k} className="chip" onClick={() => cut(k)}><Icon name={k} size={18} /> {OPENING_NAMES[k]}</button>)}</div></section>
      {groups.map((g) => (
        <section key={g}><h3>{g}</h3>{g === 'Surfaces' && <p className="hint">These cover part of a wall. Select one to drag it or change its size.</p>}<div className="choice-row">{usable.filter((c) => c.group === g).map((c) => <button key={c.name} className="chip" onClick={() => add(c.name)}><Icon name={categoryIcon(c.name)} size={18} /> {c.name}</button>)}{g === 'Other' && custom.map((c) => <button key={c} className="chip" onClick={() => add(c)}>{c}</button>)}</div></section>
      ))}
    </Dialog>
  );
}

export function ApplyDialog({ option, onClose }: { option: Option; onClose: () => void }) {
  const rooms = useStore((s) => s.project.rooms);
  const { edit, say } = useStore.getState();
  const targets = rooms.map((room) => ({ room, slots: naturalSlots(room, option.category) }));
  const uses = (slots: Slot[]) => slots.length > 0 && slots.every((s) => s.optionId === option.id);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(targets.filter((t) => uses(t.slots)).map((t) => t.room.id)));
  const canAdd = !['Floor', 'Ceiling', 'Wall paint'].includes(option.category);
  const available = targets.filter((t) => t.slots.length || canAdd);
  const types = [...new Set(rooms.map((r) => r.type))].filter((t) => rooms.filter((r) => r.type === t).length > 1);
  const pickAll = (f: (r: Room) => boolean) => setPicked(new Set(available.filter((t) => t.slots.length && f(t.room)).map((t) => t.room.id)));
  return (
    <Dialog title="Use in rooms" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={() => {
      edit((p) => {
        for (const { room, slots } of available) {
          const r = p.rooms.find((x) => x.id === room.id)!;
          if (picked.has(room.id)) {
            if (slots.length) for (const s of slots) setChoice(r.slots.find((x) => x.id === s.id)!, option.id);
            else r.slots.push({ ...buildSlot(room, option.category), optionId: option.id });
          } else if (uses(slots)) for (const s of slots) setChoice(r.slots.find((x) => x.id === s.id)!, null);
        }
      });
      say(`${option.name} is now in ${picked.size} ${picked.size === 1 ? 'room' : 'rooms'}.`, true);
      onClose();
    }}>Apply</button></>}>
      <p className="lead">{option.name}</p>
      <div className="choice-row">
        <button className="chip" onClick={() => pickAll(() => true)}>All rooms</button>
        {types.map((t) => <button key={t} className="chip" onClick={() => pickAll((r) => r.type === t)}>{{ bath: 'Bathrooms', bedroom: 'Bedrooms', living: 'Living spaces', kitchen: 'Kitchens', laundry: 'Laundries', hall: 'Halls', patio: 'Patios', other: 'Other rooms' }[t]}</button>)}
        <button className="chip" onClick={() => setPicked(new Set())}>None</button>
      </div>
      <ul className="check-list">
        {available.map(({ room, slots }) => (
          <li key={room.id}><label>
            <input type="checkbox" checked={picked.has(room.id)} onChange={() => setPicked((s) => { const n = new Set(s); if (!n.delete(room.id)) n.add(room.id); return n; })} />
            <span><strong>{room.name}</strong><span className="meta">{slots.length ? (slots.length === 4 && slots.every((s) => s.kind === 'surface') ? 'All four walls' : slots.map(slotLabel).join(', ')) : `Adds a ${option.category.toLowerCase()}`}</span></span>
          </label></li>
        ))}
      </ul>
    </Dialog>
  );
}
