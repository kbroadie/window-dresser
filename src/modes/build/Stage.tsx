import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Compass } from '../../components/Compass';
import { Icon, IconButton, useMedia } from '../../components/ui';
import { camera, lookOf } from '../../dialogs/Looks';
import { asTurn } from '../../render/turn';
import { moonAt, phaseName, phasePath } from '../../model/moon';
import { clockAt, daylight, moment, readClock, sayTime, writeClock } from '../../model/sun';
import { EDITING } from '../../config';
import { lastPose, savePose, useStore } from '../../store';
import { World } from '../../world/World';
import { Bar } from './Bar';
import { Hands } from './hands';
import { ListDrawer } from './ListDrawer';
import { RigContext, useRig, type Rig } from './rig';

/** The last trip that was asked for, so coming back from Buy doesn't repeat it. */
let been = 0;

/** The house in 3D. Build and Show are the same place, with and without tools. */
export default function Stage() {
  const host = useRef<HTMLDivElement>(null);
  const [rig, setRig] = useState<Rig | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [turned, setTurned] = useState<number>(useStore.getState().turn);
  const [locked, setLocked] = useState(false);
  const menu = useStore((s) => s.menu), sel = useStore((s) => s.sel), tool = useStore((s) => s.tool), mode = useStore((s) => s.mode), view = useStore((s) => s.view), goto = useStore((s) => s.goto), shared = useStore((s) => s.shared), list = useStore((s) => s.list);
  const doors = useStore((s) => s.doors), shade = useStore((s) => s.shade), sun = useStore((s) => s.sun), eye = useStore((s) => s.eye), field = useStore((s) => s.field), live = useStore((s) => s.live), speed = useStore((s) => s.speed), detail = useStore((s) => s.detail), framing = useStore((s) => s.framing);
  const build = mode === 'build' && !shared, touch = !useMedia('(hover: hover) and (pointer: fine)');

  useEffect(() => {
    const s = useStore.getState(), pose = lastPose();
    let hands: Hands | undefined, world: World;
    try {
      world = new World(host.current!, {
        room: (roomId) => useStore.setState({ roomId }), moved: savePose, view: () => hands?.viewed(), opened: () => setOpen(true),
        turned: (deg) => { setTurned(deg); const t = asTurn(deg); if (t !== useStore.getState().turn) useStore.getState().setTurn(t); },
      }, pose);
    } catch (e) { console.error(e); setFailed(true); return; }
    // The first picture already has the doors and the light as they should be.
    world.setDoors(s.doors); world.setBody(s.eye, s.field); world.setLight(s.sun, s.shade);
    hands = new Hands(world, setProblem);
    hands.lockChanged = setLocked;
    hands.escaped = escape;
    camera.shot = () => { const url = world.shot(); hands!.see(); return url; };
    if (!pose) world.goto(s.roomId);
    world.turn(s.turn);
    world.setView(s.view);
    setRig({ world, hands });
    if (import.meta.env.DEV) Object.assign(window, { rig: { world, hands }, store: useStore });
    return () => { camera.shot = undefined; hands!.stop(); world.dispose(); setRig(null); };
  }, []);

  useEffect(() => { rig?.world.setView(view); }, [rig, view]);
  useEffect(() => { rig?.world.setDoors(doors); }, [rig, doors]);
  useEffect(() => { rig?.world.setBody(eye, field); }, [rig, eye, field]);
  useEffect(() => { if (rig) rig.world.speed = speed; }, [rig, speed]);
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
  useEffect(() => { if (rig && goto && goto.key > been) { been = goto.key; rig.world.goto(goto.roomId); } }, [rig, goto]);
  useEffect(() => (rig ? keyboard(rig) : undefined), [rig]);

  return (
    <main className={`world${build ? ' building' : ''}`} data-view={view}>
      <div className="world-view" ref={host} role="img" aria-label={view === 'walk' ? 'The house in 3D, from where you are standing' : 'The house from above, with the roof off'} />
      {!open && !failed && <p className="loading" role="status">Opening the house…</p>}
      {failed && <div className="no-world"><h2>3D isn't available here</h2><p>This browser or device has 3D graphics turned off. Try another browser, or turn on hardware acceleration in its settings. Your project is safe, and Buy still works.</p></div>}
      {rig && (
        <RigContext value={rig}>
          {shared && <SharedBar />}
          <MenuButton />
          {build && <RoomName />}
          <Original />
          {!build && <LookTools />}
          <SunTools />
          {view === 'over' && <Compass turn={turned} letter={build} onTurn={(d) => rig.world.turn(d)} />}
          {view === 'walk' && <Stick />}
          {locked && <span className="reticle" aria-hidden="true" />}
          {build && list && <ListDrawer />}
          {build && (touch || menu || sel || tool) && <Bar problem={problem} />}
        </RigContext>
      )}
    </main>
  );
}

/** The one button always on screen: what Esc brings up, for a mouse, a finger or a keyboard. */
const MenuButton = () => <IconButton className="hud menu-button" size={22} icon="menu" label="Options (Esc)" onClick={() => useStore.getState().open({ kind: 'options' })} />;

/** Says so while the house is shown as it is now, before the remodel. Tapping it goes back to the remodel. */
function Original() {
  const on = useStore((s) => s.original);
  return on ? <button className="hud original-flag" aria-label="As it is now. Back to the remodel (N)" onClick={() => useStore.setState({ original: false })}><Icon name="house" size={18} /> As it is now</button> : null;
}

/** The room you are in, for a moment after you walk into it. */
function RoomName() {
  const room = useStore((s) => (s.shared?.project ?? s.project).rooms.find((r) => r.id === s.roomId)?.name), [shown, setShown] = useState(false);
  useEffect(() => { if (!room) return; setShown(true); const t = setTimeout(() => setShown(false), 2200); return () => clearTimeout(t); }, [room]);
  return <p className={`hud room-flash${shown ? ' on' : ''}`} aria-live="polite">{room}</p>;
}

/** The date and time, when T or Options asks for it. */
function SunTools() {
  const open = useStore((s) => s.sunOpen);
  return open ? <SunPanel onClose={() => useStore.setState({ sunOpen: false })} /> : null;
}

/** Where the sun and moon are, by the date and time in Palm Springs. */
function SunPanel({ onClose }: { onClose: () => void }) {
  const sun = useStore((s) => s.sun), live = useStore((s) => s.live), { date, minutes } = readClock(sun), moon = moonAt(moment(sun)), day = useMemo(() => daylight(date), [date]);
  const { setSun, setNow } = useStore.getState(), first = useRef<HTMLInputElement>(null);
  useEffect(() => { if (matchMedia('(hover: hover)').matches) first.current?.focus(); }, []);
  return (
    <div className="hud sun-panel" role="group" aria-label="Date and time in Palm Springs, CA" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      <div className="sun-day">
        <input type="date" aria-label="Date in Palm Springs, CA" required value={date} onChange={(e) => { if (e.target.value) setSun(writeClock({ date: e.target.value, minutes })); }} />
        <IconButton size={20} icon="clock" label="Now in Palm Springs, CA" pressed={live} onClick={setNow} />
      </div>
      <div className="sun-time">
        <output>{sayTime(minutes)}</output>
        <input ref={first} type="range" min={0} max={1435} step={5} value={minutes} aria-label="Time in Palm Springs, CA" aria-valuetext={sayTime(minutes)} style={{ '--rise': day.rise / 1435, '--set': day.set / 1435 } as CSSProperties} onChange={(e) => setSun(writeClock({ date, minutes: Number(e.target.value) }))} />
      </div>
      <p className="moon-now"><svg viewBox="-11 -11 22 22" width={26} height={26} aria-hidden="true"><circle r={10} /><path d={phasePath(moon.age)} /></svg><span>{phaseName(moon.age)}, {Math.round(moon.lit * 100)}% lit{moon.altitude < 0 && <small>Below the horizon</small>}</span></p>
    </div>
  );
}

function step(by: number) {
  const s = useStore.getState(), rooms = (s.shared?.project ?? s.project).rooms, i = rooms.findIndex((r) => r.id === s.roomId);
  s.openRoom(rooms[(i + by + rooms.length) % rooms.length].id);
}

/** Show on a phone: the next room and the last. No words, no numbers. */
function LookTools() {
  const touch = useMedia('(any-pointer: coarse)');
  if (!touch) return null;
  return (
    <div className="hud look-tools" role="toolbar" aria-label="Rooms">
      <IconButton size={24} icon="left" label="Previous room" onClick={() => step(-1)} />
      <IconButton size={24} icon="right" label="Next room" onClick={() => step(1)} />
    </div>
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
  useEffect(() => () => { world.stick = { x: 0, y: 0 }; }, [world]);
  if (!touch) return null;
  const set = (x: number, y: number) => { setAt({ x, y }); world.stick = { x, y: -y }; world.redraw(); };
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

/** Keys that do something for as long as you hold them. */
const HELD = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'Space', 'PageUp', 'PageDown']);
const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

let escAt = 0, rigNow: Rig | undefined;
/** Esc, or the mouse given back: shut what is open, then put down what is in hand, then let go of what is picked, then put the build menu away, and only then Options. */
function escape() {
  if (Date.now() - escAt < 300) return;
  escAt = Date.now();
  const s = useStore.getState();
  if (s.dialogs.length) return;
  if (s.sunOpen) useStore.setState({ sunOpen: false });
  else if (s.list) useStore.setState({ list: false });
  else if (s.tool) rigNow?.hands.cancel();
  else if (s.sel) s.select(null);
  else if (s.menu && s.mode === 'build') useStore.setState({ menu: false });
  else s.open({ kind: 'options' });
}

/** The keys of a building game: E to pick up and set down, R to put away, Tab for the menu, the arrows through it, F and the numbers for favorites. */
function keyboard(rig: Rig) {
  const { world, hands } = rig;
  rigNow = rig;
  const down = (e: KeyboardEvent) => {
    const s = useStore.getState(), on = e.target as HTMLElement, aiming = hands.locked;
    // A slider only needs the keys that move it, so you can walk around while you change the light.
    const slider = on.closest?.('input[type="range"]');
    if (s.dialogs.length || (slider ? !/^(Key|Shift)/.test(e.code) : on.closest?.('input, textarea'))) return;
    // Ctrl alone takes you down. With another key it belongs to the browser and to undo.
    if (e.metaKey || (e.ctrlKey && !/^Control/.test(e.code))) return;
    if (aiming && !/^F\d/.test(e.code)) e.preventDefault();
    const build = s.mode === 'build' && !s.shared, button = !aiming && on.closest?.('button, a, summary, [role="button"]');
    if (e.code === 'Escape') { e.preventDefault(); escape(); return; }
    if (HELD.has(e.code)) {
      if (e.code === 'Space' && button) return;
      if (!/^(Key|Shift)/.test(e.code)) e.preventDefault();
      world.press(e.code, true);
      return;
    }
    if (ARROWS.has(e.code) && !button) {
      e.preventDefault();
      const nudge = build && e.shiftKey && (s.sel || s.tool) && { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.code];
      if (nudge) { hands.nudge(nudge[0], nudge[1]); return; }
      // In Build the arrows go through the menu. Elsewhere they move and turn.
      if (!build || s.view === 'over') { world.press(e.code, true); return; }
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') hands.cycle(e.code === 'ArrowLeft' ? -1 : 1);
      else hands.kind(e.code === 'ArrowUp' ? -1 : 1, e.altKey);
      if (!s.menu) useStore.setState({ menu: true });
      return;
    }
    if (e.repeat) return;
    if (e.code === 'Tab' && build && (aiming || !button)) {
      e.preventDefault();
      // Let go of what is picked, or back out of a group, then hide the menu, then bring it back.
      if (s.sel && !s.tool) s.select(null);
      else if (s.menu && s.group) { s.setGroup(null); s.setCategory(null); } else useStore.setState({ menu: !s.menu });
      return;
    }
    if (button && (e.code === 'Enter')) return;
    switch (e.code) {
      case 'KeyE': if (build) hands.workshop(e.shiftKey); else hands.grab(); return;
      case 'KeyV': if (EDITING && !s.shared) s.setMode(build ? 'showroom' : 'build'); return;
      case 'KeyF': if (!build) { useStore.setState({ framing: !s.framing }); return; } break;
      case 'KeyN': useStore.setState({ original: !s.original }); return;
      case 'KeyM': s.open({ kind: 'rooms' }); return;
      case 'KeyO': s.setDoors(!s.doors); return;
      case 'KeyH': s.setShade(!s.shade); return;
      case 'KeyT': e.preventDefault(); useStore.setState({ sunOpen: !s.sunOpen }); return;
      case 'Minus': s.setSpeed(s.speed - 1); s.say(`Speed: ${['slow', 'normal', 'fast'][useStore.getState().speed]}`); return;
      case 'Equal': s.setSpeed(s.speed + 1); s.say(`Speed: ${['slow', 'normal', 'fast'][useStore.getState().speed]}`); return;
    }
    if (!build) return;
    if (/^Digit[1-9]$/.test(e.code)) { hands.favorite(Number(e.code[5]) - 1); return; }
    switch (e.code) {
      case 'KeyR': hands.store(); break;
      case 'KeyF': hands.favor(); break;
      case 'KeyX': hands.flip(); break;
      case 'KeyL': hands.relay(); break;
      case 'KeyC': hands.copy(); break;
      case 'KeyQ': hands.swap(); break;
      case 'KeyP': s.open({ kind: 'looks', roomId: s.roomId }); break;
    }
  };
  const up = (e: KeyboardEvent) => world.press(e.code, false);
  const away = () => world.letGo();
  addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', away);
  const off = useStore.subscribe((s, was) => { if (s.dialogs.length && !was.dialogs.length) away(); });
  return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', away); off(); rigNow = undefined; };
}

/* ---------- A controller ---------- */

/** Buttons by the standard layout: A, B, X, Y, LB, RB, LT, RT, View, Menu, L3, R3, then the pad. */
const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, View: 8, Start: 9, L3: 10, R3: 11, Up: 12, Down: 13, Left: 14, Right: 15 };
const dead = (v: number) => (Math.abs(v) < 0.15 ? 0 : (v - Math.sign(v) * 0.15) / 0.85);

/** A game controller, read every frame while one is plugged in. */
function pad({ world, hands }: Rig) {
  let frame = 0, was: boolean[] = [], last = performance.now(), moving = false;
  const keys: Record<string, boolean> = {};
  /** Only tell the house when it changes, so the keyboard still works with a controller plugged in. */
  const press = (code: string, on: boolean) => { if (keys[code] !== on) { keys[code] = on; world.press(code, on); } };
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const g = navigator.getGamepads?.().find((x) => x && x.mapping === 'standard');
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!g) return;
    const s = useStore.getState(), build = s.mode === 'build' && !s.shared, held = (b: number) => !!g.buttons[b]?.pressed, hit = (b: number) => held(b) && !was[b];
    if (s.dialogs.length) { if (hit(B.B) || hit(B.Start)) s.close(); was = g.buttons.map((b) => b.pressed); return; }
    const mx = dead(g.axes[0] ?? 0), my = -dead(g.axes[1] ?? 0), lx = dead(g.axes[2] ?? 0), ly = dead(g.axes[3] ?? 0);
    if (mx || my || moving) { world.stick = { x: mx, y: my }; moving = !!(mx || my); world.redraw(); }
    if (lx || ly) world.aim(lx * 2400 * dt, ly * 2400 * dt, s.sensitivity);
    press('Space', (g.buttons[B.RT]?.value ?? 0) > 0.3);
    press('ControlLeft', (g.buttons[B.LT]?.value ?? 0) > 0.3);
    press('ShiftLeft', held(B.L3));
    if (hit(B.A)) { if (build) hands.workshop(); else hands.grab(); }
    if (hit(B.B)) escape();
    if (hit(B.Start)) s.open({ kind: 'options' });
    if (hit(B.View) && build) useStore.setState({ menu: !s.menu });
    if (hit(B.R3)) s.setView(s.view === 'walk' ? 'over' : 'walk');
    if (build) {
      if (hit(B.X)) hands.store();
      if (hit(B.Y)) hands.cycle(1);
      if (hit(B.LB) || hit(B.RB)) { if (s.tool) hands.turn(hit(B.LB) ? -15 : 15); else hands.cycle(hit(B.LB) ? -1 : 1); }
      if (hit(B.Left) || hit(B.Right)) hands.cycle(hit(B.Left) ? -1 : 1);
      if (hit(B.Up) || hit(B.Down)) hands.kind(hit(B.Up) ? -1 : 1);
    }
    was = g.buttons.map((b) => b.pressed);
  };
  frame = requestAnimationFrame(tick);
  return () => { cancelAnimationFrame(frame); world.letGo(); };
}
