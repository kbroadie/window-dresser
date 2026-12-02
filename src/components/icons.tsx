import { SIDES, type RoomType, type Side, type Status, type Unit } from '../model/types';
import { pageSide } from '../render/turn';
import { useStore } from '../store';

const PATHS = {
  undo: 'M9 7H4V2M4 7c2-3 5-4.500 8.500-4.500A7.500 7.500 0 1 1 5 13',
  redo: 'M15 7h5V2M20 7c-2-3-5-4.500-8.500-4.500A7.500 7.500 0 1 0 19 13',
  close: 'M5 5l14 14M19 5L5 19',
  plus: 'M12 4v16M4 12h16',
  minus: 'M4 12h16',
  star: 'M12 3l2.700 5.800 6.300.800-4.600 4.400 1.200 6.300L12 17.200 6.400 20.300l1.200-6.300L3 9.600l6.300-.800z',
  link: 'M14 4h6v6M20 4l-9 9M10 5H5v14h14v-5',
  edit: 'M4 20l1-5L16 4l4 4L9 19z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  turn: 'M20 12a8 8 0 1 1-2.500-5.800M20 3v5h-5',
  down: 'M6 9l6 6 6-6',
  more: 'M5 12h.010M12 12h.010M19 12h.010',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 9h.010',
  warn: 'M12 4l9 16H3zM12 10v4M12 17h.010',
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5',
  check: 'M5 12.500l4.500 4.500L19 7',
  turnLeft: 'M4 12a8 8 0 1 0 2.500-5.800M4 3v5h5',
  flip: 'M12 3v18M8.500 7v10L3 17zM15.500 7v10l5.500 0z',
  unlock: 'M6 11h12v9H6zM8.500 11V7.500a3.500 3.500 0 0 1 6.700-1.400',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  ruler: 'M3 16L16 3l5 5L8 21zM7 12l2 2M10 9l2 2M13 6l2 2',
  share: 'M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2',
  layers: 'M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5',
  house: 'M3 11l9-7 9 7M6 9v11h12V9M10 20v-6h4v6',
  rooms: 'M3 11l9-7 9 7M6 9v11h12V9M12 11v6M9 14h6',
  door: 'M6 20V4h12v16M3 20h18M14.500 12h.010',
  window: 'M5 4h14v16H5zM12 4v16M5 12h14M3 20h18',
  plan: 'M4 4h16v16H4zM13 4v6M13 14v6M4 13h5',
  joined: 'M3 4h18v16H3zM12 4v16M8.500 12h7M10 10l-2 2 2 2M14 10l2 2-2 2',
  walls: 'M4 4h16v16H4zM8 8h8v8H8z',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  compare: 'M12 4v16M8 20h8M5 7h14M5 7l-3 7h6zM19 7l-3 7h6z',
  texture: 'M4 4h16v16H4zM4 12l8-8M4 20L20 4M12 20l8-8',
  import: 'M12 4v11M8 11l4 4 4-4M4 16v4h16v-4',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  grid: 'M4 4h16v16H4zM12 4v16M4 12h16',
  half: 'M4 4h16v16H4zM4 12h16M12 4v8M8 12v8M16 12v8',
  diagonal: 'M4 4h16v16H4zM12 4l8 8-8 8-8-8z',
  checker: 'M4 4h16v16H4z',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  map: 'M9 4L3 6.500v13.500l6-2.500 6 2.500 6-2.500V4l-6 2.500zM9 4v13.500M15 6.500V20',
  elevation: 'M3 5h18v11H3zM3 20h18M8 16v-6h4v6M15 8h3v3h-3z',
  sun: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600L19 19M19 5l-1.400 1.400M6.400 17.600L5 19',
  moon: 'M20 14.500A8.500 8.500 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500z',
  folder: 'M3 6h6l2 2.500h10V19H3z',
  all: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.010M4 12h.010M4 18h.010',
  sort: 'M4 6h16M4 12h11M4 18h6',
  sortLow: 'M7 20V5M3.500 8.500L7 5l3.500 3.500M14 8h2M14 13h4M14 18h7',
  sortHigh: 'M7 4v15M3.500 15.500L7 19l3.500-3.500M14 6h7M14 11h4M14 16h2',
  considering: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M9.500 9.700a2.500 2.500 0 1 1 3.600 2.200c-.800.400-1.100.800-1.100 1.600M12 16.700h.010',
  chosen: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M8 12.300l2.800 2.800L16 9.500',
  ordered: 'M2 6h12v10H2zM14 9.500h4l4 3.500v3h-8M5 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0M15 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  installed: 'M3 11l9-7 9 7M6 9v11h12V9M9 14l2.200 2.200L15.200 12',
  each: 'M4 4h16v16H4zM10 9.500L12.500 8v8',
  cases: 'M3.500 12.500h8V20h-8zM12.500 12.500h8V20h-8zM8 4h8v8H8z',
  roll: 'M8 3h10v15H8M8 3c-4 0-4 5 0 5s4-5 0-5M8 8v10c0 4 5 3 5 0',
  gallon: 'M6 8h12v12H6zM6 8c0-6 12-6 12 0M6 12h12',
  kit: 'M3 9h18v11H3zM8 9V5h8v4M3 14h18M12 12.500v3',
  allowance: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 6.500v11M14.700 9.300c-1.200-1.600-5.300-1.300-5.300.900 0 2.300 5.400 1.300 5.400 3.700 0 2.300-4.300 2.600-5.600.800',
  area: 'M4 4h16v16H4zM8 12V8h4M16 12v4h-4',
  sheet: 'M5 3h10l4 4v14H5zM15 3v4h4',
  bed: 'M3 6v13M3 15h18v4M21 15v-2a3 3 0 0 0-3-3H3M6 10V8h5v2',
  sofa: 'M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3M2 12h3v4h14v-4h3v7H2z',
  plant: 'M12 21v-9M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 16c0-3 2.500-5 7-5 0 3.500-3 5-7 5z',
  hall: 'M4 20V5h16v15M8 20V9h8v11M2 20h20',
  cased: 'M5 21V10a7 7 0 0 1 14 0v11M3 21h18',
  flat: 'M4 12h16M4 8v8M20 8v8',
  north: 'M12 20V5M6 11l6-6 6 6',
  south: 'M12 4v15M6 13l6 6 6-6',
  east: 'M4 12h15M13 6l6 6-6 6',
  west: 'M20 12H5M11 6l-6 6 6 6',
  surround: 'M4 3h16v10M4 3v10M4 8h16M12 3v10M2 13h20v2a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4z',
  tubDoor: 'M3 3h18M5 3v18M19 3v18M3 21h18M12 3v18M9 11v3M15 11v3',
  valve: 'M2 13h6M16 13h6M12 9a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 9V5M8 5h8',
  shower: 'M5 21V6.500a3.500 3.500 0 0 1 7 0V8M8 12a4 4 0 0 1 8 0zM9 15v1.500M12 15v3.500M15 15v1.500',
  hammer: 'M12.500 8.500L4 17l3 3 8.500-8.500M10 4h6l4.500 4.500-3.500 3.500z',
  kitchenFaucet: 'M8 21V8.500a4.500 4.500 0 0 1 9 0V12M15 12h4v3h-4zM5 21h6M8 15H4',
  faucet: 'M6 20v-8h9a5 5 0 0 1 5 5v1h-4v-1h-6v3zM10 12V7M6.500 7h7',
  sconce: 'M8 4h8l2.500 8h-13zM12 12v4M9 16h6v4H9z',
  mirror: 'M5.500 10.500a6.500 8 0 1 0 13 0a6.500 8 0 1 0-13 0M9 10l4-4M12 18.500V22',
  vanity: 'M3 9h18M5 9v11h14V9M12 12v8M10 14.500v2M14 14.500v2M12 9V5H8v1.500',
  toilet: 'M6 3h5v8H6zM4 11h15.500a6 6 0 0 1-6 6H9zM9 17l-1 4h7l-1-4',
  tub: 'M3 12h18v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM6 12V6a2.500 2.500 0 0 1 5 0M7 19l-1 2M17 19l1 2',
  exhaust: 'M4 4h16v16H4zM8 8.500h8M8 12h8M8 15.500h8',
  hood: 'M9 3h6v7l5 5v3H4v-3l5-5z',
  floor: 'M3 19L7 5h10l4 14zM5 12h14M12 5v7M9 12l-1.500 7M15 12l1.500 7',
  paint: 'M4 4h13v5H4zM17 6.500h3.500V12H11v3M9.500 15h3v6h-3z',
  wallpaper: 'M5 3h14v18H5zM12 12c-4 0-5-3-4-5 3 0 4 2 4 5zM12 12c4 0 5-3 4-5-3 0-4 2-4 5zM12 12v6',
  backsplash: 'M3 5h18v14H3zM3 9.700h18M3 14.300h18M9 5v4.700M15 5v4.700M6 9.700v4.600M12 9.700v4.600M18 9.700v4.600M9 14.300V19M15 14.300V19',
  ceiling: 'M3 4h18M5 4l3 4h8l3-4M12 21v-9M8.500 15.500L12 12l3.500 3.500',
  baseboard: 'M4 3v17h17M4 14.500h17M4 17.200h17',
  fridge: 'M6 2.500h12v19H6zM6 10h12M9 5.500v2M9 13v3',
  range: 'M4 3h16v18H4zM4 8.500h16M7 12h10v5.500H7zM7.500 5.800h.010M11 5.800h.010M16.500 5.800h.010',
  dishwasher: 'M4 3h16v18H4zM4 7.500h16M14 5.300h3M6.500 18h11M8 18v-5M11 18v-5M14 18v-5M17 18v-5',
  microwave: 'M2 6h20v12H2zM16 6v12M5 9h8v6H5zM19 9.500h.010M19 12h.010M19 14.500h.010',
  countertop: 'M2 8h20v4H2zM4 12v8M20 12v8M10 8V5h5',
  baseCabinet: 'M3 5h18M4 5v15h16V5M12 5v15M10 8.500v2.500M14 8.500V11',
  upperCabinet: 'M3 4h18v10H3zM12 4v10M10 9.500V12M14 9.500V12M2 20h20',
  sink: 'M3 11h18l-2 8H5zM12 11V6.500a2.500 2.500 0 0 1 5 0',
  washer: 'M5 3h14v18H5zM8 14a4 4 0 1 0 8 0a4 4 0 1 0-8 0M8 6.300h.010M11 6.300h.010M8.200 14.500c1.300-1.500 2.500.800 3.800 0s2.500-1 3.800-.200',
  dryer: 'M5 3h14v18H5zM8 14a4 4 0 1 0 8 0a4 4 0 1 0-8 0M14 6.300h2M11 12c-1 1.300 1 2.700 0 4M13.500 12c-1 1.300 1 2.700 0 4',
  heater: 'M7 5c0-2.500 10-2.500 10 0v14H7zM12 8.500c-2 2.500-2.300 3.300-2.300 4.500a2.300 2.300 0 0 0 4.600 0c0-1.200-.300-2-2.300-4.500M9.500 19v2.500M14.500 19v2.500',
  ceilingFan: 'M12 2v6M10 10a2 2 0 1 0 4 0a2 2 0 1 0-4 0M10 10L2 7.500v4.500zM14 10l8-2.500V12zM9.500 15.500h5',
  pendant: 'M12 2v7M5 16.500a7 7.500 0 0 1 14 0zM10 16.500a2 2.500 0 0 0 4 0',
  hvac: 'M3 5h18v7H3zM6 9h12M7 15c0 2-1.500 2-1.500 4M12 15c0 2-1.500 2-1.500 4M17 15c0 2-1.500 2-1.500 4',
  closet: 'M4 3h16v18H4zM12 3v18M10 11v3M14 11v3',
  handle: 'M4.500 7v5a3 3 0 0 0 3 3h9a3 3 0 0 0 3-3V7M2.500 7h4M17.500 7h4',
  box: 'M3 8l9-5 9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9',
  tag: 'M3 3h8l10 10-8 8L3 11zM7.500 7.500h.010',
} as const;
export type IconName = keyof typeof PATHS;

export const Icon = ({ name, size = 20, fill }: { name: IconName; size?: number; fill?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={name === 'more' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={PATHS[name]} />
    {name === 'checker' && <path d="M4 4h8v8H4zM12 12h8v8h-8z" fill="currentColor" stroke="none" />}
  </svg>
);

/** A room from above with the wall or walls it means drawn thick. */
export function WallIcon({ side: wall, size = 20 }: { side: Side | 'all'; size?: number }) {
  const turn = useStore((s) => s.turn), side = wall === 'all' ? wall : pageSide(wall, turn);
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="square" aria-hidden="true">
    <path d="M5 5h14v14H5z" strokeWidth={side === 'all' ? 4 : 1.3} strokeDasharray={side === 'all' ? undefined : '0.1 2.9'} strokeLinecap={side === 'all' ? 'square' : 'round'} />
    {side !== 'all' && <path d={{ N: 'M5 5h14', E: 'M19 5v14', S: 'M5 19h14', W: 'M5 5v14' }[side]} strokeWidth={4} />}
  </svg>;
}

/** Where each wall is on the page, whichever way the plan is turned. */
export function usePlaces(): Record<Side, string> {
  const turn = useStore((s) => s.turn);
  return Object.fromEntries(SIDES.map((s) => [s, { N: 'top', E: 'right', S: 'bottom', W: 'left' }[pageSide(s, turn)]])) as Record<Side, string>;
}
export const wallPlace = (place: string) => `Wall at the ${place} of the plan`;

const CATEGORY_ICONS: Record<string, IconName> = {
  'Tub surround': 'surround', 'Tub door': 'tubDoor', 'Shower valve': 'valve', 'Tub/shower trim': 'shower', 'Surround install': 'hammer', 'Kitchen faucet': 'kitchenFaucet',
  'Sink faucet': 'faucet', Sconces: 'sconce', Mirror: 'mirror', Vanity: 'vanity', Toilet: 'toilet', Tub: 'tub', 'Exhaust fan': 'exhaust', 'Range hood': 'hood',
  Floor: 'floor', 'Wall paint': 'paint', 'Accent wallpaper': 'wallpaper', Backsplash: 'backsplash', 'Wall tile': 'grid', Ceiling: 'ceiling', 'Baseboard & trim': 'baseboard',
  Refrigerator: 'fridge', Range: 'range', Dishwasher: 'dishwasher', Microwave: 'microwave', Countertop: 'countertop', 'Base cabinets': 'baseCabinet', 'Upper cabinets': 'upperCabinet',
  'Kitchen sink': 'sink', Washer: 'washer', Dryer: 'dryer', 'Water heater': 'heater', 'Ceiling fan': 'ceilingFan', 'Ceiling light': 'pendant', 'Heating & cooling': 'hvac',
  'Interior door': 'door', 'Closet door': 'closet', Window: 'window', Hardware: 'handle', Other: 'box',
};
export const categoryIcon = (name: string): IconName => CATEGORY_ICONS[name] ?? 'tag';

export const STATUSES: { value: Status; label: string; icon: IconName }[] = [
  { value: 'considering', label: 'Considering', icon: 'considering' }, { value: 'chosen', label: 'Chosen', icon: 'chosen' },
  { value: 'ordered', label: 'Ordered', icon: 'ordered' }, { value: 'installed', label: 'Installed', icon: 'installed' },
];

export const UNITS: { value: Unit; label: string; icon: IconName }[] = [
  { value: 'each', label: 'each', icon: 'each' }, { value: 'box', label: 'box', icon: 'box' }, { value: 'case', label: 'case', icon: 'cases' }, { value: 'roll', label: 'roll', icon: 'roll' },
  { value: 'gallon', label: 'gallon', icon: 'gallon' }, { value: 'kit', label: 'kit', icon: 'kit' }, { value: 'sheet', label: 'sheet', icon: 'sheet' },
  { value: 'sq ft', label: 'sq ft', icon: 'area' }, { value: 'linear ft', label: 'linear ft', icon: 'ruler' }, { value: 'allowance', label: 'allowance', icon: 'allowance' },
];

export const ROOM_TYPES: { value: RoomType; label: string; icon: IconName }[] = [
  { value: 'bath', label: 'Bathroom', icon: 'tub' }, { value: 'bedroom', label: 'Bedroom', icon: 'bed' }, { value: 'living', label: 'Living space', icon: 'sofa' }, { value: 'kitchen', label: 'Kitchen', icon: 'range' },
  { value: 'laundry', label: 'Laundry', icon: 'washer' }, { value: 'hall', label: 'Hall', icon: 'hall' }, { value: 'patio', label: 'Patio', icon: 'plant' }, { value: 'other', label: 'Other', icon: 'box' },
];
