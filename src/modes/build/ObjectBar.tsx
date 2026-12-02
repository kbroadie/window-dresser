import { useMemo } from 'react';
import { IconButton } from '../../components/ui';
import { canFlip, canTurn, flipObject, hangs, turnBy } from '../../model/arrange';
import { makeLookup } from '../../model/budget';
import { backSide } from '../../model/geometry';
import type { ObjectSlot, Room } from '../../model/types';
import { useStore } from '../../store';

/** Turn, flip and lock, for the buttons and the keyboard. */
export function placing(room: Room, slot: ObjectSlot) {
  const { edit, setView, view, project } = useStore.getState();
  const lookup = makeLookup(project.catalog);
  const put = (next: Room) => { if (next !== room) edit((p) => { p.rooms = p.rooms.map((r) => (r.id === room.id ? next : r)); }); };
  return {
    turn: (quarters: 1 | -1) => {
      const next = turnBy(room, slot.id, lookup, quarters);
      put(next);
      // Facing a wall, follow the thing to the wall it went to.
      const now = next.slots.find((s): s is ObjectSlot => s.id === slot.id && s.kind === 'object');
      if (view !== 'plan' && now) setView(backSide(now));
    },
    flip: () => put(flipObject(room, slot.id)),
    lock: () => edit((p) => { const s = p.rooms.find((r) => r.id === room.id)!.slots.find((x) => x.id === slot.id); if (s?.kind === 'object') s.locked = !s.locked; }),
  };
}

export function ObjectBar({ room, slot }: { room: Room; slot: ObjectSlot }) {
  const act = useMemo(() => placing(room, slot), [room, slot]);
  const wall = hangs(slot);
  return (
    <span className="object-bar" role="toolbar" aria-label={`Place ${slot.label}`}>
      {canTurn(slot) && <IconButton icon="turnLeft" label={wall ? 'Previous wall' : 'Turn left'} disabled={slot.locked} onClick={() => act.turn(-1)} />}
      {canTurn(slot) && <IconButton icon="turn" label={wall ? 'Next wall (R)' : 'Turn right (R)'} disabled={slot.locked} onClick={() => act.turn(1)} />}
      {canFlip(room, slot) && <IconButton icon="flip" label="Swap left and right" disabled={slot.locked} onClick={act.flip} />}
      <IconButton icon={slot.locked ? 'lock' : 'unlock'} label={slot.locked ? 'Unlock' : 'Lock in place'} pressed={!!slot.locked} onClick={act.lock} />
    </span>
  );
}
