import { useMemo, useState } from 'react';
import { Dialog, Icon, IconButton } from '../components/ui';
import { newId } from '../io/schema';
import { shareUrl } from '../io/share';
import { isFile } from '../library/address';
import { SENSITIVITY } from '../model/legs';
import { usedIn } from '../model/apply';
import { computeRoomAlone, costByCategory, makeLookup, usd, withCombo } from '../model/budget';
import { categoryRank } from '../model/categories';
import { roomOf } from '../model/things';
import type { Combo, Project, Room } from '../model/types';
import { useMoney, useStore } from '../store';

/** What a room looks like now, ready to save. */
export function lookOf(p: Project, roomId: string, name: string): Combo {
  const room = p.rooms.find((r) => r.id === roomId)!, lookup = makeLookup(p.catalog);
  const c: Combo = { id: newId('look'), roomId, name, savedAt: new Date().toISOString(), cover: room.cover, extras: room.extras, things: p.things.filter((t) => roomOf(p, t, lookup) === roomId) };
  if (room.trimId) c.trimId = room.trimId;
  return structuredClone(c);
}

const signed = (n: number) => (Math.abs(n) < 0.005 ? 'Same' : `${n > 0 ? '+' : '−'}${usd(Math.abs(n))}`);

/** Set by the 3D view while it is on screen. */
export const camera: { shot?: () => string } = {};

export function LooksDialog({ room, onClose }: { room: Room; onClose: () => void }) {
  const project = useStore((s) => s.project);
  const { edit, say } = useStore.getState();
  const money = useMoney();
  const looks = project.combos.filter((c) => c.roomId === room.id);
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState<string>();
  const standing = useStore((s) => s.roomId) === room.id, [shown] = useState(() => (standing ? camera.shot?.() : undefined));
  const [pair, setPair] = useState<string[]>([]);
  const entries = [{ id: 'now', name: 'What you have now', project }, ...looks.map((c) => ({ id: c.id, name: c.name, project: withCombo(project, c) }))];
  const toggle = (id: string) => setPair((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p.slice(-1), id]));
  const [a, b] = pair.map((id) => entries.find((e) => e.id === id)).filter((e) => !!e);

  return (
    <Dialog title={`Looks for ${room.name}`} size="wide" onClose={onClose}>
      <form className="inline-form" onSubmit={(e) => {
        e.preventDefault();
        const n = name.trim() || `Look ${looks.length + 1}`, shot = shown;
        edit((p) => { p.combos.push({ ...lookOf(p, room.id, n), ...(shot ? { shot } : {}) }); });
        setName('');
      }}>
        <input aria-label="Name for this look" placeholder={`Look ${looks.length + 1}`} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn primary"><Icon name="plus" size={16} /> Save what you have now</button>
      </form>
      {looks.length > 0 && <p className="hint">Check two to compare them.</p>}
      {a && b && <section className="versus" aria-label="Comparison">{money ? <CostTable roomId={room.id} a={a} b={b} /> : <ChoiceTable roomId={room.id} a={a} b={b} />}</section>}
      <ul className="looks">
        {looks.length > 0 && entries.map((e) => {
          const look = looks.find((c) => c.id === e.id);
          return (
            <li key={e.id} className={pair.includes(e.id) ? 'on' : ''}>
              {(look ? look.shot : shown) ? <img src={look ? look.shot : shown} alt="" /> : <span className="no-shot"><Icon name="layers" size={32} /></span>}
              {renaming === e.id && look
                ? <form className="inline-form" onSubmit={(ev) => { ev.preventDefault(); const n = String(new FormData(ev.currentTarget).get('name')).trim(); if (n) edit((p) => { p.combos.find((c) => c.id === look.id)!.name = n; }); setRenaming(undefined); }}><input name="name" autoFocus defaultValue={look.name} aria-label="New name" /><IconButton icon="check" label="Save the name" type="submit" /></form>
                : <label className="check"><input type="checkbox" checked={pair.includes(e.id)} onChange={() => toggle(e.id)} /><strong>{e.name}</strong></label>}
              {money && <p className="meta">{usd(computeRoomAlone(e.project, room.id).total)} with tax</p>}
              {look && (
                <div className="row">
                  <button className="chip" onClick={() => { edit((p) => withCombo(p, structuredClone(look))); say(`${room.name} now uses ${look.name}.`, true); onClose(); }}>Use this</button>
                  <span className="spacer" />
                  <IconButton icon="edit" label={`Rename ${look.name}`} onClick={() => setRenaming(look.id)} />
                  <IconButton icon="trash" label={`Delete ${look.name}`} onClick={() => { edit((p) => { p.combos = p.combos.filter((c) => c.id !== look.id); }); setPair((x) => x.filter((i) => i !== look.id)); say(`Deleted ${look.name}.`, true); }} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}

interface Entry { name: string; project: Project }

/** What's different between two looks, product by product. */
function ChoiceTable({ roomId, a, b }: { roomId: string; a: Entry; b: Entry }) {
  const picks = (p: Project) => {
    const lookup = makeLookup(p.catalog), m = new Map<string, Map<string, number>>();
    for (const [id, rooms] of usedIn(p)) {
      const o = rooms.has(roomId) && lookup(id);
      if (!o) continue;
      const n = p.things.filter((t) => t.optionId === id && roomOf(p, t, lookup) === roomId).length;
      m.set(o.category, (m.get(o.category) ?? new Map()).set(o.name, n));
    }
    return m;
  };
  const pa = picks(a.project), pb = picks(b.project), text = (m: typeof pa, k: string) => [...(m.get(k) ?? [])].map(([n, c]) => (c > 1 ? `${n} (${c})` : n)).join(', ') || 'Nothing chosen';
  const rows = [...new Set([...pa.keys(), ...pb.keys()])].filter((k) => text(pa, k) !== text(pb, k)).sort((x, y) => categoryRank(x) - categoryRank(y));
  if (!rows.length) return <p className="note">Both use the same products.</p>;
  return (
    <div className="table-wrap"><table className="compare">
      <thead><tr><th scope="col">Different</th><th scope="col">{a.name}</th><th scope="col">{b.name}</th></tr></thead>
      <tbody>{rows.map((k) => <tr key={k}><th scope="row">{k}</th><td>{text(pa, k)}</td><td>{text(pb, k)}</td></tr>)}</tbody>
    </table></div>
  );
}

function CostTable({ roomId, a, b }: { roomId: string; a: Entry; b: Entry }) {
  const ba = computeRoomAlone(a.project, roomId), bb = computeRoomAlone(b.project, roomId);
  const ca = costByCategory(ba), cb = costByCategory(bb);
  const cats = [...new Set([...Object.keys(ca), ...Object.keys(cb)])].sort((x, y) => categoryRank(x) - categoryRank(y));
  return (
    <div className="table-wrap"><table>
      <thead><tr><th scope="col">Category</th><th scope="col">{a.name}</th><th scope="col">{b.name}</th><th scope="col">Difference</th></tr></thead>
      <tbody>{cats.map((c) => { const d = (cb[c] ?? 0) - (ca[c] ?? 0); return <tr key={c} className={Math.abs(d) < 0.005 ? 'same' : ''}><th scope="row">{c}</th><td>{usd(ca[c] ?? 0)}</td><td>{usd(cb[c] ?? 0)}</td><td>{signed(d)}</td></tr>; })}</tbody>
      <tfoot><tr><th scope="row">Total with tax</th><td>{usd(ba.total)}</td><td>{usd(bb.total)}</td><td>{signed(bb.total - ba.total)}</td></tr></tfoot>
    </table></div>
  );
}

export function ShareDialog({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project);
  const [name, setName] = useState('My house');
  const url = useMemo(() => shareUrl(project, name.trim() || 'My house'), [project, name]);
  const [copied, setCopied] = useState('');
  const photos = useMemo(() => { const used = usedIn(project); return project.catalog.some((o) => (o.textureId || isFile(o.look?.model)) && used.has(o.id)); }, [project]);
  return (
    <Dialog title="Share your house" onClose={onClose}>
      <p>Anyone with this link can walk through your house as it is now. They can't change yours, and later changes don't show in it.</p>
      <p>The layout of the house is in the link. Prices don't show, but they are in it too, so send it only to people you trust.</p>
      <div className="form share-form">
        <label className="field wide"><span className="field-label">Name</span><input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field wide"><span className="field-label">Link</span><textarea readOnly rows={4} value={url} onFocus={(e) => e.target.select()} /></label>
      </div>
      <div className="choice-row">
        <button className="btn primary" onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(url))}><Icon name={copied === url ? 'check' : 'copy'} size={18} /> {copied === url ? 'Copied' : 'Copy link'}</button>
        {'share' in navigator && <button className="btn" onClick={() => void navigator.share({ title: `Window Dresser: ${name}`, url }).catch(() => {})}><Icon name="share" size={18} /> Send</button>}
      </div>
      {photos && <p className="note">Your photo textures and the model files you opened stay on this device, so the link shows drawn ones instead.</p>}
    </Dialog>
  );
}

const MOVES: [string, string][] = [
  ['Click', 'Take the mouse, then look around with it'], ['Esc', 'Give the mouse back'], ['W A S D', 'Run'], ['Shift', 'Hold to walk'], ['Ctrl', 'Hold to crouch'], ['Space', 'Jump'], ['E', 'Open or shut a door'],
  ['Arrow keys', 'Move and turn without a mouse'], ['Page Up, Page Down', 'Look up, look down'], ['B', 'Buy, and back again'], ['V', 'Roof off, or back on your feet'], ['O', 'Hold every door open, or let them shut'], ['H', 'Shading on or off'], ['T', 'Move the sun'],
];
const BUILDS: [string, string][] = [
  ['Left click', 'Pick something, or set down what you hold'], ['Right click', 'Put it away'], ['E', 'Pick up what you are looking at'], ['Enter', 'The same as a click. Again to pick it up, even a door, window or wall'], ['1 to 7', 'The buttons along the bottom. Again for the next kind'], ['Scroll, or [ and ]', 'Next or last product'], ['Q', 'What you held before'], ['R, Shift + R', 'Turn right, turn left'], ['Shift + scroll', 'Turn it a little'],
  ['F', 'Flip it, or lay tile another way'], ['G', 'Take it out of the house'], ['C', 'Copy it, or pick up its finish'], ['Tab', 'Hold to see everything in the room'], ['M', 'Rooms'], ['Shift + arrows', 'Move 1 in.'], ['Shift + click', 'Set it down and keep another'], ['Alt + click', 'Set it down even if something is in the way'], ['Ctrl + Z, Ctrl + Y', 'Undo, redo'],
];
const ABOVE: [string, string][] = [['Drag', 'Move around, or move what is picked'], ['Right-drag', 'Tilt and turn'], ['Scroll', 'Zoom']];

export function KeysDialog({ onClose }: { onClose: () => void }) {
  const sensitivity = useStore((s) => s.sensitivity), build = useStore((s) => s.mode === 'build' && !s.shared), { setSensitivity } = useStore.getState();
  const list = (rows: [string, string][]) => <dl className="keys">{rows.map(([k, v]) => <div key={k + v}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
  return (
    <Dialog title="Controls" onClose={onClose}>
      <label className="sensitivity"><span className="field-label">Mouse sensitivity</span><input type="range" min={SENSITIVITY.least} max={SENSITIVITY.most} step={0.05} value={sensitivity} onChange={(e) => setSensitivity(Number(e.target.value))} /><output>{sensitivity.toFixed(2)}</output></label>
      <p className="note">The same scale as Counter-Strike, so use your number from there. In full screen, Ctrl + W crouches and runs instead of closing the tab.</p>
      <h3>Getting around</h3>{list(MOVES)}
      {build && <><h3>Building</h3>{list(BUILDS)}</>}
      <h3>With the roof off</h3>{list(ABOVE)}
    </Dialog>
  );
}
