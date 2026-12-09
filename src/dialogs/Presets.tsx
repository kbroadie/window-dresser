import { useMemo, useState } from 'react';
import { Dialog, Icon, IconButton } from '../components/ui';
import { OptionThumb } from '../components/OptionThumb';
import { PRESETS } from '../data/presets';
import { newId, today } from '../io/schema';
import { makeLookup } from '../model/budget';
import { presetOf, wears, withPreset, type Part } from '../model/presets';
import type { Preset } from '../model/types';
import { useStore } from '../store';

/** What a card shows of a preset, as small pictures. */
const SHOWN: Part[] = ['Floor', 'Wall paint', 'Cabinets', 'Countertop', 'Backsplash', 'Sink faucet'];

/** The one used last, so a save after changing it is named after it. */
let lastUsed = '';

interface Entry { id: string; name: string; note: string; picks: Preset['picks']; mine?: Preset }

/** Whole-house presets: ten to start from and the ones you saved. Using one puts it on every room at once. */
export function PresetsDialog({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project);
  const { edit, say } = useStore.getState();
  const lookup = useMemo(() => makeLookup(project.catalog), [project.catalog]);
  const mine = project.presets ?? [];
  const entries: Entry[] = [
    ...mine.map((p) => ({ id: p.id, name: p.name, note: `Saved ${p.savedAt}`, picks: p.picks, mine: p })),
    ...PRESETS.map((p) => ({ id: p.id, name: p.name, note: p.note, picks: p.picks })),
  ];
  const on = entries.find((e) => wears(project, e.picks))?.id;
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState<string>();
  const suggested = lastUsed && !on ? `${lastUsed}, changed` : `My preset ${mine.length + 1}`;

  const use = (e: Entry) => {
    let kept: string[] = [];
    edit((p) => { const done = withPreset(p, e.picks); kept = done.kept; return done.project; });
    lastUsed = e.name;
    say(`The whole house now uses ${e.name}.${kept.length ? ` ${kept.join(', ')} kept ${kept.length > 1 ? 'theirs' : 'its own'}: the new one won't fit.` : ''}`, true);
  };

  return (
    <Dialog title="Presets for the whole house" size="wide" onClose={onClose}>
      <form className="inline-form" onSubmit={(ev) => {
        ev.preventDefault();
        const n = name.trim() || suggested;
        edit((p) => { p.presets = [...(p.presets ?? []), { id: newId('preset'), name: n, savedAt: today(), picks: presetOf(p) }]; });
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
              {SHOWN.map((part) => { const o = lookup(e.picks[part]); return o ? <span key={part} title={`${part}: ${o.name}`}><OptionThumb option={o} drawnOnly /></span> : <span key={part} className="none" title={`${part}: what is there now`} />; })}
            </div>
            {renaming === e.id && e.mine
              ? <form className="inline-form" onSubmit={(ev) => { ev.preventDefault(); const n = String(new FormData(ev.currentTarget).get('name')).trim(); if (n) edit((p) => { p.presets = (p.presets ?? []).map((x) => (x.id === e.id ? { ...x, name: n } : x)); }); setRenaming(undefined); }}><input name="name" autoFocus maxLength={80} defaultValue={e.name} aria-label="New name" /><IconButton icon="check" label="Save the name" type="submit" /></form>
              : <strong>{e.name}{on === e.id && <small className="preset-on"> In use</small>}</strong>}
            <p className="meta">{e.note}</p>
            <div className="row">
              <button className="chip" disabled={on === e.id} onClick={() => use(e)}>Use this</button>
              <span className="spacer" />
              {e.mine && <>
                <IconButton icon="sheet" label={`Save the house as it is now over ${e.name}`} onClick={() => { edit((p) => { p.presets = (p.presets ?? []).map((x) => (x.id === e.id ? { ...x, picks: presetOf(p), savedAt: today() } : x)); }); say(`${e.name} now has what the house has.`, true); }} />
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
