import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Compass } from '../../components/Compass';
import { Icon, IconButton, useMedia } from '../../components/ui';
import { camera, lookOf } from '../../dialogs/Looks';
import { asTurn } from '../../render/turn';
import { moonAt, phaseName, phasePath } from '../../model/moon';
import { clockAt, daylight, moment, readClock, sayTime, writeClock } from '../../model/sun';
import { lastPose, savePose, useStore } from '../../store';
import { World } from '../../world/World';
import { Bar } from './Bar';
import { fillScreen, Hands } from './hands';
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
  const mode = useStore((s) => s.mode), view = useStore((s) => s.view), goto = useStore((s) => s.goto), shared = useStore((s) => s.shared), list = useStore((s) => s.list);
  const doors = useStore((s) => s.doors), shade = useStore((s) => s.shade), sun = useStore((s) => s.sun), eye = useStore((s) => s.eye), field = useStore((s) => s.field), live = useStore((s) => s.live);
  const build = mode === 'build' && !shared;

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
    camera.shot = () => { const url = world.shot(); hands!.see(); return url; };
    if (!pose) world.goto(s.roomId);
    world.turn(s.turn);
    world.setView(s.view);
    setRig({ world, hands });
    if (import.meta.env.DEV) Object.assign(window, { rig: { world, hands } });
    return () => { camera.shot = undefined; hands!.stop(); world.dispose(); setRig(null); };
  }, []);

  useEffect(() => { rig?.world.setView(view); }, [rig, view]);
  useEffect(() => { rig?.world.setDoors(doors); }, [rig, doors]);
  useEffect(() => { rig?.world.setBody(eye, field); }, [rig, eye, field]);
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
          {build ? <BuildTools /> : <LookTools />}
          <LightTools />
          {view === 'over' && <Compass turn={turned} letter={build} onTurn={(d) => rig.world.turn(d)} />}
          {view === 'walk' && <Stick />}
          {locked && <span className="reticle" aria-hidden="true" />}
          {build && list && <ListDrawer />}
          {build && <Bar problem={problem} />}
        </RigContext>
      )}
    </main>
  );
}

const ViewButton = ({ size = 22 }: { size?: number }) => {
  const view = useStore((s) => s.view);
  return <IconButton size={size} icon={view === 'walk' ? 'over' : 'walk'} label={view === 'walk' ? 'Take the roof off and look down' : 'Go back inside on foot'} onClick={() => useStore.getState().setView(view === 'walk' ? 'over' : 'walk')} />;
};

/** For a mouse and keyboard: the whole screen, as a game has it, and the list of keys. */
function DeskTools({ size }: { size: number }) {
  const mouse = useMedia('(hover: hover) and (pointer: fine)'), [full, setFull] = useState(!!document.fullscreenElement);
  useEffect(() => { const f = () => setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  if (!mouse) return null;
  // Leaving this way also means a click on the house only takes the mouse from now on.
  const fill = () => { useStore.getState().setFull(!full); return full ? document.exitFullscreen() : fillScreen(); };
  return (
    <>
      {document.fullscreenEnabled && <IconButton size={size} icon={full ? 'small' : 'full'} label={full ? 'Leave full screen' : 'Full screen'} onClick={() => void fill().catch(() => {})} />}
      <IconButton size={size} icon="keys" label="Controls" onClick={() => useStore.getState().open({ kind: 'keys' })} />
    </>
  );
}

function BuildTools() {
  const { undo, redo, open } = useStore.getState();
  const room = useStore((s) => s.project.rooms.find((r) => r.id === s.roomId)), past = useStore((s) => s.past.length), future = useStore((s) => s.future.length), list = useStore((s) => s.list);
  return (
    <>
      <button className="hud room-name" onClick={() => open({ kind: 'rooms' })} aria-label={`${room?.name ?? 'Rooms'}. Go to another room`} title="Go to another room"><Icon name="rooms" size={20} /><span>{room?.name}</span></button>
      <div className="hud top-tools" role="toolbar" aria-label="View and history">
        <IconButton size={20} icon="undo" label="Undo" disabled={!past} onClick={undo} />
        <IconButton size={20} icon="redo" label="Redo" disabled={!future} onClick={redo} />
        <ViewButton size={20} />
        <DeskTools size={20} />
        <IconButton size={20} icon="list" label="Everything in this room" pressed={list} onClick={() => useStore.setState({ list: !list })} />
      </div>
    </>
  );
}

/** Doors, shading and the sun, in Build and Show alike. */
function LightTools() {
  const doors = useStore((s) => s.doors), shade = useStore((s) => s.shade), open = useStore((s) => s.sunOpen);
  const { setDoors, setShade } = useStore.getState();
  const button = useRef<HTMLDivElement>(null), close = () => { useStore.setState({ sunOpen: false }); button.current?.querySelector<HTMLButtonElement>('button:last-child')?.focus(); };
  return (
    <>
      <div className="hud light-tools" role="toolbar" aria-label="Doors and light" aria-orientation="vertical" ref={button}>
        <IconButton size={20} icon="doorOpen" label="Hold every door open" pressed={doors} onClick={() => setDoors(!doors)} />
        <IconButton size={20} icon="shade" label="Shading" pressed={shade} onClick={() => setShade(!shade)} />
        <IconButton size={20} icon="sunUp" label="Date and time" pressed={open} onClick={() => useStore.setState({ sunOpen: !open })} />
      </div>
      {open && <SunPanel onClose={close} />}
    </>
  );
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

/** All Show has: no words, no numbers. */
const LookTools = () => (
  <div className="hud look-tools" role="toolbar" aria-label="Look around">
    <IconButton size={24} icon="left" label="Previous room" onClick={() => step(-1)} />
    <ViewButton />
    <IconButton size={24} icon="right" label="Next room" onClick={() => step(1)} />
    <DeskTools size={22} />
  </div>
);

function SharedBar() {
  const shared = useStore((s) => s.shared)!;
  const { edit, say } = useStore.getState();
  const close = () => { useStore.setState({ shared: null }); history.replaceState(null, '', location.pathname + location.search); };
  return (
    <div className="hud shared-bar" role="region" aria-label="Shared house">
      <span><strong>{shared.name}</strong> Someone shared this with you. Yours hasn't changed.</span>
      <button className="btn primary" onClick={() => {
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
      }}>Save to my looks</button>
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
const HELD = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown']);

function keyboard({ world, hands }: Rig) {
  let peek = false;
  const down = (e: KeyboardEvent) => {
    const s = useStore.getState(), on = e.target as HTMLElement, aiming = hands.locked;
    // A slider only needs the keys that move it, so you can walk around while you change the light.
    const slider = on.closest?.('input[type="range"]');
    if (s.dialogs.length || (slider ? !/^(Key|Shift)/.test(e.code) : on.closest?.('input, textarea'))) return;
    // Ctrl is for crouching once you have the mouse. Until then it belongs to the browser.
    if (e.metaKey || (e.ctrlKey && !aiming)) return;
    if (aiming && !/^F\d/.test(e.code)) e.preventDefault();
    const build = s.mode === 'build' && !s.shared, button = !aiming && on.closest?.('button, a, summary, [role="button"]');
    const nudge = build && e.shiftKey && (s.sel || s.tool) && { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.code];
    if (nudge) { e.preventDefault(); hands.nudge(nudge[0], nudge[1]); return; }
    if (HELD.has(e.code)) {
      if (e.code === 'Space' && button) return;
      if (!/^(Key|Shift)/.test(e.code)) e.preventDefault();
      world.press(e.code, true);
      return;
    }
    if (aiming && e.code === 'Tab') { if (build && !s.list) { peek = true; useStore.setState({ list: true }); } return; }
    if (aiming && e.code === 'Escape') { document.exitPointerLock(); return; }
    // Ctrl was for this, and not for crouching.
    if (e.ctrlKey && (e.code === 'KeyZ' || e.code === 'KeyY')) { world.notCrouch(); return; }
    if (build && e.code === 'KeyR') { hands.turn(e.shiftKey ? -45 : 45); return; }
    if (build && (e.code === 'BracketLeft' || e.code === 'BracketRight')) { hands.cycle(e.code === 'BracketLeft' ? -1 : 1); return; }
    if (e.repeat) return;
    switch (e.code) {
      case 'KeyE': hands.grab(); return;
      case 'KeyV': s.setView(s.view === 'walk' ? 'over' : 'walk'); return;
      case 'KeyO': s.setDoors(!s.doors); return;
      case 'KeyH': s.setShade(!s.shade); return;
      case 'KeyT': e.preventDefault(); useStore.setState({ sunOpen: !s.sunOpen }); return;
      case 'Escape': if (s.sunOpen && !s.tool && !s.sel) { useStore.setState({ sunOpen: false }); return; } break;
    }
    if (!build) return;
    if (/^Digit[1-9]$/.test(e.code)) { hands.slot(Number(e.code[5]) - 1); return; }
    switch (e.code) {
      case 'Enter': if (!button) { e.preventDefault(); hands.act(e.shiftKey); } break;
      case 'KeyM': s.open({ kind: 'rooms' }); break;
      case 'KeyQ': hands.swap(); break;
      case 'KeyF': if (s.sel?.kind === 'thing' || s.sel?.kind === 'opening') hands.flip(); else hands.relay(); break;
      case 'KeyC': hands.copy(); break;
      case 'KeyG': case 'Delete': case 'Backspace': hands.remove(); break;
      case 'Escape': if (s.list && !s.tool && !s.sel) useStore.setState({ list: false }); else hands.cancel(); break;
    }
  };
  const up = (e: KeyboardEvent) => { world.press(e.code, false); if (e.code === 'Tab' && peek) { peek = false; useStore.setState({ list: false }); } };
  const away = () => world.letGo();
  addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', away);
  const off = useStore.subscribe((s, was) => { if (s.dialogs.length && !was.dialogs.length) away(); });
  return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', away); off(); };
}
