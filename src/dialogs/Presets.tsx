import { useMemo, useState } from 'react';
import { Dialog, Icon, IconButton } from '../components/ui';
import { OptionThumb } from '../components/OptionThumb';
import { PRESETS } from '../data/presets';
import { newId, today } from '../io/schema';
import { makeLookup } from '../model/budget';
import { lookOf, wears, withLook } from '../model/presets';
import type { HouseLook, Preset, Project } from '../model/types';
import { useStore } from '../store';

/** What a card shows of a preset, as small pictures: the main floor and walls, paper or panels, the cabinets and counter, and the biggest pieces of furniture. */
function shown(p: Project, look: HouseLook): { label: string; id: string | null | undefined }[] {
  const most = (ids: (string | null | undefined)[]) => { const n = new Map<string | null | undefined, number>(); for (const id of ids) if (id) n.set(id, (n.get(id) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0]; };
  const rooms = Object.values(look.rooms), category = (id: string) => p.things.find((t) => t.id === id)?.category;
  const fixture = (kind: string) => Object.entries(look.things).find(([id]) => category(id) === kind)?.[1];
  const furniture = (kinds: string[]) => look.furnish.find((t) => kinds.includes(t.category))?.optionId;
  return [
    { label: 'Floors', id: most(rooms.map((r) => r.cover.floor?.optionId)) },
    { label: 'Walls', id: most(rooms.map((r) => r.cover.walls?.optionId)) },
    { label: 'Paper and panels', id: most(rooms.flatMap((r) => Object.entries(r.cover).filter(([k]) => !['floor', 'walls', 'ceiling'].includes(k)).map(([, c]) => c.optionId))) },
    { label: 'Cabinets', id: fixture('Cabinets')?.optionId },
    { label: 'Counters', id: Object.values(look.things).find((t) => t.topId)?.topId },
    { label: 'Furniture', id: furniture(['Sofa', 'Bed', 'Dining table']) },
  ];
}

/** The one used last, so a save after changing it is named after it. */
let lastUsed = '';

interface Entry { id: string; name: string; note: string; look: HouseLook; mine?: Preset }

/** Whole-house presets: ones made for this house and the ones you saved. Using one styles every room at once and furnishes it. */
export function PresetsDialog({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project);
  const { edit, say } = useStore.getState();
  const lookup = useMemo(() => makeLookup(project.catalog), [project.catalog]);
  const mine = project.presets ?? [];
  const builtIn = useMemo(() => PRESETS.map((p) => ({ id: p.id, name: p.name, note: p.note, look: p.look(project) })),
    // Made for the rooms and fixtures the house has, so only made again when those change.
    [project.walls, project.openings, project.rooms.length, project.things.length]);
  const entries: Entry[] = [...mine.map((p) => ({ id: p.id, name: p.name, note: `Saved ${p.savedAt}`, look: p.look, mine: p })), ...builtIn];
  const on = entries.find((e) => wears(project, e.look))?.id;
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState<string>();
  const suggested = lastUsed && !on ? `${lastUsed}, changed` : `My preset ${mine.length + 1}`;

  const use = (e: Entry) => {
    let kept: string[] = [];
    edit((p) => { const done = withLook(p, e.look); kept = done.kept; return done.project; });
    lastUsed = e.name;
    say(`The whole house is now ${e.name}, furnished.${kept.length ? ` ${kept.join(', ')} kept ${kept.length > 1 ? 'theirs' : 'its own'}: the new one won't fit.` : ''}`, true);
  };

  return (
    <Dialog title="Presets for the whole house" size="wide" onClose={onClose}>
      <form className="inline-form" onSubmit={(ev) => {
        ev.preventDefault();
        const n = name.trim() || suggested;
        edit((p) => { p.presets = [...(p.presets ?? []), { id: newId('preset'), name: n, savedAt: today(), look: lookOf(p) }]; });
        say(`Saved ${n}.`, true);
        setName('');
      }}>
        <input aria-label="Name for a new preset" placeholder={suggested} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn primary"><Icon name="plus" size={16} /> Save the house as it is now</button>
      </form>
      <ul className="presets">
        {entries.map((e) => (
          <li key={e.id} className={on === e.id ? 'on' : ''}>
            <div className="preset-thumbs">
              {shown(project, e.look).map(({ label, id }) => { const o = lookup(id); return o ? <span key={label} title={`${label}: ${o.name}`}><OptionThumb option={o} drawnOnly /></span> : <span key={label} className="none" title={`${label}: what is there now`} />; })}
            </div>
            {renaming === e.id && e.mine
              ? <form className="inline-form" onSubmit={(ev) => { ev.preventDefault(); const n = String(new FormData(ev.currentTarget).get('name')).trim(); if (n) edit((p) => { p.presets = (p.presets ?? []).map((x) => (x.id === e.id ? { ...x, name: n } : x)); }); setRenaming(undefined); }}><input name="name" autoFocus maxLength={80} defaultValue={e.name} aria-label="New name" /><IconButton icon="check" label="Save the name" type="submit" /></form>
              : <strong>{e.name}{on === e.id && <small className="preset-on"> In use</small>}</strong>}
            <p className="meta">{e.note}</p>
            <div className="row">
              <button className="chip" disabled={on === e.id} onClick={() => use(e)}>Use this</button>
              <span className="spacer" />
              {e.mine && <>
                <IconButton icon="sheet" label={`Save the house as it is now over ${e.name}`} onClick={() => { edit((p) => { p.presets = (p.presets ?? []).map((x) => (x.id === e.id ? { ...x, look: lookOf(p), savedAt: today() } : x)); }); say(`${e.name} now has what the house has.`, true); }} />
                <IconButton icon="edit" label={`Rename ${e.name}`} onClick={() => setRenaming(e.id)} />
                <IconButton icon="trash" label={`Delete ${e.name}`} onClick={() => { edit((p) => { p.presets = (p.presets ?? []).filter((x) => x.id !== e.id); }); say(`Deleted ${e.name}.`, true); }} />
              </>}
            </div>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
