import { useMemo } from 'react';
import { IconButton, Segmented } from '../../components/ui';
import { canFlip, canTurn, flipObject, hangs, turnBy } from '../../model/arrange';
import { makeLookup } from '../../model/budget';
import { backSide } from '../../model/geometry';
import { OPENING_NAMES } from '../../model/parts';
import type { ObjectSlot, Opening, Room } from '../../model/types';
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

/** What kind of opening it is, and a way to take it out. */
export function OpeningBar({ room, opening }: { room: Room; opening: Opening }) {
  const { edit, selectSlot, say, close } = useStore.getState();
  const openings = (f: (list: Opening[]) => Opening[]) => edit((p) => { const r = p.rooms.find((x) => x.id === room.id)!; r.openings = f(r.openings); });
  return (
    <span className="object-bar">
      <Segmented<Opening['kind']>
        label="Type" value={opening.kind} options={(['door', 'window', 'cased'] as const).map((k) => ({ value: k, label: OPENING_NAMES[k], icon: k }))}
        onChange={(kind) => openings((list) => list.map((o) => (o.id === opening.id ? { ...o, kind, sill: kind === 'window' ? o.sill || 36 : 0 } : o)))}
      />
      <IconButton icon="trash" className="danger" label={`Remove this ${OPENING_NAMES[opening.kind].toLowerCase()}`} onClick={() => {
        openings((list) => list.filter((o) => o.id !== opening.id));
        selectSlot(null);
        if (useStore.getState().dialogs.at(-1)?.kind === 'slot') close();
        say(`Removed a ${OPENING_NAMES[opening.kind].toLowerCase()} from ${room.name}.`, true);
      }} />
    </span>
  );
}
