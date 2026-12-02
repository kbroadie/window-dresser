import { useMemo, useState } from 'react';
import { categoryIcon, ROOM_TYPES } from '../components/icons';
import { Dialog, Field, Icon, IconButton, IconPicker, NumberField, Segmented } from '../components/ui';
import { item, object, templateSlots, zone } from '../data/rooms';
import { newId } from '../io/schema';
import { addOpening } from '../model/arrange';
import { makeLookup } from '../model/budget';
import { CATEGORIES, categoryDef, isCovering } from '../model/categories';
import { formatIn, openFloorSqFt, paintableSqFt, SIDE_ROT, wallLength, wallToRoom } from '../model/geometry';
import { freeSpot, MIN_ROOM, offPlan, sizeRoom, tidyHouse } from '../model/house';
import { OPENING_NAMES, slotLabel } from '../model/parts';
import type { Opening, Option, Room, RoomType, Side, Slot } from '../model/types';
import { setChoice, naturalSlots, useStore } from '../store';

export function NewRoomDialog({ onClose }: { onClose: () => void }) {
  const { edit, setPlanEdit } = useStore.getState();
  const [name, setName] = useState('');
  const [type, setType] = useState<RoomType>('bedroom');
  const [w, setW] = useState<number | undefined>(144);
  const [d, setD] = useState<number | undefined>(120);
  const ok = name.trim() && w && d && w >= MIN_ROOM && d >= MIN_ROOM;
  return (
    <Dialog title="Add a room" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!ok} onClick={() => {
      const id = newId('room');
      edit((p) => {
        p.rooms.push({ id, name: name.trim(), type, w: w!, d: d!, ceiling: { low: 96, high: 96, rise: 'flat' }, openings: [], slots: templateSlots(type, w!, d!), map: { ...freeSpot(p.rooms), w: w!, h: d! } });
      });
      // Next, drag it into place.
      setPlanEdit(true, id);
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

export function DeleteRoom({ room, onDone }: { room: Room; onDone?: () => void }) {
  const rooms = useStore((s) => s.project.rooms);
  const { edit, say, pickRoom } = useStore.getState();
  return (
    <IconButton icon="trash" size={20} className="danger" label={`Delete ${room.name}`} disabled={rooms.length < 2} onClick={() => {
      edit((p) => { p.rooms = tidyHouse(p.rooms.filter((r) => r.id !== room.id)); p.combos = p.combos.filter((c) => c.roomId !== room.id); });
      pickRoom(rooms.find((r) => r.id !== room.id)!.id);
      onDone?.();
      say(`Deleted ${room.name}.`, true);
    }} />
  );
}

export function RoomDialog({ room, onClose }: { room: Room; onClose: () => void }) {
  const { openRoom, setPlanEdit } = useStore.getState();
  return (
    <Dialog title={room.name} onClose={onClose} footer={
      <>
        <DeleteRoom room={room} onDone={() => openRoom(useStore.getState().roomId)} />
        <span className="spacer" />
        <button className="btn" onClick={() => setPlanEdit(true, room.id)}><Icon name="plan" size={18} /> Edit on the plan</button>
        <button className="btn primary" onClick={onClose}>Done</button>
      </>
    }>
      <RoomForm room={room} />
    </Dialog>
  );
}

/** Everything about a room itself: its name, size, ceiling and areas. */
export function RoomForm({ room }: { room: Room }) {
  const { edit } = useStore.getState();
  const catalog = useStore((s) => s.project.catalog);
  const lookup = useMemo(() => makeLookup(catalog), [catalog]);
  const change = (f: (r: Room) => void, key: string) => edit((p) => f(p.rooms.find((r) => r.id === room.id)!), `room-${key}`);
  /** The room and its place on the plan get the same size. */
  const resize = (w: number, d: number, measured = false) => {
    if (w < MIN_ROOM || d < MIN_ROOM) return;
    edit((p) => {
      p.rooms = p.rooms.map((r) => {
        if (r.id !== room.id) return r;
        const next = { ...sizeRoom(r, w, d, makeLookup(p.catalog)), map: { ...r.map, w: w === room.w ? r.map.w : w, h: d === room.d ? r.map.h : d } };
        if (measured) delete next.estimated;
        return next;
      });
    }, 'room-size');
  };
  return (
    <>
      <div className="form">
        <Field label="Name" wide><input value={room.name} onChange={(e) => { const v = e.target.value; change((r) => { r.name = v; }, 'name'); }} /></Field>
        <IconPicker<RoomType> label="Kind of room" value={room.type} options={ROOM_TYPES} onChange={(v) => change((r) => { r.type = v; }, 'type')} />
        <div className="nums wide">
        <NumberField label="Width" suffix="in." min={24} value={room.w} required lazy onChange={(n) => n && n !== room.w && resize(n, room.d, true)} />
        <NumberField label="Depth" suffix="in." min={24} value={room.d} required lazy onChange={(n) => n && n !== room.d && resize(room.w, n, true)} />
        </div>
        {offPlan(room) && (
          <div className="note wide">
            <p>You entered {formatIn(room.w)} x {formatIn(room.d)}, but the plan shows {formatIn(room.map.w)} x {formatIn(room.map.h)}. Which is right?</p>
            <div className="choice-row">
              <button className="chip" onClick={() => edit((p) => { const r = p.rooms.find((x) => x.id === room.id)!; r.map = { ...r.map, w: r.w, h: r.d }; })}>{formatIn(room.w)} x {formatIn(room.d)}</button>
              <button className="chip" onClick={() => resize(room.map.w, room.map.h)}>{formatIn(room.map.w)} x {formatIn(room.map.h)}</button>
            </div>
          </div>
        )}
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
    </>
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
