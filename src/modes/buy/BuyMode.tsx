import { useDroppable } from '@dnd-kit/core';
import { useMemo, useState } from 'react';
import { RoomPanel } from '../../components/HouseMap';
import { OptionThumb } from '../../components/OptionThumb';
import { Draggable, priceText, sizeText } from '../../components/ProductCard';
import { Icon, IconButton, useNarrow } from '../../components/ui';
import { newId } from '../../io/schema';
import { CATEGORIES, categoryRank, isCovering } from '../../model/categories';
import type { Option, ProductSet, Status } from '../../model/types';
import { useStore } from '../../store';

export const STATUSES: { value: Status; label: string }[] = [
  { value: 'considering', label: 'Considering' }, { value: 'chosen', label: 'Chosen' },
  { value: 'ordered', label: 'Ordered' }, { value: 'installed', label: 'Installed' },
];

function Card({ option, rooms, setId }: { option: Option; rooms: string[]; setId: string }) {
  const { open, edit, toggleCompare } = useStore.getState();
  const comparing = useStore((s) => s.compareIds.includes(option.id));
  const patch = (f: (o: Option) => void) => edit((p) => f(p.catalog.find((o) => o.id === option.id)!));
  const photoScale = option.textureId && !option.scaleVerified;
  return (
    <Draggable option={option} where="card" className="card">
      <button className="card-open" onClick={() => open({ kind: 'edit', id: option.id })} aria-label={`Edit ${option.name}`}>
        <OptionThumb option={option} />
      </button>
      <div className="card-body">
        <div className="card-top"><span className="price">{priceText(option)}</span><span className="meta">{option.category}</span></div>
        <h3>{option.name}</h3>
        <p className="meta">{[option.store, option.model, sizeText(option)].filter(Boolean).join(' · ')}</p>
        {(option.needsDetails || photoScale || rooms.length > 0) && (
          <p className="tags">
            {option.needsDetails && <span className="tag warn">Needs details</span>}
            {photoScale && <span className="tag warn">Scale unverified</span>}
            {rooms.length > 0 && <span className="tag">{rooms.length > 2 ? `In ${rooms.length} rooms` : rooms.join(', ')}</span>}
          </p>
        )}
      </div>
      <div className="card-actions">
        <label className="select-mini"><span className="sr">Status of {option.name}</span>
          <select value={option.status} onChange={(e) => { const v = e.target.value as Status; patch((o) => { o.status = v; }); }}>{STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>
        </label>
        <span className="spacer" />
        {setId && <IconButton icon="minus" label={`Take ${option.name} out of this set`} onClick={() => patch((o) => { o.setIds = o.setIds?.filter((x) => x !== setId); })} />}
        <IconButton icon="rooms" label={`Use ${option.name} in rooms`} onClick={() => open({ kind: 'apply', id: option.id })} />
        {(isCovering(option.category) || option.gen) && !option.isNone && <IconButton icon="texture" label={`Make a texture for ${option.name}`} onClick={() => open({ kind: 'texture', id: option.id })} />}
        <IconButton icon="compare" label={`Compare ${option.name}`} pressed={comparing} onClick={() => toggleCompare(option.id)} />
        {option.url && <a className="icon-btn" href={option.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${option.name} at ${option.store}`} title={`Open at ${option.store}`}><Icon name="link" size={18} /></a>}
      </div>
    </Draggable>
  );
}

function SetRow({ set, count, active, onPick }: { set: ProductSet; count: number; active: boolean; onPick: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: `set:${set.id}`, data: { type: 'set', setId: set.id } });
  const { edit, say } = useStore.getState();
  return (
    <li ref={setNodeRef} className="set-row">
      <button className={`room-row${isOver ? ' over' : ''}`} aria-pressed={active} onClick={onPick}><span>{set.name}</span><span className="count">{count}</span></button>
      <IconButton icon="trash" size={16} label={`Delete the set ${set.name}`} onClick={() => {
        edit((p) => { p.sets = p.sets.filter((s) => s.id !== set.id); p.catalog.forEach((o) => { o.setIds = o.setIds?.filter((x) => x !== set.id); }); });
        if (active) onPick();
        say(`Deleted the set ${set.name}. Its products are still in the catalog.`, true);
      }} />
    </li>
  );
}

export function BuyMode() {
  const { catalog, rooms, sets } = useStore((s) => s.project);
  const compareIds = useStore((s) => s.compareIds);
  const { open, edit } = useStore.getState();
  const narrow = useNarrow();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [store, setStore] = useState('');
  const [status, setStatus] = useState('');
  const [setId, setSetId] = useState('');
  const [sort, setSort] = useState<'category' | 'low' | 'high' | 'details'>('category');
  const [newSet, setNewSet] = useState('');

  const usedIn = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const r of rooms) for (const s of r.slots) if (s.optionId) m.set(s.optionId, (m.get(s.optionId) ?? new Set()).add(r.name));
    return m;
  }, [rooms]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = catalog.filter((o) => {
    const hay = [o.name, o.brand, o.model, o.store, o.category, o.notes, ...(o.tags ?? [])].join(' ').toLowerCase();
    return (!category || o.category === category) && (!store || o.store === store) && (!status || o.status === status) && (!setId || o.setIds?.includes(setId)) && words.every((w) => hay.includes(w));
  }).sort((a, b) => (sort === 'low' ? a.price - b.price : sort === 'high' ? b.price - a.price : sort === 'details' ? Number(!a.needsDetails) - Number(!b.needsDetails) : 0) || categoryRank(a.category) - categoryRank(b.category));
  const count = (c: string) => catalog.filter((o) => o.category === c).length;
  const present = [...new Set(catalog.map((o) => o.category))].sort((a, b) => categoryRank(a) - categoryRank(b));
  const empty = CATEGORIES.map((c) => c.name).filter((c) => !present.includes(c));
  const filtering = q || category || store || status || setId;

  const filters = (
    <>
      <div className="filter-row">
        <label className="field"><span className="field-label">Store</span><select value={store} onChange={(e) => setStore(e.target.value)}><option value="">All</option>{[...new Set(catalog.map((o) => o.store))].sort().map((s) => <option key={s}>{s}</option>)}</select></label>
        <label className="field"><span className="field-label">Status</span><select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All</option>{STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></label>
      </div>
      <h2>Sets</h2>
      <ul className="room-list">
        {sets.map((s) => <SetRow key={s.id} set={s} count={catalog.filter((o) => o.setIds?.includes(s.id)).length} active={setId === s.id} onPick={() => setSetId(setId === s.id ? '' : s.id)} />)}
      </ul>
      <form className="inline-form" onSubmit={(e) => { e.preventDefault(); const name = newSet.trim(); if (name) { edit((p) => { p.sets.push({ id: newId('set'), name }); }); setNewSet(''); } }}>
        <input aria-label="New set name" placeholder="New set" value={newSet} onChange={(e) => setNewSet(e.target.value)} />
        <IconButton icon="plus" label="Add this set" type="submit" disabled={!newSet.trim()} />
      </form>
    </>
  );

  return (
    <main className="buy">
      <aside className="left">
        {narrow ? (
          <>
            <label className="field"><span className="field-label">Category</span><select value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All ({catalog.length})</option>{present.map((c) => <option key={c} value={c}>{c} ({count(c)})</option>)}</select></label>
            <details><summary className="btn">Filters and sets</summary>{filters}</details>
          </>
        ) : (
          <>
            <h2>Categories</h2>
            <ul className="room-list">
              <li><button className="room-row" aria-pressed={!category} onClick={() => setCategory('')}><span>Everything</span><span className="count">{catalog.length}</span></button></li>
              {present.map((c) => <li key={c}><button className="room-row" aria-pressed={category === c} onClick={() => setCategory(c)}><span>{c}</span><span className="count">{count(c)}</span></button></li>)}
            </ul>
            <details><summary>{empty.length} empty categories</summary><ul className="room-list">{empty.map((c) => <li key={c}><button className="room-row" onClick={() => open({ kind: 'edit', id: null, category: c })}><span>{c}</span><Icon name="plus" size={14} /></button></li>)}</ul></details>
            {filters}
          </>
        )}
      </aside>
      <section className="shelf" aria-label="Products">
        <div className="toolbar">
          <input type="search" placeholder="Search products" aria-label="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
          <label className="select-mini"><span className="sr">Sort by</span><select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="category">By category</option><option value="low">Lowest price</option><option value="high">Highest price</option><option value="details">Needs details first</option></select></label>
          <span className="spacer" />
          {compareIds.length > 0 && <button className="btn" disabled={compareIds.length < 2} onClick={() => open({ kind: 'compareProducts' })}><Icon name="compare" size={18} /> Compare {compareIds.length}</button>}
          <button className="btn" onClick={() => open({ kind: 'import' })}><Icon name="import" size={18} /> Import</button>
          <button className="btn primary" onClick={() => open({ kind: 'edit', id: null, category: category || undefined })}><Icon name="plus" size={16} /> Add</button>
        </div>
        <div className="cards">{shown.map((o) => <Card key={o.id} option={o} rooms={[...(usedIn.get(o.id) ?? [])]} setId={setId} />)}</div>
        {!shown.length && (
          <div className="empty">
            <p>{setId && !q && !category ? 'This set is empty. Drag products onto its name to add them.' : filtering ? 'No products match.' : 'Your catalog is empty. Import a list of links to get started.'}</p>
            {filtering && <button className="btn" onClick={() => { setQ(''); setCategory(''); setStore(''); setStatus(''); setSetId(''); }}>Show everything</button>}
          </div>
        )}
      </section>
      {!narrow && <aside className="right"><RoomPanel hint="Drop a product on a room to use it there." /></aside>}
    </main>
  );
}
