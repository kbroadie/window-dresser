import { Elevation2D, elevationExtent } from './elevation2d/Elevation2D';
import { Plan2D, planExtent } from './plan2d/Plan2D';
import type { RendererInfo } from './RoomRenderer';

/** To add 3D: write a component that takes RoomRendererProps and add it here. */
export const RENDERERS = {
  plan: { id: 'plan', Component: Plan2D, extent: planExtent },
  elevation: { id: 'elevation', Component: Elevation2D, extent: elevationExtent },
} satisfies Record<string, RendererInfo>;
