import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Dialog, download, Icon, useMedia } from '../components/ui';
import type { IconName } from '../components/icons';
import { defaultProject, startOver } from '../data/defaultProject';
import { parseBackup, today } from '../io/schema';
import { EYE, FIELD, FLY, sayPace } from '../model/legs';
import { moonAt, phaseName, phasePath } from '../model/moon';
import { daylight, moment, readClock, sayTime, writeClock } from '../model/sun';
import { LAMPS, shapeOf } from '../model/things';
import type { HouseKind } from '../model/types';
import { fullScreen } from '../fullscreen';
import { lamps } from '../modes/build/lamps';
import { lastBackup, otherKind, plainView, saveBackup, useStore, withShared, type OptionsPage } from '../store';

const HOUSES: { kind: HouseKind; icon: IconName; label: string; tip: string }[] = [
  { kind: 'stripped', icon: 'walls', label: 'Stripped', tip: 'Down to the walls, with white oak floors, the old cabinets, fixtures and inside doors out, and a new range under the hood with a pull-out beside it, and the dishwasher kept beside a new sink, with the fridge, a coffee nook and cabinets all on one grid' },
  { kind: 'now', icon: 'house', label: 'As it is', tip: 'The house the way it is today' },
];
const DETAILS: [number, string][] = [[0.5, 'Low'], [0.75, 'Medium'], [1, 'High']];
const TITLES: Record<OptionsPage, string> = { main: 'Options', settings: 'Settings', keys: 'Keys', files: 'Files' };

/**
 * Everything the app can do beside the house itself, the way a game pauses: Esc or the corner button. Which house and whether you are editing it come first,
 * then where to go, how it looks, and the time. It slides in from the side with the house still showing, so a change shows as you make it.
 */
export function OptionsDialog({ onClose, page: asked = 'main' }: { onClose: () => void; page?: OptionsPage }) {
  const [page, setPage] = useState(asked);
  return (
    <Dialog title={TITLES[page]} size="menu" onClose={onClose} onBack={page === 'main' ? undefined : () => setPage('main')}>
      <div className="opt-panel">
        {page === 'main' ? <Main onClose={onClose} go={setPage} /> : page === 'settings' ? <Settings /> : page === 'keys' ? <Keys /> : <Files onClose={onClose} />}
      </div>
    </Dialog>
  );
}

/** A switch or a button with its picture and its name, in a grid of them. */
function Tile({ icon, label, tip, on, onClick, disabled, danger }: { icon: IconName; label: string; tip?: string; on?: boolean; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return <button className={danger ? 'opt-tile danger' : 'opt-tile'} aria-pressed={on} title={tip} disabled={disabled} onClick={onClick}><Icon name={icon} size={20} /><span>{label}</span></button>;
}

function Main({ onClose, go }: { onClose: () => void; go: (p: OptionsPage) => void }) {
  const house = useStore((s) => s.house), mode = useStore((s) => s.mode), shared = useStore((s) => s.shared), editing = mode === 'edit' && !shared, walk = mode !== 'docs';
  const past = useStore((s) => s.past.length), future = useStore((s) => s.future.length), mouse = useMedia('(any-hover: hover) and (any-pointer: fine)');
  const s = useStore.getState(), then = (f: () => void) => () => { onClose(); f(); };
  return (
    <>
      {!shared && <>
        <div className="opt-house" role="group" aria-label="Which house">
          {HOUSES.map((h) => <button key={h.kind} aria-pressed={house === h.kind} title={h.tip} onClick={() => s.setHouse(h.kind)}><Icon name={h.icon} size={24} /><span>{h.label}</span></button>)}
        </div>
        {walk && <button className="opt-edit" role="switch" aria-checked={editing} title="Turn editing on or off (V)" onClick={() => s.setMode(editing ? 'view' : 'edit')}><Icon name="hammer" size={20} /><span>Edit</span><i aria-hidden="true" /></button>}
      </>}
      <div className="opt-grid" role="group" aria-label="Go to">
        {walk && <Tile icon="move" label="Rooms" tip="Go to a room (M)" onClick={then(() => s.open({ kind: 'rooms' }))} />}
        {walk ? <Tile icon="plans" label="Drawings" tip="Floor plan and room sheets to print, and DXF files for design programs" onClick={then(() => s.setMode('docs'))} /> : <Tile icon="eye" label="3D view" tip="Back to the house in 3D" onClick={then(() => s.setMode('view'))} />}
        {!shared && <Tile icon="share" label="Share" tip="Copy a link to this house" onClick={then(() => s.open({ kind: 'share' }))} />}
        {editing && <>
          <Tile icon="list" label="In this room" tip="Everything in this room" onClick={then(() => useStore.setState({ list: true }))} />
          <Tile icon="undo" label="Undo" tip="Undo (Ctrl + Z)" disabled={!past} onClick={s.undo} />
          <Tile icon="redo" label="Redo" tip="Redo (Ctrl + Y)" disabled={!future} onClick={s.redo} />
        </>}
      </div>
      {walk && <Looks />}
      {walk && <Time />}
      <div className="opt-more" role="group" aria-label="More">
        <button onClick={() => go('settings')}><Icon name="settings" size={18} /><span>Settings</span></button>
        {mouse && walk && <button onClick={() => go('keys')}><Icon name="keys" size={18} /><span>Keys</span></button>}
        <button onClick={() => go('files')}><Icon name="folder" size={18} /><span>Files</span></button>
      </div>
    </>
  );
}

/** How the house shows. */
function Looks() {
  const view = useStore((s) => s.view), doors = useStore((s) => s.doors), bare = useStore((s) => s.bare), lightsOn = useStore((s) => s.lightsOn), framing = useStore((s) => s.framing);
  const lit = useStore((s) => (s.shared?.project ?? s.project).things.some((t) => LAMPS.has(shapeOf(t)))), s = useStore.getState();
  return (
    <div className="opt-grid" role="group" aria-label="View">
      <Tile icon="over" label="Roof off" tip="Take the roof off and look down from a corner, to turn, slide and zoom the house while you decorate (T)" on={view === 'over'} onClick={() => s.setView(view === 'over' ? 'walk' : 'over')} />
      <Tile icon="walk" label="On foot" tip="Walk at eye height, or let the camera go anywhere (G)" on={view === 'walk'} onClick={() => s.setView(view === 'walk' ? 'orbit' : 'walk')} />
      <Tile icon="framing" label="Framing" tip="Take the finishes off to see the studs, headers, beams and roof joists (J)" on={framing} onClick={() => useStore.setState({ framing: !framing })} />
      <Tile icon="doorOpen" label="Doors open" tip="Hold every door open (O)" on={doors} disabled={bare} onClick={() => s.setDoors(!doors)} />
      <Tile icon="noDoors" label="No doors" tip="Take every door off its hinges" on={bare} onClick={() => useStore.setState({ bare: !bare })} />
      {lit && <Tile icon="bulb" label="Lights" tip="Turn every light in the house on or off (I)" on={lightsOn} onClick={() => lamps.all?.(!lightsOn)} />}
    </div>
  );
}

/** The date and time in Palm Springs, which put the sun and the moon where they are. */
function Time() {
  const sun = useStore((s) => s.sun), live = useStore((s) => s.live), { date, minutes } = readClock(sun), moon = moonAt(moment(sun)), day = useMemo(() => daylight(date), [date]);
  const { setSun, setNow } = useStore.getState();
  return (
    <section className="opt-time" aria-label="Date and time in Palm Springs, CA">
      <h3>Time <small>Palm Springs</small></h3>
      <div className="sun-day">
        <input type="date" aria-label="Date in Palm Springs, CA" required value={date} onChange={(e) => { if (e.target.value) setSun(writeClock({ date: e.target.value, minutes })); }} />
        <button className="opt-now" aria-pressed={live} title="Follow the time now" onClick={setNow}><Icon name="clock" size={18} /><span>Now</span></button>
      </div>
      <div className="sun-time">
        <output>{sayTime(minutes)}</output>
        <input type="range" min={0} max={1435} step={5} value={minutes} aria-label="Time in Palm Springs, CA" aria-valuetext={sayTime(minutes)} style={{ '--rise': day.rise / 1435, '--set': day.set / 1435 } as CSSProperties} onChange={(e) => setSun(writeClock({ date, minutes: Number(e.target.value) }))} />
      </div>
      <p className="moon-now"><svg viewBox="-11 -11 22 22" width={22} height={22} aria-hidden="true"><circle r={10} /><path d={phasePath(moon.age)} /></svg><span>{phaseName(moon.age)}, {Math.round(moon.lit * 100)}% lit{moon.altitude < 0 && ', below the horizon'}</span></p>
    </section>
  );
}

/** A slider on one line: its name, the slider and the value. */
function Slider({ label, min, max, step, value, text, onChange }: { label: string; min: number; max: number; step: number; value: number; text: string; onChange: (n: number) => void }) {
  return <label className="opt-slide"><span>{label}</span><input type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} onChange={(e) => onChange(Number(e.target.value))} /><output>{text}</output></label>;
}

/** The screen, the light and the camera: what you set once. */
function Settings() {
  const theme = useStore((s) => s.theme), detail = useStore((s) => s.detail), shade = useStore((s) => s.shade), speed = useStore((s) => s.flySpeed), eye = useStore((s) => s.eye), field = useStore((s) => s.field), s = useStore.getState();
  const dark = (theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const [full, setFull] = useState(!!document.fullscreenElement);
  useEffect(() => { const f = () => setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  return (
    <>
      <div className="opt-grid">
        <Tile icon="moon" label="Dark" tip="Dark mode" on={dark} onClick={() => s.setTheme(dark ? 'light' : 'dark')} />
        {document.fullscreenEnabled && <Tile icon={full ? 'small' : 'full'} label="Full screen" tip="Full screen, or back (Alt + Enter)" on={full} onClick={() => void fullScreen(!full).catch(() => {})} />}
        <Tile icon="shade" label="Shading" tip="Shadows and bounced light (H)" on={shade} onClick={() => s.setShade(!shade)} />
      </div>
      <div className="opt-row" title="Lower detail draws fewer pixels, for a smoother picture on a slower computer"><span>Detail</span>
        <div className="segmented" role="group" aria-label="Detail">{DETAILS.map(([k, name]) => <button key={k} aria-pressed={detail === k} onClick={() => useStore.setState({ detail: k })}>{name}</button>)}</div>
      </div>
      <div>
        <Slider label="Speed" min={FLY.least} max={FLY.most} step={0.5} value={speed} text={sayPace(speed)} onChange={s.setFlySpeed} />
        <Slider label="Field of view" min={FIELD.least} max={FIELD.most} step={1} value={field} text={`${field}°`} onChange={s.setField} />
        <Slider label="Eye height" min={EYE.least} max={EYE.most} step={1} value={eye} text={`${eye} in.`} onChange={s.setEye} />
      </div>
    </>
  );
}

const MOVES: [string, string][] = [
  ['Right-drag', 'Look around'], ['W A S D', 'Move the way you look, or walk when you are on foot'], ['Q, E', 'Down, up (hold right too while editing)'], ['Shift', 'Faster'], ['Hold right + scroll', 'Change how fast you move'],
  ['Middle-drag, or Alt + drag', 'Go around what you are looking at'], ['With Shift too', 'Slide the view'], ['Scroll', 'Toward what is under the mouse, or away'],
  ['F', 'Frame what is picked, or the room'], ['G', 'On foot at eye height, or off'], ['T', 'From a corner above with the roof off, or back'], ['1 to 4', 'Face north, east, south or west, when you aren\'t editing'],
];
/** With the roof off, where the house stays flat like a drawing. */
const ABOVE: [string, string][] = [
  ['Drag', 'Slide the house'], ['Right-drag', 'Turn it, and tip it up to straight down'], ['Scroll', 'Zoom on what is under the mouse'], ['W A S D', 'Slide it without a mouse'], ['Click the compass', 'Look from the next corner'],
];
const DOES: [string, string][] = [
  ['V', 'Editing on or off'], ['Click, or E', 'Open a door, a window or a cabinet, press a switch, or turn a lamp on or off'], ['Shift', 'Hold to see sizes, and the space around a thing'], ['K', 'Tape measure: two walls, the floor and the ceiling, or any two spots'],
  ['Arrow keys', 'Move and turn without a mouse'], ['Page Up, Down', 'Look up, down'], ['Esc', 'Shut what is open, then Options'],
];
const SWITCHES: [string, string][] = [
  ['M', 'Rooms'], ['Alt + Enter', 'Full screen, or back'], ['J', 'Framing'], ['O', 'Doors open'], ['I', 'Every light on or off'], ['H', 'Shading'],
];
const EDITS: [string, string][] = [
  ['Click', 'Pick it, or set down what you hold'], ['E', 'Pick up or set down, under the mouse'], ['Right click', 'Finishes, a swap, or a new cabinet. Lets go of what you hold'], ['Drag what is picked', 'Move it, or pull its handles'], ['Ctrl + click', 'Pick more than one, to move together'], ['Delete, or R', 'Take it out of the house'],
  ['Scroll', 'Push what you hold away or closer, or else zoom'], ['Shift + scroll', 'Turn what you hold'], ['Shift + arrows', 'Move 1 in.'], ['Shift + E', 'Set it down and keep another'], ['E twice', 'Set it down even where it doesn\'t fit'],
  ['Tab', 'The edit menu, or back out'], ['Arrow keys', 'Through the edit menu'], ['Alt + up, down', 'The next group'], ['Y', 'Favorite or not'], ['1 to 9', 'Your favorites'],
  ['Q', 'What you held before'], ['C', 'Copy it, or pick up its finish'], ['X', 'Swap left and right'], ['L', 'Lay tile another way'], ['Ctrl + Z, Y', 'Undo, redo'],
];
const PAD: [string, string][] = [
  ['Left stick', 'Move'], ['Right stick', 'Look'], ['RT, LT', 'Up, down'], ['LB', 'Hold to go faster'], ['Click left stick', 'On foot, or off'], ['Click right stick', 'Roof off, or back'], ['A', 'The same as E'], ['B', 'Back, the same as Esc'], ['Menu', 'Options'],
];
const PAD_EDITS: [string, string][] = [
  ['X', 'Put it away'], ['Y', 'Next product'], ['RB', 'Turn what you hold, or the next product'], ['D-pad', 'Through the edit menu, or left and right to turn what you hold'], ['View', 'Hide or show the edit menu'],
];

function Keys() {
  const list = (title: string, rows: [string, string][]) => <section><h3>{title}</h3><dl className="keys">{rows.map(([k, v]) => <div key={k + v}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>;
  return <div className="opt-keys">{list('Getting around', MOVES)}{list('With the roof off', ABOVE)}{list('Doing things', DOES)}{list('Switches', SWITCHES)}{list('Editing', EDITS)}{list('Controller', PAD)}{list('Controller, editing', PAD_EDITS)}</div>;
}

/** Saving, moving to another device, and starting over. */
function Files({ onClose }: { onClose: () => void }) {
  const house = useStore((s) => s.house), [last, setLast] = useState(lastBackup), s = useStore.getState();
  const backUp = () => {
    const { project, other, textures } = useStore.getState(), at = new Date().toISOString();
    download(`window-dresser-backup-${today()}.json`, JSON.stringify({ app: 'window-dresser', house, project, other: withShared(other.project, project), textures }));
    saveBackup(at); setLast(at);
  };
  const restore = async (f: File | undefined) => {
    if (!f) return;
    const b = parseBackup(await f.text());
    if (!b) { s.say("That file isn't a Window Dresser backup, or part of it is damaged. Nothing was changed."); return; }
    if (b.house) s.setHouse(b.house);
    s.replaceAll(b.project, b.textures, b.other);
    s.say(b.house ? 'Both houses are back as they were in the backup.' : 'This house is back as it was in the backup.', true);
    onClose();
  };
  const reset = () => { s.replaceAll(startOver(s.project, house), {}); s.say(house === 'stripped' ? 'The house is back to its slab and walls.' : 'The house is back to how it is now.', true); onClose(); };
  const resetAll = () => {
    useStore.setState({ ...plainView(), theme: undefined, turn: 0, eye: EYE.start, field: FIELD.start, flySpeed: FLY.start, favorites: [] });
    s.replaceAll(defaultProject(house), {}, defaultProject(otherKind(house)));
    s.say('Everything is back to how it started.', true); onClose();
  };
  return (
    <>
      <p>Everything is saved in this browser as you go. A backup file holds both houses, your products and your photos, and opens on another device.</p>
      <div className="opt-grid">
        <Tile icon="import" label="Back up" tip="Download a backup file" onClick={backUp} />
        <label className="opt-tile" title="Replace everything with a backup file. You can undo it."><Icon name="folder" size={20} /><span>Restore</span><input type="file" className="sr" accept=".json" onChange={(e) => void restore(e.target.files?.[0])} /></label>
      </div>
      <p className="meta">{last ? `Last backup ${new Date(last).toLocaleDateString()}` : 'No backup yet'}</p>
      <h3>Start over</h3>
      <div className="opt-grid">
        <Tile icon="house" label="This house" tip={`${house === 'stripped' ? 'Back to its slab and walls' : 'Back to how it is now'}. Your products and the other house stay.`} onClick={reset} />
        <Tile icon="trash" label="Everything" danger tip="Both houses, your products and your settings go back to how the app started" onClick={resetAll} />
      </div>
      <p className="hint">You can undo either one until you close the app.</p>
    </>
  );
}
