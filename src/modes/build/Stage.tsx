import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Compass } from '../../components/Compass';
import { ROOM_TYPES } from '../../components/icons';
import { Icon, IconButton, useMedia } from '../../components/ui';
import { camera, lookOf } from '../../dialogs/Looks';
import { asTurn } from '../../render/turn';
import { sayPace } from '../../model/legs';
import { clockAt } from '../../model/sun';
import { EDITING } from '../../config';
import type { RoomType } from '../../model/types';
import { lastPose, savePose, useStore } from '../../store';
import { World, type Step } from '../../world/World';
import { Loading } from '../../components/Loading';
import { Bar } from './Bar';
import { Hands } from './hands';
import { ListDrawer } from './ListDrawer';
import { Patterns } from './Patterns';
import { RigContext, useRig, type Rig } from './rig';

/** The last trip that was asked for, so coming back from Buy doesn't repeat it. */
let been = 0;

/** The house in 3D. Build and Show are the same place, with and without tools. */
export default function Stage() {
  const host = useRef<HTMLDivElement>(null);
  const [rig, setRig] = useState<Rig | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState<Step[]>([]);
  const [problem, setProblem] = useState<string>();
  const [turned, setTurned] = useState<number>(useStore.getState().turn);
  const menu = useStore((s) => s.menu), sel = useStore((s) => s.sel), tool = useStore((s) => s.tool), mode = useStore((s) => s.mode), view = useStore((s) => s.view), goto = useStore((s) => s.goto), shared = useStore((s) => s.shared), list = useStore((s) => s.list);
  const doors = useStore((s) => s.doors), bare = useStore((s) => s.bare), shade = useStore((s) => s.shade), sun = useStore((s) => s.sun), eye = useStore((s) => s.eye), field = useStore((s) => s.field), live = useStore((s) => s.live), flySpeed = useStore((s) => s.flySpeed), dialog = useStore((s) => s.dialogs.length > 0), detail = useStore((s) => s.detail), framing = useStore((s) => s.framing);
  const build = mode === 'build' && !shared, touch = !useMedia('(hover: hover) and (pointer: fine)');

  useEffect(() => {
    const s = useStore.getState(), pose = lastPose();
    let hands: Hands | undefined, world: World;
    try {
      world = new World(host.current!, {
        room: (roomId) => useStore.setState({ roomId }), moved: savePose, view: () => hands?.viewed(), opened: () => setOpen(true), loading: setSteps,
        lit: (all) => { if (all !== useStore.getState().lightsOn) useStore.setState({ lightsOn: all }); },
        went: (v) => { if (v !== useStore.getState().view) useStore.getState().setView(v); },
        sped: (speed) => { useStore.getState().setFlySpeed(speed); useStore.getState().say(`Moving at ${sayPace(speed)}`); },
        picked: () => useStore.getState().sel,
        turned: (deg) => { setTurned(deg); const t = asTurn(deg); if (t !== useStore.getState().turn) useStore.getState().setTurn(t); },
      }, pose);
    } catch (e) { console.error(e); setFailed(true); return; }
    // The first picture already has the doors and the light as they should be.
    world.setDoors(s.doors); world.setBare(s.bare); world.setBody(s.eye, s.field); world.setLight(s.sun, s.shade);
    hands = new Hands(world, setProblem);
    camera.shot = () => { const url = world.shot(); hands!.see(); return url; };
    camera.lights = (on) => world.allLights(on);
    if (!pose) world.goto(s.roomId);
    world.turn(s.turn);
    world.setView(s.view);
    setRig({ world, hands });
    if (import.meta.env.DEV) Object.assign(window, { rig: { world, hands }, store: useStore });
    return () => { camera.shot = undefined; camera.lights = undefined; hands!.stop(); world.dispose(); setRig(null); };
  }, []);

  useEffect(() => { rig?.world.setView(view); }, [rig, view]);
  useEffect(() => { rig?.world.setDoors(doors); }, [rig, doors]);
  useEffect(() => { rig?.world.setBare(bare); }, [rig, bare]);
  useEffect(() => { rig?.world.setBody(eye, field); }, [rig, eye, field]);
  useEffect(() => { rig?.world.controls?.setFlySpeed(flySpeed); }, [rig, flySpeed]);
  useEffect(() => { rig?.world.hold('dialog', dialog); }, [rig, dialog]);
  // In Build the numbers are your favorites.
  useEffect(() => { if (rig?.world.controls) rig.world.controls.cardinalKeys = !build; }, [rig, build]);
  useEffect(() => { rig?.world.setDetail(detail); }, [rig, detail]);
  useEffect(() => { rig?.world.setFraming(framing); }, [rig, framing]);
  useEffect(() => (rig ? pad(rig) : undefined), [rig]);
  useEffect(() => { rig?.world.setLight(sun, shade); }, [rig, sun, shade]);
  useEffect(() => {
    if (!live) return;
    const follow = () => { const sun = clockAt(new Date()); if (sun !== useStore.getState().sun) useStore.setState({ sun }); }, every = setInterval(follow, 10_000);
    follow();
    return () => clearInterval(every);
  }, [live]);
  useEffect(() => { if (rig && goto && goto.key > been) { been = goto.key; rig.world.goto(goto.roomId, goto.cut); } }, [rig, goto]);
  useEffect(() => (rig ? keyboard(rig) : undefined), [rig]);

  return (
    <main className={`world${build ? ' building' : ''}`} data-view={view}>
      <div className="world-view" ref={host} role="img" aria-label={view === 'walk' ? 'The house in 3D, from where you are standing' : view === 'orbit' ? 'The house in 3D' : 'The house from above, with the roof off'} />
      {!open && !failed && <Loading steps={steps} />}
      {failed && <div className="no-world"><h2>3D isn't available here</h2><p>This browser or device has 3D graphics turned off. Try another browser, or turn on hardware acceleration in its settings. Your project is safe, and Buy still works.</p></div>}
      {rig && (
        <RigContext value={rig}>
          {shared && <SharedBar />}
          <MenuButton />
          {build && <RoomName />}
          {!build && <RoomButtons />}
          {view === 'over' && <Compass turn={turned} letter={build} onTurn={(d) => rig.world.turn(d)} />}
          {view === 'walk' && <Stick />}
          <Patterns />
          {build && list && <ListDrawer />}
          {build && (touch || menu || sel || tool) && <Bar problem={problem} />}
        </RigContext>
      )}
    </main>
  );
}

/** The one button always on screen: what Esc brings up, for a mouse, a finger or a keyboard. */
const MenuButton = () => <IconButton className="hud menu-button" size={22} icon="menu" label="Options (Esc)" onClick={() => useStore.getState().open({ kind: 'options' })} />;

/** The room you are in, for a moment after you walk into it. */
function RoomName() {
  const room = useStore((s) => (s.shared?.project ?? s.project).rooms.find((r) => r.id === s.roomId)?.name), [shown, setShown] = useState(false);
  useEffect(() => { if (!room) return; setShown(true); const t = setTimeout(() => setShown(false), 2200); return () => clearTimeout(t); }, [room]);
  return <p className={`hud room-flash${shown ? ' on' : ''}`} aria-live="polite">{room}</p>;
}

/** Show: a button for every room, which cuts straight to it. The room you are in is lit and named; the others say their name on hover. On a phone they are all icons. */
function RoomButtons() {
  const rooms = useStore((s) => (s.shared?.project ?? s.project).rooms), at = useStore((s) => s.roomId);
  const icon = (t: RoomType) => ROOM_TYPES.find((x) => x.value === t)?.icon ?? 'box', bar = useRef<HTMLElement>(null);
  // Where the bar scrolls, keep the room you are in on screen.
  useEffect(() => { bar.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [at]);
  return (
    <nav className="hud room-buttons" aria-label="Rooms" ref={bar}>
      {rooms.filter((r) => r.shape.length).map((r) => (
        <button key={r.id} type="button" title={r.name} aria-label={r.name} aria-pressed={r.id === at} onClick={() => useStore.getState().openRoom(r.id, true)}>
          <Icon name={icon(r.type)} size={18} /><span>{r.name}</span>
        </button>
      ))}
    </nav>
  );
}

function SharedBar() {
  const shared = useStore((s) => s.shared)!;
  const { edit, say } = useStore.getState();
  const close = () => { useStore.setState({ shared: null }); history.replaceState(null, '', location.pathname + location.search); };
  return (
    <div className="hud shared-bar" role="region" aria-label="Shared house">
      <span><strong>{shared.name}</strong> Someone shared this with you. Yours hasn't changed.</span>
      {EDITING && <button className="btn primary" onClick={() => {
        const theirs = shared.project, kept: string[] = [];
        edit((p) => {
          for (const o of theirs.catalog) if (!p.catalog.some((x) => x.id === o.id)) p.catalog.push(o);
          for (const r of p.rooms) {
            if (!theirs.rooms.some((x) => x.id === r.id)) continue;
            const a = lookOf(theirs, r.id, shared.name), b = lookOf(p, r.id, ''), key = (c: typeof a) => JSON.stringify([c.cover, c.trimId, c.extras, c.things]);
            if (key(a) !== key(b)) { p.combos.push(a); kept.push(r.name); }
          }
        });
        close();
        say(kept.length ? `Saved to your looks for ${kept.length > 3 ? `${kept.length} rooms` : kept.join(', ')}.` : 'It is the same as yours.', kept.length > 0);
      }}>Save to my looks</button>}
      <IconButton icon="close" label="Back to my house" size={20} onClick={close} />
    </div>
  );
}

/** A thumb stick for walking. Dragging anywhere else looks around. */
function Stick() {
  const { world } = useRig();
  const touch = useMedia('(any-pointer: coarse)');
  const [at, setAt] = useState({ x: 0, y: 0 });
  const held = useRef<number | null>(null);
  useEffect(() => () => world.controls?.setMoveInput(0, 0), [world]);
  if (!touch) return null;
  const set = (x: number, y: number) => { setAt({ x, y }); world.controls?.setMoveInput(x, -y); };
  const follow = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.x) / (r.width / 2) - 1, y = (e.clientY - r.y) / (r.height / 2) - 1, d = Math.max(1, Math.hypot(x, y));
    set(x / d, y / d);
  };
  const drop = () => { held.current = null; set(0, 0); };
  return (
    <div
      className="stick" aria-hidden="true"
      onPointerDown={(e) => { held.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); follow(e); }}
      onPointerMove={(e) => { if (held.current === e.pointerId) follow(e); }} onPointerUp={drop} onPointerCancel={drop}
    ><span style={{ transform: `translate(${at.x * 30}px, ${at.y * 30}px)` }} /></div>
  );
}

/* ---------- Keys ---------- */

/** Keys that do something for as long as you hold them. The camera has its own, for while the right button is held. */
const HELD = new Set(['ShiftLeft', 'ShiftRight', 'PageUp', 'PageDown']);
const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

let escAt = 0, rigNow: Rig | undefined;
/** Esc: shut what is open, then put down what is in hand, then let go of what is picked, then put the build menu away, and only then Options. */
function escape() {
  if (Date.now() - escAt < 300) return;
  escAt = Date.now();
  const s = useStore.getState();
  if (s.dialogs.length) return;
  if (rigNow?.hands.tapeOut) rigNow.hands.tapeMeasure(false);
  else if (s.list) useStore.setState({ list: false });
  else if (s.tool) rigNow?.hands.cancel();
  else if (s.sel) s.select(null);
  else if (s.menu && s.mode === 'build') useStore.setState({ menu: false });
  else s.open({ kind: 'options' });
}

/** The keys of a building game: E to pick up and set down, R to put away, Tab for the menu, the arrows through it, Y and the numbers for favorites. */
function keyboard(rig: Rig) {
  const { world, hands } = rig;
  rigNow = rig;
  // Holding Shift shows how big everything is.
  const held = new Set<string>(), showSizes = () => hands.sizes(held.has('ShiftLeft') || held.has('ShiftRight')), one = (code: string) => Number(held.has(code));
  // Without a mouse, the arrow keys move and turn.
  const steer = () => { world.controls?.setMoveInput(0, one('ArrowUp') - one('ArrowDown')); world.controls?.setTurnInput(one('ArrowRight') - one('ArrowLeft'), one('PageUp') - one('PageDown')); };
  const down = (e: KeyboardEvent) => {
    // The camera took it.
    if (e.defaultPrevented) return;
    const s = useStore.getState(), on = e.target as HTMLElement;
    // A slider only needs the keys that move it, so you can walk around while you change the light.
    const slider = on.closest?.('input[type="range"]');
    if (s.dialogs.length || (slider ? !/^(Key|Shift)/.test(e.code) : on.closest?.('input, textarea'))) return;
    // Ctrl is for undo, the browser, and picking more than one.
    if (e.metaKey || e.ctrlKey) return;
    const build = s.mode === 'build' && !s.shared, button = on.closest?.('button, a, summary, [role="button"]');
    // While you look around, Esc only gives the pointer back. The browser mostly does that itself, but leaves it to the app in full screen.
    if (e.code === 'Escape') { e.preventDefault(); if (world.controls?.isPointerLocked) document.exitPointerLock(); else escape(); return; }
    if (HELD.has(e.code)) {
      if (!e.code.startsWith('Shift')) e.preventDefault();
      held.add(e.code);
      showSizes(); steer();
      return;
    }
    if (ARROWS.has(e.code) && !button) {
      e.preventDefault();
      const nudge = build && e.shiftKey && (s.sel || s.tool) && { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.code];
      if (nudge) { hands.nudge(nudge[0], nudge[1]); return; }
      // In Build the arrows go through the menu. Elsewhere they move and turn.
      if (!build || s.view === 'over') { held.add(e.code); steer(); return; }
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') hands.cycle(e.code === 'ArrowLeft' ? -1 : 1);
      else hands.kind(e.code === 'ArrowUp' ? -1 : 1, e.altKey);
      if (!s.menu) useStore.setState({ menu: true });
      return;
    }
    if (e.repeat) return;
    if (e.code === 'Tab' && build && !button) {
      e.preventDefault();
      // Let go of what is picked, or back out of a group, then hide the menu, then bring it back.
      if (s.sel && !s.tool) s.select(null);
      else if (s.menu && s.group) { s.setGroup(null); s.setCategory(null); } else useStore.setState({ menu: !s.menu });
      return;
    }
    if (button && (e.code === 'Enter')) return;
    switch (e.code) {
      case 'KeyE': if (build) hands.workshop(e.shiftKey); else hands.grab(); return;
      case 'Delete': case 'Backspace': if (!build) { hands.takeOut(); return; } break;
      case 'KeyV': if (EDITING && !s.shared) s.setMode(build ? 'showroom' : 'build'); return;
      case 'KeyJ': useStore.setState({ framing: !s.framing }); return;
      case 'KeyM': s.open({ kind: 'rooms' }); return;
      case 'KeyK': hands.tapeMeasure(); return;
      case 'KeyO': s.setDoors(!s.doors); return;
      case 'KeyI': camera.lights?.(!s.lightsOn); return;
      case 'KeyH': s.setShade(!s.shade); return;
    }
    if (!build) return;
    if (/^Digit[1-9]$/.test(e.code)) { hands.favorite(Number(e.code[5]) - 1); return; }
    switch (e.code) {
      case 'KeyR': hands.store(); break;
      case 'KeyY': hands.favor(); break;
      case 'KeyX': hands.flip(); break;
      case 'KeyL': hands.relay(); break;
      case 'KeyC': hands.copy(); break;
      case 'KeyQ': hands.swap(); break;
      case 'KeyP': s.open({ kind: 'looks', roomId: s.roomId }); break;
    }
  };
  const up = (e: KeyboardEvent) => { held.delete(e.code); if (!e.shiftKey) { held.delete('ShiftLeft'); held.delete('ShiftRight'); } showSizes(); if (ARROWS.has(e.code) || HELD.has(e.code)) steer(); };
  const away = () => { held.clear(); hands.sizes(false); steer(); };
  addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', away);
  const off = useStore.subscribe((s, was) => { if (s.dialogs.length && !was.dialogs.length) away(); });
  return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', away); off(); rigNow = undefined; };
}

/* ---------- A controller ---------- */

/** Buttons by the standard layout: A, B, X, Y, LB, RB, LT, RT, View, Menu, L3, R3, then the pad. */
const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, View: 8, Start: 9, L3: 10, R3: 11, Up: 12, Down: 13, Left: 14, Right: 15 };

/** A game controller's buttons, read every frame while one is plugged in. The camera reads the sticks, the triggers and LB itself. */
function pad({ world, hands }: Rig) {
  let frame = 0, was: boolean[] = [];
  const tick = () => {
    frame = requestAnimationFrame(tick);
    const g = navigator.getGamepads?.().find((x) => x && x.mapping === 'standard');
    if (!g) return;
    const s = useStore.getState(), build = s.mode === 'build' && !s.shared, held = (b: number) => !!g.buttons[b]?.pressed, hit = (b: number) => held(b) && !was[b];
    if (s.dialogs.length) { if (hit(B.B) || hit(B.Start)) s.close(); was = g.buttons.map((b) => b.pressed); return; }
    if (hit(B.A)) { if (build) hands.workshop(); else hands.grab(); }
    if (hit(B.B)) escape();
    if (hit(B.Start)) s.open({ kind: 'options' });
    if (hit(B.View) && build) useStore.setState({ menu: !s.menu });
    if (hit(B.L3)) world.controls?.toggleWalk();
    if (hit(B.R3)) world.controls?.toggleTopDown();
    if (build) {
      if (hit(B.X)) hands.store();
      if (hit(B.Y)) hands.cycle(1);
      if (hit(B.RB)) { if (s.tool) hands.turn(15); else hands.cycle(1); }
      if (hit(B.Left) || hit(B.Right)) { const by = hit(B.Left) ? -1 : 1; if (s.tool) hands.turn(by * 15); else hands.cycle(by); }
      if (hit(B.Up) || hit(B.Down)) hands.kind(hit(B.Up) ? -1 : 1);
    }
    was = g.buttons.map((b) => b.pressed);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
