import { createContext, useContext } from 'react';
import type { World } from '../../world/World';
import type { Hands } from './hands';

/** The 3D view and the hands working in it, for the buttons around it. */
export interface Rig { world: World; hands: Hands }
export const RigContext = createContext<Rig | null>(null);
export const useRig = () => useContext(RigContext)!;
