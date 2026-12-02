import { useDroppable } from '@dnd-kit/core';
import { useMemo, useState } from 'react';
import { RoomPanel } from '../../components/HouseMap';
import { categoryIcon, STATUSES } from '../../components/icons';
import { OptionThumb } from '../../components/OptionThumb';
import { Draggable, priceText, sizeText } from '../../components/ProductCard';
import { Icon, IconButton, Segmented, useMedia, type Choice } from '../../components/ui';
import { newId } from '../../io/schema';
import { usedIn } from '../../model/apply';
import { categoryRank } from '../../model/categories';
import type { Option, ProductSet, Status } from '../../model/types';
import { useStore } from '../../store';

function Card({ option, rooms, setId }: { option: Option; rooms: string[]; setId: string }) {
  const { open, edit, toggleCompare } = useStore.getState();
  const comparing = useStore((s) => s.compareIds.includes(option.id));
  const patch = (f: (o: Option) => void) => edit((p) => f(p.catalog.find((o) => o.id === option.id)!));
  const at = STATUSES.findIndex((s) => s.value === option.status), status = STATUSES[at], next = STATUSES[(at + 1) % STATUSES.length];
  const todo = [option.needsDetails && 'Needs details', (option.textureId ? !option.scaleVerified : !!option.look?.maps && option.scaleVerified === false) && 'Texture size not confirmed'].filter(Boolean).join('. ');
  return (
    <Draggable option={option} where="card" className="card">
      <button className="card-open" onClick={() => open({ kind: 'edit', id: option.id })} aria-label={`Edit ${option.name}${todo ? `. ${todo}` : ''}`} title={[option.name, option.model, option.notes].filter(Boolean).join('\n')}>
        <OptionThumb option={option} />
        <span className="card-kind" title={option.category}><Icon name={categoryIcon(option.category)} size={16} /></span>
        {todo && <span className="card-todo" title={todo}><Icon name="warn" size={16} /></span>}
        <span className="card-name">{option.name}</span>
        <span className="card-line"><span className="price">{priceText(option)}</span></span>
        <span className="card-line meta">{[option.store, sizeText(option)].filter(Boolean).join(' · ')}</span>
      </button>
      <div className="card-actions">
        <IconButton icon={status.icon} className={`status ${option.status}`} label={`${status.label}. Change to ${next.label.toLowerCase()}`} onClick={() => patch((o) => { o.status = next.value; })} />
        <IconButton icon="rooms" pressed={rooms.length > 0} label={rooms.length ? `In ${rooms.join(', ')}. Change rooms` : 'Use in rooms'} onClick={() => open({ kind: 'apply', id: option.id })} />
        <IconButton icon="compare" label={comparing ? 'Stop comparing' : 'Compare'} pressed={comparing} onClick={() => toggleCompare(option.id)} />
        {setId && <IconButton icon="minus" label="Take out of this set" onClick={() => patch((o) => { o.setIds = o.setIds?.filter((x) => x !== setId); })} />}
        {option.url && <a className="icon-btn" href={option.url} target="_blank" rel="noopener noreferrer" aria-label={`Open at ${option.store}`} title={`Open at ${option.store}`}><Icon name="link" size={18} /></a>}
      </div>
    </Draggable>
  );
}

function SetChip({ set, count, active, onPick }: { set: ProductSet; count: number; active: boolean; onPick: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: `set:${set.id}`, data: { type: 'set', setId: set.id } });
  const { edit, say } = useStore.getState();
  return (
    <li ref={setNodeRef} className="set">
      <button className={`chip${isOver ? ' over' : ''}`} aria-pressed={active} onClick={onPick}>{set.name} <span className="count">{count}</span></button>
      {active && <IconButton icon="trash" size={16} label={`Delete the set ${set.name}`} onClick={() => {
        edit((p) => { p.sets = p.sets.filter((s) => s.id !== set.id); p.catalog.forEach((o) => { o.setIds = o.setIds?.filter((x) => x !== set.id); }); });
        onPick();
        say(`Deleted the set ${set.name}. Its products are still in the catalog.`, true);
      }} />}
    </li>
  );
}

/** Two letters for a store, such as HD for Home Depot. */
const initials = (store: string) => (store.match(/\b[A-Za-z0-9]/g) ?? [store[0] ?? '?']).slice(0, 2).join('').toUpperCase();

type Sort = 'category' | 'low' | 'high' | 'details';
const SORTS: Choice<Sort>[] = [
  { value: 'category', label: 'Sort by category', icon: 'sort' }, { value: 'low', label: 'Lowest price first', icon: 'sortLow' },
  { value: 'high', label: 'Highest price first', icon: 'sortHigh' }, { value: 'details', label: 'Needs details first', icon: 'warn' },
];

export function BuyMode() {
  const { catalog, sets } = useStore((s) => s.project);
  const compareIds = useStore((s) => s.compareIds);
  const { open, edit } = useStore.getState();
  const noSidebar = useMedia('(max-width: 1000px)');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [store, setStore] = useState('');
  const [status, setStatus] = useState<Status | ''>('');
  const [setId, setSetId] = useState('');
  const [sort, setSort] = useState<Sort>('category');
  const [newSet, setNewSet] = useState('');
  const [showSets, setShowSets] = useState(sets.length > 0);

  const project = useStore((s) => s.project);
  const rooms = useMemo(() => {
    const names = new Map(project.rooms.map((r) => [r.id, r.name]));
    return new Map([...usedIn(project)].map(([id, set]) => [id, [...set].map((r) => names.get(r) ?? '')]));
  }, [project]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = catalog.filter((o) => {
    const hay = [o.name, o.brand, o.model, o.store, o.category, o.notes, ...(o.tags ?? [])].join(' ').toLowerCase();
    return (!category || o.category === category) && (!store || o.store === store) && (!status || o.status === status) && (!setId || o.setIds?.includes(setId)) && words.every((w) => hay.includes(w));
  }).sort((a, b) => (sort === 'low' ? a.price - b.price : sort === 'high' ? b.price - a.price : sort === 'details' ? Number(!a.needsDetails) - Number(!b.needsDetails) : 0) || categoryRank(a.category) - categoryRank(b.category));
  const count = (c: string) => catalog.filter((o) => o.category === c).length;
  const present = [...new Set(catalog.map((o) => o.category))].sort((a, b) => categoryRank(a) - categoryRank(b));
  const stores = [...new Set(catalog.map((o) => o.store))].sort();
  const filtering = q || category || store || status || setId;

  return (
    <main className="buy">
      <nav className="rail" aria-label="Categories">
        <IconButton icon="all" size={20} label={`Everything (${catalog.length})`} pressed={!category} onClick={() => setCategory('')} />
        {present.map((c) => <IconButton key={c} icon={categoryIcon(c)} size={20} label={`${c} (${count(c)})`} pressed={category === c} onClick={() => setCategory(category === c ? '' : c)} />)}
      </nav>
      <section className="shelf" aria-label="Products">
        <div className="toolbar">
          <input type="search" placeholder={category ? `Search ${category.toLowerCase()}` : 'Search'} aria-label="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="filters">
          <Segmented<Status> label="Only show" value={status} options={STATUSES.map((s) => ({ ...s, tip: `Only ${s.label.toLowerCase()}` }))} onChange={(v) => setStatus(status === v ? '' : v)} />
          {stores.length > 1 && <Segmented<string> label="Store" value={store} options={stores.map((s) => ({ value: s, label: initials(s), tip: `Only ${s}` }))} onChange={(v) => setStore(store === v ? '' : v)} />}
          <Segmented<Sort> label="Sort" value={sort} options={SORTS} onChange={setSort} />
          <IconButton icon="folder" label="Sets" size={20} pressed={showSets} onClick={() => { setShowSets(!showSets); setSetId(''); }} />
          </div>
          <span className="spacer" />
          {compareIds.length > 0 && <button className="btn" disabled={compareIds.length < 2} title="Compare the products you picked" onClick={() => open({ kind: 'compareProducts' })}><Icon name="compare" size={18} /> {compareIds.length}</button>}
          <IconButton icon="library" label="Free library of textures and 3D models" size={20} onClick={() => open({ kind: 'library', category: category || undefined })} />
          <IconButton icon="import" label="Import products" size={20} onClick={() => open({ kind: 'import' })} />
          <button className="btn primary" onClick={() => open({ kind: 'edit', id: null, category: category || undefined })}><Icon name="plus" size={16} /> Add</button>
        </div>
        {showSets && (
          <ul className="sets" aria-label="Sets">
            {sets.map((s) => <SetChip key={s.id} set={s} count={catalog.filter((o) => o.setIds?.includes(s.id)).length} active={setId === s.id} onPick={() => setSetId(setId === s.id ? '' : s.id)} />)}
            <li>
              <form className="inline-form" onSubmit={(e) => { e.preventDefault(); const name = newSet.trim(); if (name) { edit((p) => { p.sets.push({ id: newId('set'), name }); }); setNewSet(''); } }}>
                <input aria-label="New set name" placeholder="New set" value={newSet} onChange={(e) => setNewSet(e.target.value)} />
                <IconButton icon="plus" label="Add this set" type="submit" disabled={!newSet.trim()} />
              </form>
            </li>
          </ul>
        )}
        <div className="cards">{shown.map((o) => <Card key={o.id} option={o} rooms={rooms.get(o.id) ?? []} setId={setId} />)}</div>
        {!shown.length && (
          <div className="empty">
            <p>{setId && !q && !category ? 'This set is empty. Drag products onto its name to add them.' : filtering ? 'No products match.' : 'Your catalog is empty. Import a list of links to get started.'}</p>
            {filtering && <button className="btn" onClick={() => { setQ(''); setCategory(''); setStore(''); setStatus(''); setSetId(''); }}>Show everything</button>}
          </div>
        )}
      </section>
      {!noSidebar && <aside className="right"><RoomPanel /></aside>}
    </main>
  );
}
