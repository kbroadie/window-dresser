import { ROOM_TYPES } from '../components/icons';
import { Dialog, Field, IconPicker } from '../components/ui';
import type { Room, RoomType } from '../model/types';
import { useStore } from '../store';

/** A room's name, what kind it is, and notes about it. */
export function RoomDialog({ room, onClose }: { room: Room; onClose: () => void }) {
  const change = (f: (r: Room) => void, key: string) => useStore.getState().edit((p) => f(p.rooms.find((r) => r.id === room.id)!), `room-${key}`);
  return (
    <Dialog title={room.name} onClose={onClose}>
      <div className="form">
        <Field label="Name" wide><input value={room.name} onChange={(e) => { const v = e.target.value; change((r) => { r.name = v; }, 'name'); }} /></Field>
        <IconPicker<RoomType> label="Kind of room" value={room.type} options={ROOM_TYPES.filter((t) => (t.value === 'outside') === (room.type === 'outside'))} onChange={(v) => change((r) => { r.type = v; }, 'type')} />
        <Field label="Notes" wide><textarea rows={4} value={room.notes ?? ''} onChange={(e) => { const v = e.target.value; change((r) => { if (v) r.notes = v; else delete r.notes; }, 'notes'); }} /></Field>
      </div>
    </Dialog>
  );
}
