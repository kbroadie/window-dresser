import { useEffect, useMemo, useRef, useState } from 'react';
import { categoryIcon } from '../components/icons';
import { Dialog, Icon, IconPicker } from '../components/ui';
import { completeOption, newId } from '../io/schema';
import { FILE } from '../library/address';
import { find, GROUPS, groupsFor, inLibrary, loadLibrary, sourceOf, SOURCES, thumbOf, toOption, wear, type Item, type Kind } from '../library/library';
import { openFile } from '../library/open';
import { CATEGORIES, categoryDef, categoryRank } from '../model/categories';
import { formatHsl, rgbToHsl } from '../model/color';
import { formatIn } from '../model/structure';
import type { Option } from '../model/types';
import { useStore } from '../store';

/** More places with free downloads and no account. */
const MORE = [['Kenney', 'https://kenney.nl/assets/furniture-kit'], ['Quaternius', 'https://quaternius.com'], ['Poly Pizza', 'https://poly.pizza'], ['cgbookcase', 'https://www.cgbookcase.com'], ['ShareTextures', 'https://www.sharetextures.com']];
const PAGE = 60;
const CHOICES = CATEGORIES.filter((c) => inLibrary(c.name)).sort((a, b) => categoryRank(a.name) - categoryRank(b.name)).map((c) => ({ value: c.name, label: c.name, icon: categoryIcon(c.name) }));

const sizeOf = (i: Item) => (i.category ? `${i.size.map(formatIn).join(' x ')}` : `${i.guess ? 'About ' : ''}${formatIn(i.size[0])} repeat`);

/** Free textures and 3D models to try. With an option, they change how that product looks instead of adding one. */
export default function LibraryDialog({ option, category: asked, onClose }: { option?: Option; category?: string; onClose: () => void }) {
  const { edit, say, saveTexture } = useStore.getState();
  const catalog = useStore((s) => s.project.catalog), building = useStore((s) => s.mode !== 'buy');
  const fixed = option?.category ?? (building ? asked : undefined);
  const [category, setCategory] = useState(fixed ?? (asked && inLibrary(asked) ? asked : 'Floor'));
  const [kind, setKind] = useState<Kind | null>(null);
  const [q, setQ] = useState('');
  const [most, setMost] = useState(PAGE);
  const [all, setAll] = useState<Item[]>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => { setError(''); loadLibrary().then(setAll, () => setError("The library didn't load. Check your connection.")); }, [tries]);

  const groups = groupsFor(category), hasModels = !!all?.some((i) => i.category === category);
  const kinds: Kind[] = [...(hasModels ? ['models' as const] : []), ...groups], now = kind && kinds.includes(kind) ? kind : hasModels && groups.length ? 'models' : null;
  const found = useMemo(() => (all ? find(all, category, now, q) : []), [all, category, now, q]);
  const have = useMemo(() => new Set(catalog.map((o) => o.id)), [catalog]);
  const restart = () => setMost(PAGE);

  // More appear as you reach the end.
  const end = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!end.current) return;
    const seen = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setMost((m) => m + PAGE); }, { rootMargin: '400px' });
    seen.observe(end.current);
    return () => seen.disconnect();
  }, [found, most]);

  const take = (make: (o: Option | undefined) => Option) => {
    if (option) {
      edit((p) => { const i = p.catalog.findIndex((o) => o.id === option.id); if (i >= 0) p.catalog[i] = make(p.catalog[i]); });
      say(`${option.name} has a new look.`, true);
      onClose();
      return;
    }
    const o = make(undefined);
    edit((p) => { if (!p.catalog.some((x) => x.id === o.id)) p.catalog.unshift(o); });
    if (building) { useStore.setState({ fresh: o.id }); onClose(); } else say(`Added ${o.name} to ${o.category}.`, true);
  };

  const pick = (item: Item) => {
    const id = toOption(item, category).id;
    if (!option && !building && have.has(id)) { edit((p) => { p.catalog = p.catalog.filter((o) => o.id !== id); }); say(`Took ${item.name} out of the catalog.`, true); return; }
    take((o) => (o ? wear(o, item) : toOption(item, category)));
  };

  const open = async (files: Iterable<File>) => {
    setError(''); setBusy(true);
    for (const f of files) {
      try {
        const got = await openFile(f), id = newId('file');
        if (got.kind === 'model' && categoryDef(category).kind !== 'object') throw new Error(`${got.name} is a 3D model. Pick what it is first, such as Sofa or Decor.`);
        saveTexture(id, got.file);
        take((o) => {
          const base = o ?? completeOption({ id: newId('opt'), category, name: got.name, store: 'My files', price: 0, needsDetails: false, sample: true }), next: Option = { ...base };
          for (const k of ['textureId', 'textureWidthIn', 'textureHeightIn', 'textureMode', 'halfDrop', 'gen', 'look', 'scaleVerified'] as const) delete next[k];
          if (got.kind === 'model') {
            const [w, d, h] = got.size;
            next.look = { model: FILE + id, from: 'a file' };
            if (!next.sizeIn) { next.sizeIn = { w, h }; next.depthIn ??= d; }
          } else Object.assign(next, { textureId: id, textureWidthIn: 48, textureHeightIn: Math.round((48 * got.file.h) / got.file.w * 10) / 10, textureMode: 'seamless', scaleVerified: false, swatch: formatHsl(rgbToHsl(...got.color)) });
          return next;
        });
        if (option || building) break;
      } catch (e) { setError(e instanceof Error && e.message ? e.message : "That file couldn't be read."); }
    }
    setBusy(false);
  };

  return (
    <Dialog title={option ? `A look for ${option.name}` : 'Free library'} size="wide" onClose={onClose}>
      <div className={`library${over ? ' over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }} onDrop={(e) => { e.preventDefault(); setOver(false); void open([...e.dataTransfer.files]); }}>
        {!fixed && <IconPicker label="Use it for" value={category} options={CHOICES} onChange={(c) => { setCategory(c); setKind(null); restart(); }} />}
        <div className="library-bar">
          <input type="search" aria-label={`Search ${category.toLowerCase()}`} placeholder={`Search ${category.toLowerCase()}`} value={q} onChange={(e) => { setQ(e.target.value); restart(); }} />
          <label className="btn open-file" title="Open a GLB model, a picture, or a zip of texture maps you downloaded"><Icon name="folder" size={18} /> {busy ? 'Reading…' : 'Open a file'}<input type="file" className="sr" multiple={!option && !building} accept=".glb,.gltf,.zip,image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void open(f); }} /></label>
        </div>
        {kinds.length > 1 && <div className="choice-row" role="group" aria-label="Kind">
          {kinds.map((k) => <button key={k} type="button" className="chip" aria-pressed={now === k} onClick={() => { setKind(now === k ? null : k); restart(); }}>{k === 'models' ? <><Icon name="cube" size={18} /> 3D models</> : GROUPS[k]}</button>)}
        </div>}
        {error && <p className="error" role="alert">{error} {!all && <button className="link" onClick={() => setTries(tries + 1)}>Try again</button>}</p>}
        {!all && !error && <p className="lead">Opening the library…</p>}
        {all && <p className="sr" role="status">{found.length} found</p>}
        <ul className="library-grid">
          {found.slice(0, most).map((i) => {
            const on = option ? option.look?.page === sourceOf(i).page(i.id.slice(i.id.indexOf('/') + 1), i.page) && (option.look?.thumb === thumbOf(i)) : have.has(toOption(i, category).id);
            return (
              <li key={i.id}>
                <button type="button" aria-pressed={on} onClick={() => pick(i)} title={`${i.name}, from ${sourceOf(i).name}`}>
                  <span className="library-pic"><img src={thumbOf(i)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.hidden = true; }} />{on && <Icon name="check" size={18} />}</span>
                  <strong>{i.name}</strong>
                  <small>{sizeOf(i)}</small>
                  <small>{sourceOf(i).name}</small>
                </button>
              </li>
            );
          })}
        </ul>
        {found.length > most && <button ref={end} className="btn" onClick={() => setMost(most + PAGE)}>Show more</button>}
        {all && !found.length && <p className="lead">{q ? 'Nothing matches. Try another word, or open a file you downloaded.' : 'Nothing for this yet. You can open a file you downloaded.'}</p>}
        <footer className="library-from">
          <p>Everything here is free to use, with no account, thanks to {Object.values(SOURCES).map((s, i, a) => <span key={s.name}>{i ? (i === a.length - 1 ? ' and ' : ', ') : ''}<a href={s.site} target="_blank" rel="noopener noreferrer">{s.name}</a></span>)}.</p>
          <p>Files from anywhere else open too: GLB models, pictures, and zips of texture maps. Free places to look: {MORE.map(([name, site], i) => <span key={name}>{i ? ', ' : ''}<a href={site} target="_blank" rel="noopener noreferrer">{name}</a></span>)}.</p>
        </footer>
      </div>
    </Dialog>
  );
}
