import { closestCenter, DndContext, DragOverlay, MouseSensor, pointerWithin, TouchSensor, useSensor, useSensors, type CollisionDetection, type DragEndEvent } from '@dnd-kit/core';
import { lazy, Suspense, useEffect, useState } from 'react';
import { FundsBar } from './components/FundsBar';
import { RoomPanel } from './components/HouseMap';
import { OptionThumb } from './components/OptionThumb';
import { Dialog, IconButton, useMedia } from './components/ui';
import { ImportDialog } from './dialogs/ImportDialog';
import { KeysDialog, LooksDialog, ShareDialog } from './dialogs/Looks';
import { BudgetDialog, CompareProducts, SettingsDialog } from './dialogs/MoneyDialogs';
import { ProductEditor } from './dialogs/ProductEditor';
import { ApplyDialog, RoomDialog } from './dialogs/RoomDialogs';
import { TextureStudio } from './dialogs/TextureStudio';
import { newId } from './io/schema';
import { readShareHash } from './io/share';
import { putInRoom } from './model/apply';
import { BuyMode } from './modes/buy/BuyMode';
import { useStore, type DialogState, type Mode } from './store';

/** The 3D view is most of the app's size, so Buy opens without it. */
const Stage = lazy(() => import('./modes/build/Stage'));
const LibraryDialog = lazy(() => import('./dialogs/LibraryDialog'));

type DropData = { type: 'room'; roomId: string } | { type: 'set'; setId: string };

const collide: CollisionDetection = (args) => (args.pointerCoordinates ? pointerWithin(args) : closestCenter(args));

function onDrop(e: DragEndEvent) {
  const s = useStore.getState();
  const option = s.project.catalog.find((o) => o.id === e.active.data.current?.optionId);
  const d = e.over?.data.current as DropData | undefined;
  if (!option || !d) return;
  if (d.type === 'set') {
    s.edit((p) => { const o = p.catalog.find((x) => x.id === option.id)!; o.setIds = [...new Set([...(o.setIds ?? []), d.setId])]; });
    s.say(`Added to ${s.project.sets.find((x) => x.id === d.setId)?.name}.`, true);
    return;
  }
  const room = s.project.rooms.find((r) => r.id === d.roomId)!, done = putInRoom(s.project, option, room.id, newId('t'));
  if (!done) { s.say(`${room.name} has nowhere for that.`); return; }
  s.edit(() => done.project);
  s.say(done.on === 'added' ? `Added ${option.name} to ${room.name}.` : `${room.name}, ${done.on}: ${option.name}`, true);
}

function OpenDialog({ d }: { d: DialogState }) {
  const { project, close } = useStore();
  const room = 'roomId' in d ? project.rooms.find((r) => r.id === d.roomId) : undefined;
  const option = 'id' in d && d.id ? project.catalog.find((o) => o.id === d.id) : undefined;
  switch (d.kind) {
    case 'edit': return d.id && !option ? null : <ProductEditor option={option} category={d.category} onClose={close} />;
    case 'texture': return option ? <TextureStudio option={option} onClose={close} /> : null;
    case 'apply': return option ? <ApplyDialog option={option} onClose={close} /> : null;
    case 'library': return <Suspense><LibraryDialog option={option} category={d.category} onClose={close} /></Suspense>;
    case 'import': return <ImportDialog onClose={close} />;
    case 'compareProducts': return <CompareProducts onClose={close} />;
    case 'looks': return room ? <LooksDialog room={room} onClose={close} /> : null;
    case 'room': return room ? <RoomDialog room={room} onClose={close} /> : null;
    case 'share': return <ShareDialog onClose={close} />;
    case 'keys': return <KeysDialog onClose={close} />;
    case 'budget': return <BudgetDialog onClose={close} />;
    case 'settings': return <SettingsDialog onClose={close} />;
    case 'rooms': return <Dialog title="Rooms" onClose={close}><RoomPanel sheet /></Dialog>;
  }
}

function Toast() {
  const toast = useStore((s) => s.toast);
  const undo = useStore((s) => s.undo);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => useStore.setState({ toast: null }), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  return <div className="toast-area" role="status">{toast && <div className="toast" key={toast.key}><span>{toast.text}</span>{toast.undo && <button onClick={undo}>Undo</button>}</div>}</div>;
}

const TABS: { value: Mode; label: string; hint: string }[] = [{ value: 'buy', label: 'Buy', hint: 'Catalog' }, { value: 'build', label: 'Build', hint: 'Your house' }, { value: 'showroom', label: 'Show', hint: 'Look around' }];

export function App() {
  const { ready, mode, dialogs, saveError, shared } = useStore();
  const { setMode, setTheme, open } = useStore.getState();
  const theme = useStore((s) => s.theme), darkDevice = useMedia('(prefers-color-scheme: dark)');
  const dark = theme ? theme === 'dark' : darkDevice;
  const catalog = useStore((s) => s.project.catalog);
  const [dragId, setDragId] = useState<string | null>(null);
  const [badLink, setBadLink] = useState<'old' | 'broken' | null>(null);
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }));

  useEffect(() => {
    if (!ready) return;
    const read = () => {
      const s = readShareHash(location.hash, useStore.getState().project);
      if (s === undefined) return;
      if (s && s !== 'old') { useStore.setState({ shared: s, dialogs: [] }); setMode('showroom'); } else setBadLink(s ?? 'broken');
    };
    read();
    addEventListener('hashchange', read);
    return () => removeEventListener('hashchange', read);
  }, [ready, setMode]);
  useEffect(() => { if (theme) document.documentElement.dataset.theme = theme; else delete document.documentElement.dataset.theme; }, [theme]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const s = useStore.getState(), k = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || (k !== 'z' && k !== 'y') || (e.target as HTMLElement).closest?.('input, textarea') || s.dialogs.length || s.mode === 'showroom' || s.shared) return;
      e.preventDefault();
      if (k === 'y' || e.shiftKey) s.redo(); else s.undo();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  useEffect(() => {
    // B opens the catalog and goes back to where you were, like a buy menu.
    let from: Mode = 'build';
    const key = (e: KeyboardEvent) => {
      const s = useStore.getState();
      if (e.code !== 'KeyB' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || s.dialogs.length || s.shared || (e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) return;
      if (s.mode === 'buy') s.setMode(from); else { from = s.mode; s.setMode('buy'); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  if (!ready) return <p className="loading">Opening your project…</p>;
  const dragged = catalog.find((o) => o.id === dragId);

  return (
    <DndContext
      sensors={sensors} collisionDetection={collide}
      onDragStart={(e) => setDragId(String(e.active.data.current?.optionId))}
      onDragCancel={() => setDragId(null)}
      onDragEnd={(e) => { setDragId(null); onDrop(e); }}
    >
      <div className={`app${dragId ? ' is-dragging' : ''}`}>
        <header className="top">
          <span className="brand"><img src="./icon.svg" alt="" width={32} height={32} /><span>Window Dresser</span></span>
          <nav className="modes" aria-label="Mode">
            {TABS.map((t) => <button key={t.value} aria-current={mode === t.value ? 'page' : undefined} disabled={!!shared && t.value !== 'showroom'} onClick={() => setMode(t.value)}>{t.label}<small>{t.hint}</small></button>)}
          </nav>
          <span className="icons">
            <IconButton icon={dark ? 'sun' : 'moon'} label={dark ? 'Light mode' : 'Dark mode'} size={20} className="on-dark" onClick={() => setTheme(dark ? 'light' : 'dark')} />
            <IconButton icon="settings" label="Settings and backup" size={20} className="on-dark" onClick={() => open({ kind: 'settings' })} />
          </span>
        </header>
        {saveError && <p className="save-error" role="alert">{saveError}</p>}
        {mode === 'buy' ? <BuyMode /> : <Suspense fallback={<main className="world"><p className="loading">Opening the house…</p></main>}><Stage /></Suspense>}
        {mode === 'buy' && <FundsBar />}
      </div>
      <Toast />
      <DragOverlay dropAnimation={null}>{dragged && <div className="drag-ghost"><OptionThumb option={dragged} /><span>{dragged.name}</span></div>}</DragOverlay>
      {dialogs.map((d, i) => <OpenDialog key={`${i}-${d.kind}-${'id' in d ? d.id : ''}`} d={d} />)}
      {badLink && <Dialog title="This link didn't work" onClose={() => { setBadLink(null); history.replaceState(null, '', location.pathname + location.search); }}>
        <p>{badLink === 'old' ? 'It was made with an older version of Window Dresser, before the house was in 3D. Ask for a new one.' : "Part of the link is missing, which can happen when it's cut off in a message. Ask for it to be sent again."}</p>
      </Dialog>}
    </DndContext>
  );
}
