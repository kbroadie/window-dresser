import { WALL_AREA } from '../model/categories';
import type { Project } from '../model/types';
import { defaultProject } from './defaultProject';
import { thing } from './house';

/** For the tests: the house as it is, with the products once planned for the primary bath in it. Houses saved from the first measurements still have them. */
export function plannedProject(): Project {
  const p = defaultProject('now'), AROUND = { w: 60, d: 28, h: 80 };
  const kept = new Set(['primary-tub', 'primary-towel-bar', 'primary-paper', 'primary-bath-switch', 'primary-bath-outlet']);
  const bath = ['primary-surround', 'primary-trim', 'primary-tub-door', 'primary-toilet', 'primary-vanity', 'primary-faucet', 'primary-mirror', 'primary-wide-mirror', 'primary-cabinet', 'primary-vanity-light', 'primary-light', 'primary-fan'];
  const gone = new Set(bath.filter((id) => !kept.has(id)));
  return {
    ...p,
    rooms: p.rooms.map((r) => (r.id === 'primary-bath' ? { ...r, cover: { walls: { optionId: 'paint-reef-green' } } } : r)),
    things: [
      ...p.things.filter((t) => !gone.has(t.id)),
      thing('Tub surround', 305, 35, 270, { id: 'primary-surround', on: 'primary-tub', optionId: 'surround-aloha', size: AROUND }),
      thing('Tub/shower trim', 318.625, 5.5, 0, { id: 'primary-trim', on: 'primary-tub', optionId: 'trim-moen-align' }),
      thing('Tub door', 330.25, 35, 270, { id: 'primary-tub-door', on: 'primary-tub', optionId: 'door-esstdg' }),
      thing(WALL_AREA, 353.375, 64.5, 180, { id: 'primary-accent', optionId: 'wallpaper-cassava', size: { w: 38, d: 0.25, h: 120 }, custom: true }),
      thing('Toilet', 352.375, 64.5, 180, { id: 'primary-toilet', optionId: 'toilet-cadet3' }),
      thing('Vanity', 386.375, 64.5, 180, { id: 'primary-vanity', optionId: 'vanity-tcyo-30' }),
      thing('Sink faucet', 386.375, 61.5, 180, { id: 'primary-faucet', on: 'primary-vanity', optionId: 'faucet-homemystique' }),
      thing('Mirror', 386.375, 64.5, 180, { id: 'primary-mirror', on: 'primary-vanity', elev: 43, optionId: 'mirror-adrinfly' }),
      thing('Sconces', 386.375, 64.5, 180, { id: 'primary-sconces', on: 'primary-vanity', elev: 70, repeat: { count: 2, spacing: 15 }, optionId: 'sconce-matrix' }),
      thing('Exhaust fan', 349.5, 24.625, 0, { id: 'primary-fan', optionId: 'fan-broan' }),
    ],
  };
}
