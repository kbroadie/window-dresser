import { useMemo, useState } from 'react';
import { ROOM_TYPES } from '../components/icons';
import { Dialog, Field, IconPicker, NumberField } from '../components/ui';
import { newId } from '../io/schema';
import { putInRoom, takeOut, usedIn } from '../model/apply';
import { makeLookup, wallSqFt } from '../model/budget';
import { roomOf, floorSqFt } from '../model/things';
import type { Option, Project, Room, RoomType } from '../model/types';
import { useStore } from '../store';

/** Everything about a room itself: its name, and how much to buy for it. */
export function RoomDialog({ room, onClose }: { room: Room; onClose: () => void }) {
  const { edit } = useStore.getState();
  const project = useStore((s) => s.project);
  const change = (f: (r: Room) => void, key: string) => edit((p) => f(p.rooms.find((r) => r.id === room.id)!), `room-${key}`);
  const auto = useMemo(() => {
    const lookup = makeLookup(project.catalog), bare = { ...room, floorSqFt: undefined, wallSqFt: undefined };
    return { floor: floorSqFt(project, bare, lookup), wall: [...wallSqFt(project, bare, lookup, project.things.filter((t) => roomOf(project, t, lookup) === room.id)).values()].reduce((a, b) => a + b, 0) };
  }, [project, room]);
  return (
    <Dialog title={room.name} onClose={onClose}>
      <div className="form">
        <Field label="Name" wide><input value={room.name} onChange={(e) => { const v = e.target.value; change((r) => { r.name = v; }, 'name'); }} /></Field>
        <IconPicker<RoomType> label="Kind of room" value={room.type} options={ROOM_TYPES.filter((t) => (t.value === 'outside') === (room.type === 'outside'))} onChange={(v) => change((r) => { r.type = v; }, 'type')} />
        {room.shape.length > 0 && <>
          <h3 className="wide">Areas to buy for</h3>
          <NumberField label="Floor" suffix="sq ft" value={room.floorSqFt} placeholder={auto.floor.toFixed(1)} hint={room.floorSqFt !== undefined ? `Set by hand. Clear it to use ${auto.floor.toFixed(1)}.` : 'Worked out, less the tub, vanity and cabinets.'} onChange={(n) => change((r) => { if (n === undefined) delete r.floorSqFt; else r.floorSqFt = n; }, 'floor')} />
          <NumberField label="Walls" suffix="sq ft" value={room.wallSqFt} placeholder={auto.wall.toFixed(0)} hint={room.wallSqFt !== undefined ? `Set by hand. Clear it to use ${auto.wall.toFixed(0)}.` : 'Worked out, less doors, windows and covered areas.'} onChange={(n) => change((r) => { if (n === undefined) delete r.wallSqFt; else r.wallSqFt = n; }, 'wall')} />
        </>}
        <Field label="Notes" wide><textarea rows={4} value={room.notes ?? ''} onChange={(e) => { const v = e.target.value; change((r) => { if (v) r.notes = v; else delete r.notes; }, 'notes'); }} /></Field>
      </div>
    </Dialog>
  );
}

const PLACES: Record<string, string> = { added: 'Finds a spot for it', floor: 'Floor', ceiling: 'Ceiling' };

export function ApplyDialog({ option, onClose }: { option: Option; onClose: () => void }) {
  const project = useStore((s) => s.project), { rooms } = project;
  const { edit, say } = useStore.getState();
  const was = useMemo(() => usedIn(project).get(option.id) ?? new Set<string>(), [project, option.id]);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(was));
  const open = useMemo(() => rooms.flatMap((room) => { const r = putInRoom(project, option, room.id, 'try'); return r || was.has(room.id) ? [{ room, on: r?.on }] : []; }), [project, rooms, option, was]);
  const types = [...new Set(open.map((t) => t.room.type))].filter((t) => open.filter((r) => r.room.type === t).length > 1);
  const pickAll = (f: (r: Room) => boolean) => setPicked(new Set(open.filter((t) => f(t.room)).map((t) => t.room.id)));
  return (
    <Dialog title="Use in rooms" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={() => {
      edit((p) => {
        let next: Project = p;
        for (const { room } of open) {
          if (picked.has(room.id) && !was.has(room.id)) next = putInRoom(next, option, room.id, newId('t'))?.project ?? next;
          if (!picked.has(room.id) && was.has(room.id)) next = takeOut(next, option, room.id);
        }
        return next;
      });
      say(picked.size ? `${option.name} is now in ${picked.size} ${picked.size === 1 ? 'room' : 'rooms'}.` : `${option.name} isn't in any room now.`, true);
      onClose();
    }}>Apply</button></>}>
      <p className="lead">{option.name}</p>
      {open.length === 0 && <p className="empty">No room has a place for this yet. Add one in Build first.</p>}
      {open.length > 1 && <div className="choice-row">
        <button className="chip" onClick={() => pickAll((r) => r.type !== 'outside' && r.type !== 'patio')}>All rooms</button>
        {types.map((t) => <button key={t} className="chip" onClick={() => pickAll((r) => r.type === t)}>{{ bath: 'Bathrooms', bedroom: 'Bedrooms', living: 'Living spaces', kitchen: 'Kitchens', laundry: 'Laundries', hall: 'Halls', patio: 'Patios', outside: 'Outside', other: 'Other rooms' }[t]}</button>)}
        <button className="chip" onClick={() => setPicked(new Set())}>None</button>
      </div>}
      <ul className="check-list">
        {open.map(({ room, on }) => (
          <li key={room.id}><label>
            <input type="checkbox" checked={picked.has(room.id)} onChange={() => setPicked((s) => { const n = new Set(s); if (!n.delete(room.id)) n.add(room.id); return n; })} />
            <span><strong>{room.name}</strong><span className="meta">{was.has(room.id) || !on ? 'In use here' : PLACES[on] ?? `On ${on}`}</span></span>
          </label></li>
        ))}
      </ul>
    </Dialog>
  );
}
