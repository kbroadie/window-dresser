import { useMemo, type ReactNode } from 'react';
import { categoryIcon, OPENING_ICONS } from '../../components/icons';
import { OptionThumb } from '../../components/OptionThumb';
import { Icon, IconButton, type IconName } from '../../components/ui';
import { categoriesFor, coverOf, openingRooms, sameTarget } from '../../model/apply';
import { makeLookup } from '../../model/lookup';
import { categoryRank } from '../../model/categories';
import { fitIssues, nameOf, OPENING_NAMES } from '../../model/place';
import { facesOf, floorName, formatIn } from '../../model/structure';
import { roomOf } from '../../model/things';
import type { Option, Target } from '../../model/types';
import { useStore } from '../../store';
import { useRig } from './rig';

/** Everything in the room as a list, for finding things you can't see and for keyboards and screen readers. */
export function ListDrawer() {
  const { world, hands } = useRig();
  const project = useStore((s) => s.project), roomId = useStore((s) => s.roomId), sel = useStore((s) => s.sel);
  const { open } = useStore.getState();
  const lookup = useMemo(() => makeLookup(project.catalog), [project.catalog]), room = project.rooms.find((r) => r.id === roomId)!;
  const things = project.things.filter((t) => roomOf(project, t, lookup) === roomId).sort((a, b) => categoryRank(a.category) - categoryRank(b.category));
  const ids = new Set(things.map((t) => t.id)), issues = useMemo(() => fitIssues(project, project.things, lookup), [project, lookup]).filter((i) => ids.has(i.id));
  const openings = project.openings.filter((o) => openingRooms(project, o).includes(roomId)), walls = facesOf(project, roomId);
  const go = (t: Target) => { if (!sameTarget(project, t, sel)) { useStore.getState().hold(null); hands.choose(t); } world.face(t); };
  const row = (t: Target, label: string, option: Option | undefined, icon: IconName, note?: string): ReactNode => (
    <li key={JSON.stringify(t)}><button className="item-row" aria-pressed={sameTarget(project, t, sel)} onClick={() => go(t)}>
      {option && !option.isNone ? <OptionThumb option={option} /> : <span className="thumb blank"><Icon name={icon} size={20} /></span>}
      <span><strong>{label}</strong><small>{note ?? (option ? option.name : 'As it is now')}</small></span>
    </button></li>
  );
  const surface = (t: Target, label: string, icon: IconName) => row(t, label, lookup(coverOf(room, t)?.optionId), icon);
  return (
    <aside className="hud drawer" aria-label={`Everything in ${room.name}`}>
      <div className="drawer-head">
        <h2>{room.name}</h2>
        <span className="icons">
          <IconButton icon="settings" label="Room name and notes" onClick={() => open({ kind: 'room', roomId })} />
          <IconButton icon="close" label="Close the list" onClick={() => useStore.setState({ list: false })} />
        </span>
      </div>
      {issues.length > 0 && <div className="issues" role="group" aria-label="Check these">{issues.map((i) => <button key={i.id + i.text} onClick={() => go({ kind: 'thing', id: i.id })}><Icon name="warn" size={16} /> {i.text}</button>)}</div>}
      {things.length > 0 && <><h3>In the room</h3><ul>{things.map((t) => row({ kind: 'thing', id: t.id }, nameOf(t, lookup), lookup(t.optionId), categoryIcon(t.category), t.optionId ? t.category : 'As it is now'))}</ul></>}
      <h3>Surfaces</h3>
      <ul>
        {room.shape.length > 0 && surface({ kind: 'floor', room: roomId }, floorName(room), 'floor')}
        {room.shape.length > 0 && !room.sky && surface({ kind: 'ceiling', room: roomId }, 'Ceiling', 'ceiling')}
        {walls.map((f) => { const lo = Math.min(...f.strips.map((s) => s.c0)), hi = Math.max(...f.strips.map((s) => s.c1)); return surface({ kind: 'wall', room: roomId, face: f.id }, `Wall, ${formatIn(hi - lo)}`, 'wall'); })}
      </ul>
      {openings.length > 0 && <><h3>Doors and windows</h3><ul>{openings.map((o) => row({ kind: 'opening', id: o.id }, OPENING_NAMES[o.kind], lookup(o.optionId), OPENING_ICONS[o.kind], lookup(o.optionId)?.name ?? (categoriesFor(project, { kind: 'opening', id: o.id }).length ? 'As it is now' : `${formatIn(o.w)} wide`)))}</ul></>}
    </aside>
  );
}
