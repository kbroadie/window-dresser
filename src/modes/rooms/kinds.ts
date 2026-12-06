import type { IconName } from '../../components/icons';

/** What a sample can be, in the order they are offered. */
export const KINDS: { category: string; label: string; icon: IconName; width: number }[] = [
  { category: 'Floor', label: 'Floor', icon: 'grid', width: 12 },
  { category: 'Countertop', label: 'Countertop', icon: 'layers', width: 24 },
  { category: 'Vanity', label: 'Vanity', icon: 'faucet', width: 24 },
  { category: 'Base cabinets', label: 'Cabinets', icon: 'kit', width: 24 },
  { category: 'Backsplash', label: 'Backsplash', icon: 'half', width: 12 },
  { category: 'Wall tile', label: 'Wall tile', icon: 'walls', width: 12 },
  { category: 'Wall paint', label: 'Paint', icon: 'mixer', width: 6 },
];
export const kindOf = (category: string) => KINDS.find((k) => k.category === category);
