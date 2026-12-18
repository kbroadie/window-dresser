import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { RoomCameraController } from './RoomCameraController';
import type { RoomCameraConfig } from './types';

/** Enough of a page to send it events. The view is 1000 by 500 pixels. */
function setup(more: Partial<RoomCameraConfig> = {}) {
  const win = Object.assign(new EventTarget(), { navigator: { getGamepads: () => pads } }), pads: unknown[] = [];
  const doc = Object.assign(new EventTarget(), { defaultView: win, activeElement: null as unknown, pointerLockElement: null as unknown, exitPointerLock: () => { doc.pointerLockElement = null; doc.dispatchEvent(new Event('pointerlockchange')); } });
  const dom = Object.assign(new EventTarget(), { ownerDocument: doc, style: {}, clientWidth: 1000, clientHeight: 500, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 500 }), setPointerCapture: () => {}, asked: 0, requestPointerLock: () => { dom.asked++; return Promise.resolve(); } });
  const camera = new THREE.PerspectiveCamera(60, 2, 0.1, 100);
  camera.position.set(0, 1.65, 0); camera.updateMatrixWorld();
  // A wall 5 m ahead, 10 m across, and a floor.
  const wall = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 0.2)), floor = new THREE.Mesh(new THREE.BoxGeometry(20, 0.2, 20));
  wall.position.set(0, 2, -5.1); floor.position.set(0, -0.1, 0);
  const scene = new THREE.Group().add(wall, floor); scene.updateMatrixWorld(true);
  const c = new RoomCameraController({ camera, domElement: dom as unknown as HTMLElement, raycastTargets: [scene], roomBounds: new THREE.Box3(new THREE.Vector3(-10, 0, -10), new THREE.Vector3(10, 30, 10)), ...more });
  const send = (to: EventTarget, type: string, props: object) => { const e = Object.assign(new Event(type, { cancelable: true }), props); to.dispatchEvent(e); return e; };
  const at = { x: 500, y: 250 }, bit = [1, 4, 2];
  const mouse = {
    down: (button: number, keys: object = {}) => send(dom, 'pointerdown', { pointerType: 'mouse', pointerId: 1, button, buttons: bit[button], clientX: at.x, clientY: at.y, ...keys }),
    move: (dx: number, dy: number, button: number) => { if (!doc.pointerLockElement) { at.x += dx; at.y += dy; } return send(dom, 'pointermove', { pointerType: 'mouse', pointerId: 1, button: -1, buttons: bit[button], clientX: at.x, clientY: at.y, movementX: dx, movementY: dy }); },
    up: (button: number) => send(dom, 'pointerup', { pointerType: 'mouse', pointerId: 1, button, buttons: 0, clientX: at.x, clientY: at.y }),
    wheel: (deltaY: number, x = 500, y = 250) => send(dom, 'wheel', { deltaY, deltaX: 0, deltaMode: 0, clientX: x, clientY: y }),
  };
  const touch = (type: string, pointerId: number, clientX: number, clientY: number, time?: number) => { const e = Object.assign(new Event(type, { cancelable: true }), { pointerType: 'touch', pointerId, button: 0, buttons: 1, clientX, clientY }); if (time !== undefined) Object.defineProperty(e, 'timeStamp', { value: time }); dom.dispatchEvent(e); };
  const key = (code: string, props: object = {}) => send(win, 'keydown', { code, key: code, ...props }), keyUp = (code: string) => send(win, 'keyup', { code, key: code });
  const run = (secs: number) => { for (let t = 0; t < secs; t += 1 / 60) c.update(1 / 60); };
  const lock = () => { doc.pointerLockElement = dom; doc.dispatchEvent(new Event('pointerlockchange')); };
  const ahead = () => camera.getWorldDirection(new THREE.Vector3());
  return { c, camera, dom, doc, win, pads, mouse, touch, key, keyUp, run, lock, ahead, wall };
}
const near = (v: THREE.Vector3, [x, y, z]: number[], digits = 2) => { expect(v.x).toBeCloseTo(x, digits); expect(v.y).toBeCloseTo(y, digits); expect(v.z).toBeCloseTo(z, digits); };
/** Where a point shows on the screen, in pixels. */
const onScreen = (camera: THREE.Camera, p: THREE.Vector3) => { camera.updateMatrixWorld(); const v = p.clone().project(camera); return [(v.x + 1) * 500, (1 - v.y) * 250]; };

describe('the mouse', () => {
  it('never moves the camera with the left button alone', () => {
    const { c, camera, mouse, run } = setup(), was = camera.matrix.clone().compose(camera.position, camera.quaternion, camera.scale);
    mouse.down(0); mouse.move(200, 120, 0); run(0.5); mouse.up(0); run(0.5);
    expect(c.getState()).toBe('IDLE');
    expect(camera.matrix.clone().compose(camera.position, camera.quaternion, camera.scale).equals(was)).toBe(true);
  });

  it('looks around with the right button, up to 85 degrees, without moving or rolling', () => {
    const { c, camera, mouse, run, ahead } = setup({ lookSpeed: 0.01 });
    mouse.down(2); expect(c.getState()).toBe('FLY');
    mouse.move(50, 0, 2); run(0.1);
    expect(ahead().x).toBeCloseTo(Math.sin(0.5));
    for (let i = 0; i < 10; i++) mouse.move(0, -100, 2);
    run(0.1);
    expect(c.getPitch()).toBeCloseTo(THREE.MathUtils.degToRad(85));
    near(camera.position, [0, 1.65, 0]);
    expect(new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ').z).toBeCloseTo(0);
    mouse.up(2); expect(c.getState()).toBe('IDLE');
  });

  it('tells a right click from a right drag', () => {
    const { c, dom, mouse } = setup();
    mouse.down(2); mouse.move(1, 1, 2); mouse.up(2);
    expect([c.flew, dom.asked]).toEqual([false, 0]);
    mouse.down(2); mouse.move(20, 0, 2);
    expect([c.flew, dom.asked]).toEqual([true, 1]);
  });

  it('holds the pointer, drops the first move after and any wild one, and carries on if the pointer is let go', () => {
    const { c, doc, mouse, lock } = setup({ lookSpeed: 0.001 });
    mouse.down(2); mouse.move(10, 0, 2); lock();
    expect(c.isPointerLocked).toBe(true);
    const from = c.getYaw();
    mouse.move(900, 0, 2); expect(c.getYaw()).toBe(from);
    mouse.move(900, 0, 2); expect(c.getYaw()).toBeCloseTo(from - 0.15);
    doc.exitPointerLock();
    expect([c.isPointerLocked, c.getState()]).toEqual([false, 'FLY']);
    mouse.move(5, 0, 2); mouse.move(100, 0, 2);
    expect(c.getYaw()).toBeCloseTo(from - 0.25);
    // Granted only after the button was let go, it is given straight back.
    mouse.up(2); lock(); expect(doc.pointerLockElement).toBeNull();
  });

  it('flies with the keys, with or without the right button, no faster on a slant, and faster with Shift', () => {
    const far = (codes: string[], button = false) => { const s = setup({ roomBounds: undefined }); for (const k of codes) s.key(k); if (button) s.mouse.down(2); s.run(1); const a = s.camera.position.clone(); s.run(1); return s.camera.position.distanceTo(a); };
    expect(far(['KeyW'])).toBeCloseTo(4, 0); expect(far(['KeyW'], true)).toBeCloseTo(far(['KeyW']), 3);
    expect(far(['KeyW', 'KeyD'])).toBeCloseTo(far(['KeyW']), 3);
    expect(far(['KeyW', 'ShiftLeft']) / far(['KeyW'])).toBeCloseTo(2.5, 2);
    expect(far(['KeyE'])).toBeCloseTo(4, 0);
  });

  it('goes up and down with Q and E only with the right button where they do something else', () => {
    const s = setup({ roomBounds: undefined }); s.c.liftKeys = false;
    s.key('KeyE'); s.run(1); near(s.camera.position, [0, 1.65, 0]);
    s.mouse.down(2); s.run(1); expect(s.camera.position.y).toBeGreaterThan(3);
  });

  it('changes how fast it flies with the wheel, between a half and 25', () => {
    let told = 0;
    const { c, mouse } = setup({ onSpeedChange: (v) => { told = v; } });
    mouse.down(2); mouse.wheel(-100); expect([c.getFlySpeed(), told]).toEqual([4.6, 4.6]);
    for (let i = 0; i < 40; i++) mouse.wheel(-100); expect(c.getFlySpeed()).toBe(25);
    for (let i = 0; i < 80; i++) mouse.wheel(100); expect(c.getFlySpeed()).toBe(0.5);
  });

  it('goes around what is ahead with the middle button, or Alt and the left one', () => {
    for (const [button, keys] of [[1, {}], [0, { altKey: true }]] as const) {
      const { c, camera, mouse, run, ahead } = setup();
      mouse.down(button, keys); expect(c.getState()).toBe('ORBIT');
      mouse.move(60, 40, button); run(1.5);
      near(c.targetPivot, [0, 1.65, -5]);
      expect(camera.position.distanceTo(c.targetPivot)).toBeCloseTo(5);
      expect(camera.position.y).toBeGreaterThan(2);
      near(ahead(), c.targetPivot.clone().sub(camera.position).normalize().toArray());
      // Not over the top.
      for (let i = 0; i < 10; i++) mouse.move(0, 100, button);
      run(2); expect(c.getPitch()).toBeCloseTo(0.05 - Math.PI / 2);
    }
  });

  it('slides with Shift, keeping what is under the pointer there', () => {
    const { c, camera, mouse, run } = setup(), spot = new THREE.Vector3(0, 1.65, -5);
    mouse.down(1, { shiftKey: true }); expect(c.getState()).toBe('PAN');
    mouse.move(80, -30, 1); run(0.2);
    const [x, y] = onScreen(camera, spot);
    expect([Math.round(x), Math.round(y)]).toEqual([580, 220]);
  });

  it('zooms toward what is under the pointer, 12% a notch, and not through it', () => {
    const { camera, mouse, run } = setup(), spot = new THREE.Vector3(1, 2.2, -5), [x, y] = onScreen(camera, spot), far = camera.position.distanceTo(spot);
    mouse.wheel(-100, x, y); run(1.5);
    expect(camera.position.distanceTo(spot) / far).toBeCloseTo(0.88, 2);
    const now = onScreen(camera, spot); expect(Math.hypot(now[0] - x, now[1] - y)).toBeLessThan(0.5);
    for (let i = 0; i < 60; i++) mouse.wheel(-100, x, y); run(3);
    expect(camera.position.distanceTo(spot)).toBeCloseTo(0.3, 2);
    mouse.wheel(100, x, y); run(1.5); expect(camera.position.distanceTo(spot)).toBeGreaterThan(0.32);
  });

  it('passes over what is hidden', () => {
    const { c, mouse, wall } = setup(); wall.visible = false;
    mouse.down(1); expect(c.targetPivot.z).toBeCloseTo(-2);
  });

  it('leaves the wheel and everything else alone while it is off', () => {
    const { c, camera, mouse, key, run } = setup();
    c.setEnabled(false);
    expect(mouse.wheel(-100).defaultPrevented).toBe(false);
    mouse.down(2); mouse.move(50, 0, 2); key('KeyT'); run(1);
    near(camera.position, [0, 1.65, 0]); expect(c.getMode()).toBe('ORBIT');
  });
});

describe('the bounds', () => {
  it('slides along a side, with what it looks at', () => {
    const { c, camera, key, mouse, run } = setup({ lookSpeed: 0.01 });
    mouse.down(2); mouse.move(78, 0, 2); key('KeyW'); run(6);
    expect(camera.position.x).toBeCloseTo(9.9); expect(camera.position.z).toBeLessThan(-8);
    expect(camera.position.distanceTo(c.targetPivot)).toBeCloseTo(2, 3);
  });
});

describe('the keys', () => {
  it('frames what it is given in about a third of a second', () => {
    const box = new THREE.Box3(new THREE.Vector3(2, 0, -4), new THREE.Vector3(3, 1, -3)), { c, camera, key, run, ahead } = setup({ frameTarget: () => box });
    key('KeyF'); expect(c.getState()).toBe('TRANSITION'); run(0.4); expect(c.getState()).toBe('IDLE');
    near(c.targetPivot, [2.5, 0.5, -3.5]); near(ahead(), [0, 0, -1]);
    expect(camera.position.distanceTo(c.targetPivot)).toBeCloseTo((Math.sqrt(3) / 2 / Math.sin(Math.PI / 6)) * 1.35);
  });

  it('walks at eye height, level however far up you look', () => {
    const { c, camera, key, keyUp, mouse, run } = setup({ lookSpeed: 0.01 });
    c.restoreState({ position: [0, 2.6, 4], target: [0, 2.6, 0] });
    key('KeyG'); expect(c.getMode()).toBe('WALK');
    let least = 9; for (let i = 0; i < 90; i++) { c.update(1 / 60); least = Math.min(least, camera.position.y); }
    expect(camera.position.y).toBeCloseTo(1.65); expect(least).toBeGreaterThan(1.649);
    mouse.down(2); mouse.move(0, -120, 2); key('KeyW'); key('KeyE'); run(1);
    expect(camera.position.z).toBeLessThan(0.6); expect(camera.position.y).toBeCloseTo(1.65);
    keyUp('KeyW'); mouse.up(2); key('KeyG'); expect(c.getMode()).toBe('ORBIT');
  });

  it('goes up over a corner of the house and comes back to the same spot', () => {
    const { c, camera, key, run, ahead } = setup({ isoFrame: () => ({ center: new THREE.Vector3(1, 0, -2), half: 6 }) });
    const was = [...camera.position.toArray(), ...ahead().toArray()];
    // How much shows goes steadily from one to the other, however far back the camera goes.
    key('KeyT'); let half = c.getHalf(); const first = half;
    for (let i = 0; i < 30; i++) { c.update(1 / 60); expect(c.getHalf()).toBeGreaterThanOrEqual(half - 1e-6); half = c.getHalf(); }
    expect(first).toBeCloseTo(5 * Math.tan(Math.PI / 6));
    expect(c.getMode()).toBe('ISO'); near(c.targetPivot, [1, 0, -2]); expect(c.getHalf()).toBeCloseTo(6); expect(c.isFlat).toBe(true);
    // The same slant to all three ways.
    near(ahead().set(Math.abs(ahead().x), Math.abs(ahead().y), Math.abs(ahead().z)), [1 / Math.sqrt(3), 1 / Math.sqrt(3), 1 / Math.sqrt(3)], 4);
    key('KeyT'); run(0.5);
    expect(c.getMode()).toBe('ORBIT'); expect(camera.fov).toBe(60);
    [...camera.position.toArray(), ...ahead().toArray()].forEach((v, i) => expect(v).toBeCloseTo(was[i], 4));
  });

  it('stops a glide at once when you take over, and finishes one into the isometric view', () => {
    for (const take of [(s: ReturnType<typeof setup>) => s.mouse.down(0), (s: ReturnType<typeof setup>) => s.mouse.wheel(-1), (s: ReturnType<typeof setup>) => s.key('KeyW'), (s: ReturnType<typeof setup>) => s.touch('pointerdown', 5, 10, 10)]) {
      const s = setup(); s.key('KeyF'); s.run(0.1); expect(s.c.getState()).toBe('TRANSITION'); take(s); expect(s.c.getState()).not.toBe('TRANSITION');
      const t = setup(); t.key('KeyT'); t.run(0.1); expect(t.c.isFlat).toBe(false); take(t); expect([t.c.isFlat, t.c.getMode()]).toEqual([true, 'ISO']); expect(t.camera.fov).toBeCloseTo(8);
    }
  });

  it('faces north, east, south and west around the same point', () => {
    const { c, camera, key, mouse, run, ahead } = setup({ northYaw: Math.PI, roomBounds: undefined });
    mouse.down(1); mouse.up(1);
    for (const [code, x, z] of [['Digit1', 0, 1], ['Digit2', -1, 0], ['Digit3', 0, -1], ['Digit4', 1, 0]] as const) { key(code); run(0.5); near(ahead(), [x, 0, z]); near(c.targetPivot, [0, 1.65, -5]); expect(camera.position.distanceTo(c.targetPivot)).toBeCloseTo(5); }
    c.cardinalKeys = false; expect(key('Digit1').defaultPrevented).toBe(false);
  });

  it('keeps out of the way of typing', () => {
    const { c, doc, key } = setup();
    for (const el of [{ tagName: 'INPUT' }, { tagName: 'TEXTAREA' }, { tagName: 'SELECT' }, { tagName: 'DIV', isContentEditable: true }]) { doc.activeElement = el; key('KeyT'); expect(c.getMode()).toBe('ORBIT'); }
  });
});

describe('the isometric view', () => {
  const up = () => { const s = setup({ isoFrame: () => ({ center: new THREE.Vector3(), half: 5 }) }); s.key('KeyT'); s.run(0.5); return s; };
  /** Where a spot is on the screen with nothing smaller for being farther away. */
  const flat = (s: ReturnType<typeof setup>, p: THREE.Vector3) => {
    const h = s.c.getHalf(), o = new THREE.OrthographicCamera(-h * 2, h * 2, h, -h, 0.1, 500); o.position.copy(s.camera.position); o.quaternion.copy(s.camera.quaternion); return onScreen(o, p);
  };

  it('slides along the floor with the left button, keeping what is under the pointer there', () => {
    const s = up(), spot = new THREE.Vector3(1, 0, 2), [x, y] = flat(s, spot);
    s.mouse.down(0); expect(s.c.getState()).toBe('PAN'); s.mouse.move(60, 35, 0); s.mouse.up(0); s.run(0.3);
    const [u, v] = flat(s, spot); expect(u - x).toBeCloseTo(60, 1); expect(v - y).toBeCloseTo(35, 1); expect(s.c.targetPivot.y).toBe(0);
  });

  it('zooms with the spot under the pointer staying put, between its limits', () => {
    const s = up(), spot = new THREE.Vector3(2, 0, 1), [x, y] = flat(s, spot);
    s.mouse.wheel(-200, x, y); s.run(1.5);
    const [u, v] = flat(s, spot); expect(Math.hypot(u - x, v - y)).toBeLessThan(0.2); expect(s.c.getHalf()).toBeCloseTo(5 * 0.88 ** 2, 2);
    for (let i = 0; i < 60; i++) s.mouse.wheel(-200); s.run(2); expect(s.c.getHalf()).toBeCloseTo(0.5, 2);
    for (let i = 0; i < 90; i++) s.mouse.wheel(200); s.run(2); expect(s.c.getHalf()).toBeCloseTo(25, 1);
  });

  it('turns and tips with the right button, stays that way for the next time, and tells a right click from a drag', () => {
    const s = up(), yaw = s.c.getYaw();
    s.mouse.down(2); s.mouse.move(1, 0, 2); s.mouse.up(2); expect(s.c.flew).toBe(false);
    s.mouse.down(2); s.mouse.move(50, 0, 2); expect([s.c.flew, s.dom.asked]).toEqual([true, 0]);
    for (let i = 0; i < 9; i++) s.mouse.move(0, 100, 2);
    s.mouse.up(2); s.run(2);
    expect(s.c.getYaw()).toBeCloseTo(yaw - (50 * Math.PI * 2) / 500, 2); expect(s.ahead().y).toBeCloseTo(-1, 3);
    s.mouse.down(2); for (let i = 0; i < 9; i++) s.mouse.move(0, -100, 2); s.mouse.up(2); s.run(2); expect(s.c.getPitch()).toBeCloseTo(-Math.PI / 9, 3);
    const now = s.c.getYaw(); s.key('KeyT'); s.run(0.5); s.key('KeyT'); s.run(0.5);
    expect(s.c.getYaw()).toBeCloseTo(now, 2); expect(s.c.getPitch()).toBeCloseTo(-Math.PI / 9, 2);
  });

  it('moves with the keys, without the right button, and goes to what is tapped twice', () => {
    const s = up(); s.key('KeyD'); s.run(0.5); s.keyUp('KeyD'); s.run(0.6); expect(s.c.targetPivot.length()).toBeGreaterThan(1); expect(s.c.targetPivot.y).toBe(0);
    const spot = s.c.targetPivot.clone().add(new THREE.Vector3(1, 0, -1)), [x, y] = flat(s, spot), half = s.c.getHalf();
    for (const t of [1000, 1150]) { s.touch('pointerdown', 1, x, y, t); s.touch('pointerup', 1, x, y, t + 40); }
    s.run(0.5); near(s.c.targetPivot, spot.toArray()); expect(s.c.getHalf()).toBeCloseTo(half * 0.7);
  });
});

describe('fingers', () => {
  it('goes around with one, or looks around on foot', () => {
    const a = setup();
    a.touch('pointerdown', 1, 300, 200); expect(a.c.getState()).toBe('TOUCH');
    a.touch('pointermove', 1, 310, 200); a.touch('pointermove', 1, 350, 200); a.run(1.5);
    near(a.c.targetPivot, [0, 1.65, -5]); expect(a.camera.position.x).toBeLessThan(-1);
    a.touch('pointerup', 1, 350, 200); expect(a.c.getState()).toBe('IDLE');
    const b = setup(); b.c.setMode('WALK');
    b.touch('pointerdown', 1, 300, 200); b.touch('pointermove', 1, 310, 200); b.touch('pointermove', 1, 350, 200); b.run(1);
    near(b.camera.position, [0, 1.65, 0]); expect(b.ahead().x).toBeLessThan(-0.05);
  });

  it('comes closer and slides with two', () => {
    const { c, camera, touch, run } = setup();
    touch('pointerdown', 1, 450, 250); touch('pointerdown', 2, 550, 250);
    touch('pointermove', 1, 400, 250); touch('pointermove', 2, 600, 250); run(0.1);
    expect(camera.position.distanceTo(c.targetPivot)).toBeCloseTo(2.5, 1); expect(camera.position.z).toBeCloseTo(-2.5, 1);
    const x = camera.position.x; touch('pointermove', 1, 440, 250); touch('pointermove', 2, 640, 250); run(0.1);
    expect(camera.position.x).toBeLessThan(x - 0.05);
  });

  it('goes to what is tapped twice, 30% closer', () => {
    const { c, camera, touch, run } = setup(), spot = new THREE.Vector3(1, 2, -5), [x, y] = onScreen(camera, spot), far = camera.position.distanceTo(spot);
    for (const t of [1000, 1150]) { touch('pointerdown', 1, x, y, t); touch('pointerup', 1, x, y, t + 40); }
    run(0.5); near(c.targetPivot, [1, 2, -5]); expect(camera.position.distanceTo(spot) / far).toBeCloseTo(0.7);
  });

  it('starts a pinch with a finger that something else had hold of', () => {
    const { c, camera, touch, run } = setup();
    c.setEnabled(false); touch('pointerdown', 1, 450, 250); c.setEnabled(true);
    touch('pointerdown', 2, 550, 250); touch('pointermove', 2, 650, 250); run(0.1);
    expect(camera.position.z).toBeLessThan(-2);
  });
});

describe('a game controller', () => {
  const buttons = (down: Record<number, number>) => Array.from({ length: 17 }, (_, i) => ({ value: down[i] ?? 0, pressed: !!down[i] }));
  it('moves, looks and rises, with slack in the middle of the sticks', () => {
    const s = setup({ roomBounds: undefined }), g = { mapping: 'standard', axes: [0.1, 0.1, 0.1, 0], buttons: buttons({}) }; s.pads.push(null, g);
    s.run(1); near(s.camera.position, [0, 1.65, 0]); expect(s.c.getState()).toBe('IDLE');
    g.axes = [0, -1, 0, 0]; s.run(1); expect(s.c.getState()).toBe('FLY'); expect(s.camera.position.z).toBeLessThan(-3);
    g.axes = [0, 0, 0, 0]; g.buttons = buttons({ 7: 1 }); const y = s.camera.position.y; s.run(1); expect(s.camera.position.y).toBeGreaterThan(y + 3);
    // Half over turns a good deal less than half as fast.
    const turn = (x: number) => { g.buttons = buttons({}); g.axes = [0, 0, x, 0]; const was = s.c.getYaw(); s.run(0.5); return was - s.c.getYaw(); };
    expect(turn(0.5) / turn(1)).toBeCloseTo((0.35 / 0.85) ** 2, 2);
  });
});

describe('keeping a place', () => {
  it('says where it is and goes back there', () => {
    const { c, camera } = setup();
    c.restoreState({ position: [1, 1.65, 2], target: [4, 1, -2], mode: 'WALK' });
    const { position, target, mode } = c.serializeState();
    expect(mode).toBe('WALK'); near(camera.position, [1, 1.65, 2]);
    near(new THREE.Vector3(...position), [1, 1.65, 2]); near(new THREE.Vector3(...target), [4, 1, -2]);
  });
  it('stops listening when it is done with', () => {
    const { c, camera, mouse, key, run } = setup(); c.dispose();
    mouse.down(2); mouse.move(50, 50, 2); key('KeyT'); mouse.wheel(-100); run(0.5);
    near(camera.position, [0, 1.65, 0]); expect(c.getMode()).toBe('ORBIT');
  });
});
