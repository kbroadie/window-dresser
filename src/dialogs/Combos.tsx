import { useMemo, useState } from 'react';
import { usePlaces, wallPlace, WallIcon } from '../components/icons';
import { Dialog, Icon, IconButton, Segmented } from '../components/ui';
import { newId } from '../io/schema';
import { shareUrl, type Shared } from '../io/share';
import { computeRoomAlone, costByCategory, makeLookup, usd } from '../model/budget';
import { categoryRank } from '../model/categories';
import { sizeRoom } from '../model/house';
import type { Project, Room } from '../model/types';
import { slotLabel } from '../model/parts';
import { SIDES } from '../model/types';
import { RENDERERS } from '../render';
import { useMoney, useStore, type View } from '../store';

function ViewPicker({ value, onChange }: { value: View; onChange: (v: View) => void }) {
  const places = usePlaces();
  return <Segmented<View> label="View" value={value} onChange={onChange} options={[{ value: 'plan', label: 'Floor plan', icon: 'plan' }, ...SIDES.map((s) => ({ value: s as View, label: wallPlace(places[s]), picture: <WallIcon side={s} /> }))]} />;
}

function Still({ project, room, view }: { project: Project; room: Room; view: View }) {
  const textures = useStore((s) => s.textures), turn = useStore((s) => s.turn);
  const lookup = useMemo(() => makeLookup(project.catalog), [project.catalog]);
  const R = view === 'plan' ? RENDERERS.plan.Component : RENDERERS.elevation.Component;
  return <R room={room} lookup={lookup} textures={textures} side={view === 'plan' ? undefined : view} turn={turn} title={`${room.name}, ${view === 'plan' ? 'floor plan' : 'facing a wall'}`} />;
}

const signed = (n: number) => (Math.abs(n) < 0.005 ? 'Same' : `${n > 0 ? '+' : '−'}${usd(Math.abs(n))}`);

export function CombosDialog({ room, onClose }: { room: Room; onClose: () => void }) {
  const project = useStore((s) => s.project);
  const { edit, say, open } = useStore.getState();
  const money = useMoney();
  const combos = project.combos.filter((c) => c.roomId === room.id);
  const [name, setName] = useState('');
  const [view, setView] = useState<View>(room.type === 'bath' ? 'N' : 'plan');
  const [pair, setPair] = useState<string[]>([]);
  const entries = [{ id: 'now', name: 'What you have now', room }, ...combos.map((c) => ({ id: c.id, name: c.name, room: c.room }))];
  const toggle = (id: string) => setPair((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p.slice(-1), id]));
  const [a, b] = pair.map((id) => entries.find((e) => e.id === id)).filter((e) => !!e);

  return (
    <Dialog title={`Combos for ${room.name}`} size="wide" onClose={onClose}>
      <form className="inline-form" onSubmit={(e) => {
        e.preventDefault();
        const n = name.trim() || `Combo ${combos.length + 1}`;
        edit((p) => { p.combos.push({ id: newId('combo'), roomId: room.id, name: n, savedAt: new Date().toISOString(), room: structuredClone(p.rooms.find((r) => r.id === room.id)!) }); });
        setName('');
      }}>
        <input aria-label="Name for this combo" placeholder={`Combo ${combos.length + 1}`} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn primary"><Icon name="plus" size={16} /> Save what you have now</button>
      </form>
      <div className="combo-tools"><ViewPicker value={view} onChange={setView} /><p className="hint">Tick two to compare them.</p></div>

      {a && b && (
        <section className="versus" aria-label="Comparison">
          <div className="versus-pics">
            {[a, b].map((e) => <figure key={e.id}><figcaption>{e.name}</figcaption><Still project={project} room={e.room} view={view} /></figure>)}
          </div>
          {money ? <CostTable project={project} a={a} b={b} /> : <ChoiceTable project={project} a={a} b={b} />}
        </section>
      )}

      <ul className="combos">
        {entries.map((e) => {
          const combo = combos.find((c) => c.id === e.id);
          return (
            <li key={e.id} className={pair.includes(e.id) ? 'on' : ''}>
              <Still project={project} room={e.room} view={view} />
              <label className="check"><input type="checkbox" checked={pair.includes(e.id)} onChange={() => toggle(e.id)} /><strong>{e.name}</strong></label>
              {money && <p className="meta">{usd(computeRoomAlone(project, e.room).total)} with tax</p>}
              {combo && (
                <div className="row">
                  <button className="chip" onClick={() => {
                    edit((p) => { p.rooms = p.rooms.map((r) => (r.id === room.id ? { ...sizeRoom(structuredClone(combo.room), r.w, r.d, makeLookup(p.catalog)), id: r.id, name: r.name, map: r.map, budget: r.budget } : r)); });
                    say(`${room.name} now uses ${combo.name}.`, true); onClose();
                  }}>Use this</button>
                  <span className="spacer" />
                  <IconButton icon="copy" label={`Duplicate ${combo.name}`} onClick={() => edit((p) => { p.combos.push({ ...structuredClone(combo), id: newId('combo'), name: `${combo.name} copy`, savedAt: new Date().toISOString() }); })} />
                  <IconButton icon="edit" label={`Rename ${combo.name}`} onClick={() => { const n = prompt('New name', combo.name)?.trim(); if (n) edit((p) => { p.combos.find((c) => c.id === combo.id)!.name = n; }); }} />
                  <IconButton icon="share" label={`Share ${combo.name}`} onClick={() => open({ kind: 'share', roomId: combo.id })} />
                  <IconButton icon="trash" label={`Delete ${combo.name}`} onClick={() => { edit((p) => { p.combos = p.combos.filter((c) => c.id !== combo.id); }); setPair((x) => x.filter((i) => i !== combo.id)); say(`Deleted ${combo.name}.`, true); }} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}

/** What's different between two combos, product by product. */
function ChoiceTable({ project, a, b }: { project: Project; a: { name: string; room: Room }; b: { name: string; room: Room } }) {
  const lookup = makeLookup(project.catalog);
  const picks = (room: Room) => {
    const m = new Map<string, Set<string>>();
    for (const s of room.slots) {
      const name = lookup(s.optionId)?.name ?? (s.resolution === 'keep' ? 'Keeping what is there' : s.resolution === 'none' ? 'Not needed' : 'Not chosen');
      m.set(slotLabel(s), (m.get(slotLabel(s)) ?? new Set()).add(name));
    }
    return m;
  };
  const pa = picks(a.room), pb = picks(b.room), text = (m: typeof pa, k: string) => [...(m.get(k) ?? ['Not in the room'])].join(', ');
  const rank = (k: string) => categoryRank([...a.room.slots, ...b.room.slots].find((s) => slotLabel(s) === k)!.category);
  const rows = [...new Set([...pa.keys(), ...pb.keys()])].filter((k) => text(pa, k) !== text(pb, k)).sort((x, y) => rank(x) - rank(y));
  if (!rows.length) return <p className="note">Both use the same products.</p>;
  return (
    <div className="table-wrap"><table className="compare">
      <thead><tr><th scope="col">Different</th><th scope="col">{a.name}</th><th scope="col">{b.name}</th></tr></thead>
      <tbody>{rows.map((k) => <tr key={k}><th scope="row">{k}</th><td>{text(pa, k)}</td><td>{text(pb, k)}</td></tr>)}</tbody>
    </table></div>
  );
}

function CostTable({ project, a, b }: { project: Project; a: { name: string; room: Room }; b: { name: string; room: Room } }) {
  const ba = computeRoomAlone(project, a.room), bb = computeRoomAlone(project, b.room);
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

export function ShareDialog({ room, name, onClose }: { room: Room; name: string; onClose: () => void }) {
  const project = useStore((s) => s.project);
  const url = useMemo(() => shareUrl(project, room, name), [project, room, name]);
  const [copied, setCopied] = useState(false);
  const photos = room.slots.some((s) => project.catalog.find((o) => o.id === s.optionId)?.textureId);
  return (
    <Dialog title={`Share ${name}`} onClose={onClose}>
      <p>Anyone with this link can see the room and its products. They can't change yours. Prices aren't shown, but they're in the link and come along if someone saves the room.</p>
      <label className="field"><span className="field-label">Link</span><textarea readOnly rows={4} value={url} onFocus={(e) => e.target.select()} /></label>
      <div className="choice-row">
        <button className="btn primary" onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true))}><Icon name={copied ? 'check' : 'copy'} size={18} /> {copied ? 'Copied' : 'Copy link'}</button>
        {'share' in navigator && <button className="btn" onClick={() => void navigator.share({ title: `Window Dresser: ${name}`, url }).catch(() => {})}><Icon name="share" size={18} /> Send</button>}
      </div>
      {photos && <p className="note">Your photo textures stay on this device, so the link shows drawn textures or plain colors instead.</p>}
    </Dialog>
  );
}

export function SharedView({ shared, onClose }: { shared: Shared; onClose: () => void }) {
  const { edit, openRoom, say } = useStore.getState();
  const mine = useStore((s) => s.project);
  const project: Project = { ...mine, catalog: shared.options, rooms: [shared.room], qtyOverrides: {}, settings: { ...mine.settings, ...shared.settings } };
  const budget = computeRoomAlone(project, shared.room);
  const [view, setView] = useState<View>(shared.room.type === 'bath' ? 'N' : 'plan');
  const home = mine.rooms.find((r) => r.id === shared.room.id);
  return (
    <Dialog title={shared.name} size="wide" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Close</button><button className="btn primary" onClick={() => {
      edit((p) => {
        for (const o of shared.options) if (!p.catalog.some((x) => x.id === o.id)) p.catalog.push(o);
        if (home) p.combos.push({ id: newId('combo'), roomId: home.id, name: `${shared.name} (shared)`, savedAt: new Date().toISOString(), room: shared.room });
        else p.rooms.push(shared.room);
      });
      say(home ? `Saved to your combos for ${home.name}.` : `Added ${shared.room.name} to your house.`, true);
      openRoom(shared.room.id); onClose();
    }}>{home ? 'Save to my combos' : 'Add to my house'}</button></>}>
      <p className="lead">Someone shared this room with you. Your own project hasn't changed.</p>
      <ViewPicker value={view} onChange={setView} />
      <div className="shared-pic"><Still project={project} room={shared.room} view={view} /></div>
      <div className="table-wrap"><table>
        <thead><tr><th scope="col">Product</th><th scope="col">Quantity</th></tr></thead>
        <tbody>{[...budget.lines].sort((x, y) => categoryRank(x.option.category) - categoryRank(y.option.category)).map((l) => (
          <tr key={l.option.id}><th scope="row">{l.option.url ? <a href={l.option.url} target="_blank" rel="noopener noreferrer">{l.option.name}</a> : l.option.name}</th><td>{l.qty} {l.option.unit}</td></tr>
        ))}</tbody>
      </table></div>
    </Dialog>
  );
}
