import { useMemo, useState } from 'react';
import { Compass } from '../../components/Compass';
import { usePlaces, wallPlace, WallIcon } from '../../components/icons';
import { IconButton, Segmented, useNarrow } from '../../components/ui';
import { makeLookup } from '../../model/budget';
import { SIDES } from '../../model/types';
import { RENDERERS } from '../../render';
import { useRoom, useStore, type View } from '../../store';
import { houseBox } from '../build/HouseView';
import { RoomOnPlan } from '../build/PlanEditor';

type Look = 'house' | 'plan' | 'wall';

/** Walk through the house. Nothing here can be changed, and the drawings have no words or numbers on them. */
export function Showroom() {
  const { rooms, catalog } = useStore((s) => s.project);
  const textures = useStore((s) => s.textures), turn = useStore((s) => s.turn);
  const places = usePlaces(), narrow = useNarrow();
  const { pickRoom } = useStore.getState();
  const room = useRoom();
  const lookup = useMemo(() => makeLookup(catalog), [catalog]);
  const [house, setHouse] = useState(true);
  const [view, setView] = useState<View>('N');
  const enter = (id: string) => { pickRoom(id); setView('N'); setHouse(false); };
  const aside = (by: 1 | 3) => { if (view !== 'plan') setView(SIDES[(SIDES.indexOf(view) + by) % 4]); };
  const box = houseBox(rooms, turn);
  const R = view === 'plan' ? RENDERERS.plan.Component : RENDERERS.elevation.Component;
  const above = house || view === 'plan';
  return (
    <main className="showroom">
      <div className="showroom-stage">
        {house ? (
          <svg className="drawing" viewBox={box.viewBox} role="group" aria-label="Whole house. Choose a room to go in.">
            <g transform={box.transform}>{rooms.map((r) => (
              <g key={r.id} className="house-room" role="button" tabIndex={0} aria-label={`Go into ${r.name}`} data-room={r.id} onClick={() => enter(r.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter(r.id); } }}>
                <RoomOnPlan room={r} textures={textures} />
                <rect className="house-hit" x={r.map.x} y={r.map.y} width={r.map.w} height={r.map.h} />
              </g>
            ))}</g>
          </svg>
        ) : <R room={room} lookup={lookup} textures={textures} side={view === 'plan' ? undefined : view} turn={turn} dims={false} />}
        {above && !narrow && <Compass letter={false} />}
      </div>
      <nav className="showroom-nav" aria-label="Look around">
        <Segmented<Look>
          label="View" value={house ? 'house' : view === 'plan' ? 'plan' : 'wall'}
          options={[{ value: 'house', label: 'Whole house', icon: 'house' }, { value: 'plan', label: 'From above', icon: 'plan' }, { value: 'wall', label: 'Inside the room', icon: 'elevation' }]}
          onChange={(v) => { setHouse(v === 'house'); if (v === 'plan') setView('plan'); else if (v === 'wall' && view === 'plan') setView('N'); }}
        />
        {above && narrow && <Compass letter={false} inline />}
        {!house && view !== 'plan' && (
          <span className="icons">
            <IconButton icon="left" label="Turn left" size={22} onClick={() => aside(3)} />
            <span className="facing" role="img" aria-label={wallPlace(places[view])}><WallIcon side={view} size={22} /></span>
            <IconButton icon="right" label="Turn right" size={22} onClick={() => aside(1)} />
          </span>
        )}
      </nav>
    </main>
  );
}
