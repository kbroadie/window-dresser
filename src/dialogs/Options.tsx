import { useEffect, useState } from 'react';
import { Dialog, Icon, IconButton, useMedia } from '../components/ui';
import type { IconName } from '../components/icons';
import { EYE, FIELD, SENSITIVITY } from '../model/legs';
import { EDITING } from '../config';
import { fullScreen } from '../modes/build/hands';
import { useStore, type Mode } from '../store';

const MODES = ([
  { mode: 'rooms', icon: 'rooms', label: 'Rooms' }, { mode: 'build', icon: 'hammer', label: 'Build' }, { mode: 'showroom', icon: 'eye', label: EDITING ? 'Show' : 'Walk through' }, { mode: 'buy', icon: 'receipt', label: 'Buy' }, { mode: 'docs', icon: 'plans', label: 'Drawings' },
] satisfies { mode: Mode; icon: IconName; label: string }[]).filter((m) => EDITING || m.mode !== 'build' && m.mode !== 'buy');
const SPEEDS = ['Slow', 'Normal', 'Fast'], DETAILS: [number, string][] = [[0.5, 'Low'], [0.75, 'Medium'], [1, 'High']];

/** What Esc brings up when nothing else is open, the way a game pauses: where to go, the screen, the picture and the camera. */
export function OptionsDialog({ onClose }: { onClose: () => void }) {
  const mode = useStore((s) => s.mode), shared = useStore((s) => s.shared), view = useStore((s) => s.view), doors = useStore((s) => s.doors), shade = useStore((s) => s.shade), framing = useStore((s) => s.framing), original = useStore((s) => s.original);
  const speed = useStore((s) => s.speed), detail = useStore((s) => s.detail), eye = useStore((s) => s.eye), field = useStore((s) => s.field), sensitivity = useStore((s) => s.sensitivity);
  const past = useStore((s) => s.past.length), future = useStore((s) => s.future.length), theme = useStore((s) => s.theme), roomId = useStore((s) => s.roomId);
  const s = useStore.getState(), dark = (theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const mouse = useMedia('(any-hover: hover) and (any-pointer: fine)'), build = mode === 'build' && !shared, house = mode === 'build' || mode === 'showroom';
  const [full, setFull] = useState(!!document.fullscreenElement);
  useEffect(() => { const f = () => setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  const then = (f: () => void) => () => { onClose(); f(); };
  return (
    <Dialog title="Options" onClose={onClose}>
      <button className="btn primary resume" onClick={onClose} autoFocus><Icon name="play" size={18} /> Resume</button>
      <h3>Mode</h3>
      <div className="option-row" role="toolbar" aria-label="Mode">
        {MODES.map((m) => <button key={m.mode} className="mode-pick" aria-pressed={mode === m.mode} disabled={!!shared && m.mode !== 'showroom'} onClick={then(() => s.setMode(m.mode))}><Icon name={m.icon} size={24} /><span>{m.label}</span></button>)}
      </div>
      {house && <>
        <h3>House</h3>
        <div className="option-row" role="toolbar" aria-label="House">
          <IconButton size={22} icon="rooms" label="Go to another room" onClick={then(() => s.open({ kind: 'rooms' }))} />
          <IconButton size={22} icon={view === 'walk' ? 'over' : 'walk'} label={view === 'walk' ? 'Take the roof off and look down' : 'Go back inside'} onClick={then(() => s.setView(view === 'walk' ? 'over' : 'walk'))} />
          {build && <IconButton size={22} icon="list" label="Everything in this room" onClick={then(() => useStore.setState({ list: true }))} />}
          {build && <IconButton size={22} icon="undo" label="Undo" disabled={!past} onClick={s.undo} />}
          {build && <IconButton size={22} icon="redo" label="Redo" disabled={!future} onClick={s.redo} />}
          <IconButton size={22} icon="house" label="As it is now: the house before the remodel, or the remodel again (N)" pressed={original} onClick={() => useStore.setState({ original: !original })} />
          <IconButton size={22} icon="framing" label="Framing: take the finishes off to see the studs, headers, beams and roof joists (F)" pressed={framing} onClick={() => useStore.setState({ framing: !framing })} />
          {EDITING && !shared && <IconButton size={22} icon="sheet" label="Looks saved for this room" onClick={then(() => s.open({ kind: 'looks', roomId }))} />}
          {EDITING && <IconButton size={22} icon="share" label="Share" onClick={then(() => s.open({ kind: 'share' }))} />}
        </div>
        <h3>Light</h3>
        <div className="option-row" role="toolbar" aria-label="Light">
          <IconButton size={22} icon="doorOpen" label="Hold every door open" pressed={doors} onClick={() => s.setDoors(!doors)} />
          <IconButton size={22} icon="shade" label="Shading" pressed={shade} onClick={() => s.setShade(!shade)} />
          <IconButton size={22} icon="sunUp" label="Date and time" onClick={then(() => useStore.setState({ sunOpen: true }))} />
        </div>
      </>}
      <h3>Screen</h3>
      <div className="option-row" role="toolbar" aria-label="Screen">
        {document.fullscreenEnabled && <IconButton size={22} icon={full ? 'small' : 'full'} label={full ? 'Leave full screen' : 'Full screen'} pressed={full} onClick={() => void fullScreen(!full).catch(() => {})} />}
        <IconButton size={22} icon={dark ? 'sun' : 'moon'} label={dark ? 'Light mode' : 'Dark mode'} onClick={() => s.setTheme(dark ? 'light' : 'dark')} />
      </div>
      {full && <p className="hint">Hold Esc to leave full screen from the keyboard.</p>}
      <h3>Graphics</h3>
      <div className="segmented" role="group" aria-label="Detail">
        {DETAILS.map(([k, name]) => <button key={k} aria-pressed={detail === k} onClick={() => useStore.setState({ detail: k })}>{name}</button>)}
      </div>
      <p className="hint">Lower detail draws fewer pixels, for a smoother picture on a slower computer.</p>
      <h3>Camera</h3>
      <div className="segmented" role="group" aria-label="Speed">
        {SPEEDS.map((name, i) => <button key={name} aria-pressed={speed === i} onClick={() => s.setSpeed(i)}>{name}</button>)}
      </div>
      {mouse && <label className="slide"><span className="field-label">Mouse sensitivity</span><input type="range" min={SENSITIVITY.least} max={SENSITIVITY.most} step={0.05} value={sensitivity} onChange={(e) => s.setSensitivity(Number(e.target.value))} /><output>{sensitivity.toFixed(2)}</output></label>}
      <label className="slide"><span className="field-label">Field of view</span><input type="range" min={FIELD.least} max={FIELD.most} step={1} value={field} aria-valuetext={`${field} degrees`} onChange={(e) => s.setField(Number(e.target.value))} /><output>{field}°</output></label>
      <label className="slide"><span className="field-label">Eye height</span><input type="range" min={EYE.least} max={EYE.most} step={1} value={eye} aria-valuetext={`${eye} inches`} onChange={(e) => s.setEye(Number(e.target.value))} /><output>{eye} in.</output></label>
      <h3>More</h3>
      <div className="option-row" role="toolbar" aria-label="More">
        <IconButton size={22} icon="keys" label="Controls" onClick={() => s.open({ kind: 'keys' })} />
        {EDITING && !shared && <IconButton size={22} icon="mixer" label="Mix a paint" onClick={() => s.open({ kind: 'mixer' })} />}
        {EDITING && <IconButton size={22} icon="settings" label="Settings and backup" onClick={() => s.open({ kind: 'settings' })} />}
      </div>
    </Dialog>
  );
}
