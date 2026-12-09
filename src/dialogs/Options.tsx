import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Dialog, download, Icon, IconButton, useMedia } from '../components/ui';
import { categoryIcon, type IconName } from '../components/icons';
import { asItIs, defaultProject } from '../data/defaultProject';
import { EDITING } from '../config';
import { parseImport } from '../io/importer';
import { today } from '../io/schema';
import { PieceThumb } from '../components/PieceThumb';
import { OptionThumb } from '../components/OptionThumb';
import { forget } from '../model/apply';
import { EYE, FIELD, SENSITIVITY } from '../model/legs';
import { moonAt, phaseName, phasePath } from '../model/moon';
import { daylight, moment, readClock, sayTime, writeClock } from '../model/sun';
import type { Option, Project } from '../model/types';
import { fullScreen } from '../fullscreen';
import { camera } from './Looks';
import { KINDS, kindOf } from '../modes/rooms/kinds';
import { entriesIn, LIBRARIES, type Library } from '../model/libraries';
import { plainView, useStore, type Mode, type OptionsTab } from '../store';

const MODES = ([
  { mode: 'rooms', icon: 'rooms', label: 'Rooms' }, { mode: 'build', icon: 'hammer', label: 'Build' }, { mode: 'showroom', icon: 'eye', label: EDITING ? 'Show' : 'Walk through' }, { mode: 'buy', icon: 'receipt', label: 'Buy' }, { mode: 'docs', icon: 'plans', label: 'Drawings' },
] satisfies { mode: Mode; icon: IconName; label: string }[]).filter((m) => EDITING || m.mode !== 'build' && m.mode !== 'buy');
const SPEEDS = ['Slow', 'Normal', 'Fast'], DETAILS: [number, string][] = [[0.5, 'Low'], [0.75, 'Medium'], [1, 'High']];

/** The tab last looked at, so Options opens where you left it. */
let lastTab: OptionsTab = 'house';

/**
 * Every option and setting in one place, the way a game pauses: Esc or the corner button.
 * It slides in from the side with the house still showing, so a change to the light or the camera shows as you make it.
 */
export function OptionsDialog({ onClose, tab: asked }: { onClose: () => void; tab?: OptionsTab }) {
  const mode = useStore((s) => s.mode), shared = useStore((s) => s.shared);
  const mouse = useMedia('(any-hover: hover) and (any-pointer: fine)'), walk = mode === 'build' || mode === 'showroom';
  const tabs = ([
    (walk || mode === 'rooms') && { id: 'house', icon: walk ? 'house' : 'sun', label: walk ? 'House' : 'Light' },
    walk && { id: 'camera', icon: 'camera', label: 'Camera' },
    { id: 'display', icon: 'full', label: 'Display' },
    mouse && walk && { id: 'keys', icon: 'keys', label: 'Keys' },
    !shared && { id: 'samples', icon: 'swatch', label: 'Library' },
    { id: 'data', icon: 'folder', label: 'Data' },
  ].filter(Boolean) as { id: OptionsTab; icon: IconName; label: string }[]);
  const [tab, setTab] = useState<OptionsTab>(asked ?? lastTab);
  const shown = tabs.some((t) => t.id === tab) ? tab : tabs[0].id;
  useEffect(() => { lastTab = shown; }, [shown]);
  const s = useStore.getState(), then = (f: () => void) => () => { onClose(); f(); };

  return (
    <Dialog title="Options" size="menu" onClose={onClose}>
      <div className="opt-modes" role="toolbar" aria-label="Mode">
        {MODES.map((m) => <button key={m.mode} aria-pressed={mode === m.mode} disabled={!!shared && m.mode !== 'showroom'} onClick={then(() => s.setMode(m.mode))}><Icon name={m.icon} size={20} /><span>{m.label}</span></button>)}
      </div>
      <div className="opt-tabs" role="tablist" aria-label="Options">
        {tabs.map((t) => <button key={t.id} id={`opt-${t.id}`} role="tab" aria-selected={shown === t.id} aria-controls="opt-panel" onClick={() => setTab(t.id)}><Icon name={t.icon} size={18} /><span>{t.label}</span></button>)}
      </div>
      <div className="opt-panel" id="opt-panel" role="tabpanel" aria-labelledby={`opt-${shown}`}>
        {shown === 'house' && <HouseTab walk={walk} then={then} />}
        {shown === 'camera' && <CameraTab />}
        {shown === 'display' && <DisplayTab threeD={walk || mode === 'rooms'} />}
        {shown === 'keys' && <KeysTab />}
        {shown === 'samples' && <LibraryTab then={then} />}
        {shown === 'data' && <DataTab onClose={onClose} />}
      </div>
    </Dialog>
  );
}

/** A switch or a button with its picture and its name, in a grid of them. */
function Tile({ icon, label, tip, on, onClick, disabled }: { icon: IconName; label: string; tip?: string; on?: boolean; onClick: () => void; disabled?: boolean }) {
  return <button className="opt-tile" aria-pressed={on} title={tip} disabled={disabled} onClick={onClick}><Icon name={icon} size={20} /><span>{label}</span></button>;
}

function HouseTab({ walk, then }: { walk: boolean; then: (f: () => void) => () => void }) {
  const view = useStore((s) => s.view), doors = useStore((s) => s.doors), bare = useStore((s) => s.bare), lightsOn = useStore((s) => s.lightsOn), shade = useStore((s) => s.shade), framing = useStore((s) => s.framing), original = useStore((s) => s.original);
  const build = useStore((s) => s.mode === 'build' && !s.shared), shared = useStore((s) => s.shared), roomId = useStore((s) => s.roomId), past = useStore((s) => s.past.length), future = useStore((s) => s.future.length);
  const s = useStore.getState();
  return (
    <>
      {walk && <div className="opt-grid">
        <Tile icon="move" label="Go to a room" tip="Go to another room (M)" onClick={then(() => s.open({ kind: 'rooms' }))} />
        <Tile icon="over" label="Roof off" tip="Take the roof off and look down (middle click)" on={view === 'over'} onClick={() => s.setView(view === 'walk' ? 'over' : 'walk')} />
        <Tile icon="house" label="As it is now" tip="The house before the remodel (N)" on={original} onClick={() => useStore.setState({ original: !original })} />
        <Tile icon="framing" label="Framing" tip="Take the finishes off to see the studs, headers, beams and roof joists (F)" on={framing} onClick={() => useStore.setState({ framing: !framing })} />
        <Tile icon="doorOpen" label="Doors open" tip="Hold every door open (O)" on={doors} disabled={bare} onClick={() => s.setDoors(!doors)} />
        <Tile icon="noDoors" label="No doors" tip="Take every door off its hinges" on={bare} onClick={() => useStore.setState({ bare: !bare })} />
        <Tile icon="bulb" label="Lights" tip="Turn every light in the house on or off (G)" on={lightsOn} onClick={() => camera.lights?.(!lightsOn)} />
        <Tile icon="shade" label="Shading" tip="Shadows and bounced light (H)" on={shade} onClick={() => s.setShade(!shade)} />
        {build && <Tile icon="list" label="In this room" tip="Everything in this room" onClick={then(() => useStore.setState({ list: true }))} />}
        {build && <Tile icon="undo" label="Undo" tip="Undo (Ctrl + Z)" disabled={!past} onClick={s.undo} />}
        {build && <Tile icon="redo" label="Redo" tip="Redo (Ctrl + Y)" disabled={!future} onClick={s.redo} />}
        {!shared && <Tile icon="paint" label="Presets" tip="Finishes for the whole house at once" onClick={then(() => s.open({ kind: 'presets' }))} />}
        {EDITING && !shared && <Tile icon="sheet" label="Looks" tip="Looks saved for this room (P)" onClick={then(() => s.open({ kind: 'looks', roomId }))} />}
        {EDITING && <Tile icon="share" label="Share" tip="Copy a link to the house" onClick={then(() => s.open({ kind: 'share' }))} />}
        {EDITING && !shared && <Tile icon="mixer" label="Mix a paint" onClick={then(() => s.open({ kind: 'mixer' }))} />}
      </div>}
      {!walk && <div className="opt-grid"><Tile icon="shade" label="Shading" tip="Shadows and bounced light" on={shade} onClick={() => s.setShade(!shade)} /></div>}
      <Time />
    </>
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
        <button className="opt-now" aria-pressed={live} title="Follow the time now (T opens this)" onClick={setNow}><Icon name="clock" size={18} /><span>Now</span></button>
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

/** A name and a strip of choices on one line. */
const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className="opt-row"><span>{label}</span>{children}</div>;

function CameraTab() {
  const speed = useStore((s) => s.speed), eye = useStore((s) => s.eye), field = useStore((s) => s.field), s = useStore.getState();
  return (
    <div className="opt-list">
      <Row label="Speed">
        <div className="segmented" role="group" aria-label="Speed">{SPEEDS.map((name, i) => <button key={name} aria-pressed={speed === i} onClick={() => s.setSpeed(i)}>{name}</button>)}</div>
      </Row>
      <Slider label="Field of view" min={FIELD.least} max={FIELD.most} step={1} value={field} text={`${field}°`} onChange={s.setField} />
      <Slider label="Eye height" min={EYE.least} max={EYE.most} step={1} value={eye} text={`${eye} in.`} onChange={s.setEye} />
    </div>
  );
}

function DisplayTab({ threeD }: { threeD: boolean }) {
  const theme = useStore((s) => s.theme), detail = useStore((s) => s.detail), s = useStore.getState();
  const dark = (theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const [full, setFull] = useState(!!document.fullscreenElement);
  useEffect(() => { const f = () => setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  return (
    <div className="opt-list">
      <div className="opt-grid">
        {document.fullscreenEnabled && <Tile icon={full ? 'small' : 'full'} label="Full screen" tip={full ? 'Leave full screen (hold Esc)' : 'Full screen'} on={full} onClick={() => void fullScreen(!full).catch(() => {})} />}
        <Tile icon="moon" label="Dark" tip="Dark mode" on={dark} onClick={() => s.setTheme(dark ? 'light' : 'dark')} />
      </div>
      {threeD && <>
        <Row label="Detail">
          <div className="segmented" role="group" aria-label="Detail">{DETAILS.map(([k, name]) => <button key={k} aria-pressed={detail === k} onClick={() => useStore.setState({ detail: k })}>{name}</button>)}</div>
        </Row>
        <p className="hint">Lower detail draws fewer pixels, for a smoother picture on a slower computer.</p>
      </>}
    </div>
  );
}

const MOVES: [string, string][] = [
  ['Click', 'Hold the pointer at the middle, then move the mouse to look around'], ['W A S D', 'Walk, at eye height'], ['Scroll', 'Zoom in or out'], ['Shift', 'Hold to go faster and see sizes'], ['Minus, Equals', 'Slower, faster'], ['Page Up, Down', 'Look up, down'],
  ['E', 'Open a door or window, press a switch, or turn a lamp on or off, at the middle'], ['Middle click', 'Roof off, or back inside'], ['K', 'Tape measure: two walls, the floor and the ceiling, or any two spots'], ['Esc', 'Give the pointer back, shut what is open, then Options'],
  ['Right click', 'Finishes, swap it, or add a cabinet'], ['Click a cabinet', 'Pick it, drag it or its handles, or Delete it'], ['Ctrl + click', 'Pick more than one, to move together'], ['Ctrl + Z, Ctrl + Y', 'Undo, redo'],
];
const SWITCHES: [string, string][] = [
  ['M', 'Rooms'], ['Alt + Enter', 'Full screen, or back'], ['N', 'As it is now, or the remodel'], ['F', 'Framing'], ['O', 'Doors open'], ['G', 'Every light on or off'], ['H', 'Shading'], ['T', 'Time'], ...(EDITING ? [['V', 'Build or Show'], ['B', 'Buy, and back again']] as [string, string][] : []),
];
const BUILDS: [string, string][] = [
  ['E', 'Pick up or set down, under the mouse'], ['Click', 'Pick it, or set down what you hold'], ['Right click', 'Let go, or finishes for what is there'], ['Scroll', 'Push what you hold away or closer, or else zoom'], ['Shift + scroll', 'Turn what you hold'],
  ['R', 'Put it away, out of the house'], ['Tab', 'The build menu, or back out'], ['Arrow keys', 'Through the build menu'], ['Alt + up, down', 'The next group'], ['F', 'Favorite or not'], ['1 to 9', 'Your favorites'],
  ['Q', 'What you held before'], ['X', 'Swap left and right'], ['L', 'Lay tile another way'], ['C', 'Copy it, or pick up its finish'], ['P', 'Looks saved for this room'], ['Shift + arrows', 'Move 1 in.'], ['Shift + E', 'Set it down and keep another'], ['E twice', 'Set it down even where it doesn\'t fit'], ['Ctrl + Z, Y', 'Undo, redo'],
];
const PAD: [string, string][] = [
  ['Sticks', 'Walk, look'], ['RT, LT', 'Zoom in, out'], ['Click left stick', 'Faster'], ['A', 'The same as E'], ['B', 'Back, the same as Esc'], ...(EDITING ? [['X', 'Put it away'], ['Y', 'Next product'], ['LB, RB', 'Turn what you hold, or the last and next product'], ['D-pad', 'Through the build menu'], ['View', 'Hide or show the build menu']] as [string, string][] : []), ['Menu', 'Options'], ['Click right stick', 'Roof off, or back inside'],
];
const ABOVE: [string, string][] = [['Drag', 'Move around, or move what is picked'], ['Right-drag', 'Tilt and turn'], ['Scroll', 'Zoom']];

function KeysTab() {
  const build = useStore((s) => s.mode === 'build' && !s.shared), [asked, setPart] = useState<'keys' | 'build' | 'pad'>('keys'), part = asked === 'build' && !build ? 'keys' : asked;
  const list = (title: string, rows: [string, string][]) => <section><h3>{title}</h3><dl className="keys">{rows.map(([k, v]) => <div key={k + v}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>;
  return (
    <div className="opt-keys">
      <div className="segmented opt-switch" role="group" aria-label="Controls for">
        <button aria-pressed={part === 'keys'} onClick={() => setPart('keys')}>Keyboard and mouse</button>
        {build && <button aria-pressed={part === 'build'} onClick={() => setPart('build')}>Building</button>}
        <button aria-pressed={part === 'pad'} onClick={() => setPart('pad')}>Controller</button>
      </div>
      <div className="opt-keys-cols">
        {part === 'keys' ? <>{list('Getting around', MOVES)}{list('With the roof off', ABOVE)}{list('Switches', SWITCHES)}</> : part === 'build' ? list('Building', BUILDS) : list('Controller', PAD)}
      </div>
    </div>
  );
}

const SAMPLED = new Set(KINDS.map((k) => k.category));

/** The library and kind last looked at, so the Library opens where you left it. */
let lastLibrary: Library = 'materials';
const lastKind: Partial<Record<Library, string>> = {};

/**
 * The four libraries, materials, appliances, furniture and lighting, one kind at a time. Click a product to switch it off, so it isn't offered
 * anywhere, or back on; what is already in the house stays. Yours can be changed or removed, and you can add more.
 */
function LibraryTab({ then }: { then: (f: () => void) => () => void }) {
  const catalog = useStore((s) => s.project.catalog), off = useStore((s) => s.off), s = useStore.getState();
  const [lib, setLib] = useState<Library>(lastLibrary), [asked, setKind] = useState(lastKind[lastLibrary]);
  const kinds = useMemo(() => entriesIn(catalog, lib), [catalog, lib]), shown = kinds.find((k) => k.category === asked) ?? kinds[0];
  useEffect(() => { lastLibrary = lib; if (shown) lastKind[lib] = shown.category; }, [lib, shown]);
  // Samples you photograph are added and changed in Rooms, where they are tried on. Any other product has its own page.
  const sample = (option?: Option) => then(() => { if (s.mode !== 'rooms') s.setMode('rooms'); useStore.setState({ sample: { optionId: option?.id } }); });
  const change = (o: Option) => (SAMPLED.has(o.category) ? sample(o) : then(() => s.open({ kind: 'edit', id: o.id })));
  const add = shown && lib !== 'cabinets' && (SAMPLED.has(shown.category) ? sample() : then(() => s.open({ kind: 'edit', id: null, category: shown.category })));
  const label = (c: string) => kindOf(c)?.label ?? c, ids = shown?.entries.flatMap((e) => e.ids) ?? [], onCount = shown?.entries.filter((e) => e.ids.some((id) => !off.includes(id))).length ?? 0;
  const pick = (l: Library) => { setLib(l); setKind(lastKind[l]); };
  return (
    <div className="opt-list opt-library">
      <div className="segmented opt-switch" role="group" aria-label="Library">
        {LIBRARIES.map((l) => <button key={l.id} aria-pressed={lib === l.id} onClick={() => pick(l.id)}><Icon name={l.icon} size={16} /> {l.label}</button>)}
      </div>
      <div className="opt-kinds" role="group" aria-label="Kind">
        {kinds.map((k) => <button key={k.category} className="chip" aria-pressed={k.category === shown?.category} onClick={() => setKind(k.category)}><Icon name={categoryIcon(k.category)} size={14} />{label(k.category)}</button>)}
      </div>
      {shown && <>
        <div className="opt-lib-bar">
          <h3>{label(shown.category)} <small>{onCount} of {shown.entries.length} on</small></h3>
          <span className="icons">
            <IconButton icon="eye" label="Switch them all on" onClick={() => s.switchOff(ids, false)} disabled={onCount === shown.entries.length} />
            <IconButton icon="minus" label="Switch them all off" onClick={() => s.switchOff(ids, true)} disabled={!onCount} />
            {add && <IconButton icon={SAMPLED.has(shown.category) ? 'camera' : 'plus'} label={SAMPLED.has(shown.category) ? 'Add a sample from a photo' : `Add your own ${label(shown.category).toLowerCase()}`} onClick={add} />}
          </span>
        </div>
        <ul className="opt-samples">
          {shown.entries.map((e) => {
            const on = e.ids.some((id) => !off.includes(id));
            return (
              <li key={e.name} data-off={on ? undefined : ''}>
                <button className="opt-sample" aria-pressed={on} title={on ? `${e.name}: on. Click to switch it off` : `${e.name}: off. Click to switch it on`} onClick={() => s.switchOff(e.ids, on)}>{e.piece ? <PieceThumb piece={e.piece} /> : <OptionThumb option={e.option} />}<span>{e.name}</span></button>
                {e.mine && e.option && <span className="opt-sample-tools">
                  <button aria-label={`Change ${e.name}`} title={`Change ${e.name}`} onClick={change(e.option)}><Icon name="edit" size={13} /></button>
                  <button aria-label={`Remove ${e.name}`} title={`Remove ${e.name}`} onClick={() => { s.edit((p) => forget(p, e.option.id)); s.say(`Removed ${e.name}.`, true); }}><Icon name="close" size={13} /></button>
                </span>}
              </li>
            );
          })}
        </ul>
      </>}
    </div>
  );
}

/** Saving, moving to another device, and starting over. */
function DataTab({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project), textures = useStore((s) => s.textures), { replaceAll, say, edit } = useStore.getState();
  const stamp = today(), last = project.settings.lastBackup;
  const reset = (p: Project, text: string) => { replaceAll(p, {}); useStore.setState(plainView()); say(text, true); onClose(); };
  const restore = async (f: File | undefined) => {
    if (!f) return;
    const backup = parseImport(await f.text()).backup;
    if (!backup) { say("That file isn't a Window Dresser backup."); return; }
    replaceAll(backup.project, backup.textures);
    say('Everything is back as it was in the backup.', true);
    onClose();
  };
  return (
    <div className="opt-list">
      <p>Everything is saved in this browser as you go. A backup file holds it all, photos too, and opens on another device.</p>
      <p className="meta">{last ? `Last backup ${new Date(last).toLocaleDateString()}` : 'No backup yet'}</p>
      <div className="opt-grid">
        <Tile icon="import" label="Back up" tip="Download a backup file" onClick={() => {
          const at = new Date().toISOString();
          download(`window-dresser-backup-${stamp}.json`, JSON.stringify({ app: 'window-dresser', project: { ...project, settings: { ...project.settings, lastBackup: at } }, textures }));
          edit((p) => { p.settings.lastBackup = at; }, 'set-lastBackup');
        }} />
        <label className="opt-tile" title="Replace everything with a backup file. You can undo it."><Icon name="folder" size={20} /><span>Restore</span><input type="file" className="sr" accept=".json" onChange={(e) => void restore(e.target.files?.[0])} /></label>
        {EDITING && <Tile icon="receipt" label="Products" tip="Download your products as JSON" onClick={() => download(`window-dresser-products-${stamp}.json`, JSON.stringify(project.catalog, null, 2))} />}
      </div>
      <p className="hint">On an iPhone, use Share, then Add to Home Screen. Safari can clear a website's data after a week without a visit, and an app on the Home Screen is exempt.</p>
      {EDITING && <>
        <h3>Start over</h3>
        <div className="opt-grid">
          <Tile icon="house" label="Reset the house" tip="Walls, doors, finishes and everything in it go back to how they are now. Products and looks stay." onClick={() => reset(asItIs(project), 'The house is back to how it is now.')} />
          <button className="opt-tile danger" title="Everything goes back to how the app started, including products, looks and settings" onClick={() => { useStore.setState({ theme: undefined, turn: 0, eye: EYE.start, field: FIELD.start, sensitivity: SENSITIVITY.start, speed: 1, favorites: [] }); reset(defaultProject(), 'Everything is back to how it started.'); }}><Icon name="trash" size={20} /><span>Reset all</span></button>
        </div>
        <p className="hint">You can undo either one until you close the app.</p>
      </>}
    </div>
  );
}
