import { useMemo, useState } from 'react';
import { Dialog, Icon, IconButton } from '../components/ui';
import { EDITING } from '../config';
import { newId } from '../io/schema';
import { shareUrl } from '../io/share';
import { isFile } from '../io/address';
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
  ['Click', 'Take the mouse, then look around with it'], ['Esc', 'Shut what is open, put down what you hold, let go of what is picked, then Options'], ['W A S D', 'Fly, the way you look'], ['Space, Ctrl', 'Up, down'], ['Shift', 'Hold to go faster'], ['Minus, Equals', 'Slower, faster'],
  ['E', EDITING ? 'Open or shut a door or window, or press a light switch, in Show' : 'Open or shut a door or window, or press a light switch'], ...(EDITING ? [['V', 'Build or Show'], ['B', 'Buy, and back again']] as [string, string][] : [['F', 'Framing on or off'], ['N', 'The house as it is now, or the remodel']] as [string, string][]), ['Middle click', 'Roof off, or back inside'], ['M', 'Rooms'], ['O', 'Hold every door open, or let them shut'], ['H', 'Shading on or off'], ['T', 'Change the date and time'], ['Page Up, Page Down', 'Look up, look down'],
];
const BUILDS: [string, string][] = [
  ['E', 'Pick up what you are looking at, set down what you hold, or pick the wall, floor or ceiling'], ['Left click', 'Pick what you look at. With something in hand, turn it left'], ['Right click', 'Let go. With something in hand, turn it right'], ['Scroll', 'Push what you hold away or pull it closer. With nothing in hand, the next product'],
  ['R', 'Put it away, out of the house'], ['Tab', 'Show or hide the build menu, back out of a group, or let go of what is picked'], ['Arrow keys', 'Through the build menu: left and right for products, up and down for kinds'], ['Alt + up, down', 'The next group'], ['F', 'Add the product to favorites, or take it off'], ['1 to 9', 'Your favorites'],
  ['Q', 'What you held before'], ['X', 'Swap left and right'], ['L', 'Lay tile another way'], ['C', 'Copy it, or pick up its finish'], ['P', 'Looks saved for this room'], ['Shift + arrows', 'Move 1 in.'], ['Shift + E', 'Set it down and keep another'], ['E twice', 'Set it down even if something is in the way'], ['Ctrl + Z, Ctrl + Y', 'Undo, redo'],
];
const PAD: [string, string][] = [
  ['Left stick, right stick', 'Fly, look'], ['RT, LT', 'Up, down'], ['Click left stick', 'Faster'], ['A', 'The same as E'], ['B', 'Back, the same as Esc'], ...(EDITING ? [['X', 'Put it away'], ['Y', 'Next product'], ['LB, RB', 'Turn what you hold, or the last and next product'], ['D-pad', 'Through the build menu'], ['View', 'Hide or show the build menu']] as [string, string][] : []), ['Menu', 'Options'], ['Click right stick', 'Roof off, or back inside'],
];
const ABOVE: [string, string][] = [['Drag', 'Move around, or move what is picked'], ['Right-drag', 'Tilt and turn'], ['Scroll', 'Zoom']];

export function KeysDialog({ onClose }: { onClose: () => void }) {
  const build = useStore((s) => s.mode === 'build' && !s.shared);
  const list = (rows: [string, string][]) => <dl className="keys">{rows.map(([k, v]) => <div key={k + v}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
  return (
    <Dialog title="Controls" onClose={onClose}>
      <p className="note">Speed, mouse sensitivity, field of view and eye height are in Options, with Esc.</p>
      <h3>Getting around</h3>{list(MOVES)}
      {build && <><h3>Building</h3>{list(BUILDS)}</>}
      <h3>With a controller</h3>{list(PAD)}
      <h3>With the roof off</h3>{list(ABOVE)}
    </Dialog>
  );
}
