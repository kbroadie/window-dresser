import type * as THREE from 'three';

/** How the camera gets around: free around a point, on foot at eye height, or straight down on the plan. */
export type CameraMode = 'ORBIT' | 'WALK' | 'TOPDOWN';

/** What the camera is doing now. It only ever does one of these. */
export type CameraState = 'IDLE' | 'FLY' | 'ORBIT' | 'PAN' | 'TRANSITION' | 'TOUCH';

/** Where to be and what to look at. */
export interface CameraPose { position: THREE.Vector3; target: THREE.Vector3 }

export interface SavedCamera { position: [number, number, number]; target: [number, number, number]; mode: CameraMode }

/** Lengths and speeds here are in meters unless they say otherwise. `unitsPerMeter` turns them into the scene's own units. */
export interface RoomCameraConfig {
  camera: THREE.PerspectiveCamera;
  domElement: HTMLElement;
  /** Floor, walls and furniture, for zooming to the pointer. Anything not showing is passed over. */
  raycastTargets: THREE.Object3D[];
  /** Layers to look for them on, besides the first. */
  raycastLayers?: number[];
  /** Where the camera can go, in the scene's units. */
  roomBounds?: THREE.Box3;
  /** Default: 1.65 */
  eyeHeight?: number;
  /** Default: 4 a second */
  baseFlySpeed?: number;
  /** Default: 12 */
  dampingFactor?: number;
  /** Default: 0.3 */
  minZoomDistance?: number;
  /** Default: 40 */
  maxZoomDistance?: number;
  /** Default: true */
  enableGamepad?: boolean;
  onModeChange?: (mode: CameraMode) => void;
  onSpeedChange?: (speed: number) => void;

  /** How many of the scene's units are in a meter. Default: 1 */
  unitsPerMeter?: number;
  /** The height of the floor you walk on, in the scene's units. Default: 0 */
  floorY?: number;
  /** Keep orbits from going under what they go around. Default: false, since the bounds already stop at the floor. */
  preventSubFloorOrbit?: boolean;
  /** Radians a pixel of mouse turns your head. Default: 0.002 */
  lookSpeed?: number;
  /** Seconds a glide takes. 0 cuts straight there. Default: 0.35 */
  transitionSeconds?: number;
  /** The way you turn to face north, in radians around the Y axis. Default: 0, which is -Z. */
  northYaw?: number;
  /** Degrees the view from above takes in. Narrow looks more like a drawing. Default: 35 */
  topDownFov?: number;
  /** How far up the view from above starts, in the scene's units. Default: far enough to see all of the bounds, or 12 meters. */
  topDownHeight?: (over: THREE.Vector3, yaw: number) => number;
  /** What F frames: what is picked, or a place to look from. Null is the bounds. */
  frameTarget?: () => THREE.Object3D | THREE.Box3 | CameraPose | null;
  /** Moves a spot you are about to stand on clear of anything in the way. */
  clearSpot?: (spot: THREE.Vector3) => void;
}
