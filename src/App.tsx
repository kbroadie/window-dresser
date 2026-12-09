import { closestCenter, DndContext, DragOverlay, MouseSensor, pointerWithin, TouchSensor, useSensor, useSensors, type CollisionDetection, type DragEndEvent } from '@dnd-kit/core';
import { fullScreen } from './fullscreen';
import { Loading } from './components/Loading';
import { lazy, Suspense, useEffect, useState } from 'react';
import { FundsBar } from './components/FundsBar';
import { RoomPanel } from './components/HouseMap';
import { OptionThumb } from './components/OptionThumb';
import { Dialog, IconButton } from './components/ui';
import { ImportDialog } from './dialogs/ImportDialog';
import { OptionsDialog } from './dialogs/Options';
import { PaintMixer } from './dialogs/PaintMixer';
import { MeasuredDialog } from './dialogs/Measured';
import { LooksDialog, ShareDialog } from './dialogs/Looks';
import { PresetsDialog } from './dialogs/Presets';
import { BudgetDialog, CompareProducts } from './dialogs/MoneyDialogs';
import { ProductEditor } from './dialogs/ProductEditor';
import { ApplyDialog, RoomDialog } from './dialogs/RoomDialogs';
import { TextureStudio } from './dialogs/TextureStudio';
import { newId } from './io/schema';
import { readShareHash } from './io/share';
import { putInRoom } from './model/apply';
import { BuyMode } from './modes/buy/BuyMode';
import { EDITING } from './config';
import { useStore, type DialogState, type Mode } from './store';

/** The 3D view is most of the app's size, so Buy opens without it. */
const Stage = lazy(() => import('./modes/build/Stage'));
const Docs = lazy(() => import('./modes/docs/Docs'));
const Rooms = lazy(() => import('./modes/rooms/Rooms'));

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
    case 'import': return <ImportDialog onClose={close} />;
    case 'compareProducts': return <CompareProducts onClose={close} />;
    case 'looks': return room ? <LooksDialog room={room} onClose={close} /> : null;
    case 'presets': return <PresetsDialog onClose={close} />;
    case 'room': return room ? <RoomDialog room={room} onClose={close} /> : null;
    case 'share': return <ShareDialog onClose={close} />;
    case 'budget': return <BudgetDialog onClose={close} />;
    case 'options': return <OptionsDialog tab={d.tab} onClose={close} />;
    case 'mixer': return <PaintMixer onClose={close} />;
    case 'measured': return <MeasuredDialog onClose={close} />;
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

export function App() {
  const { ready, mode, dialogs, saveError } = useStore();
  const { setMode, open } = useStore.getState();
  const theme = useStore((s) => s.theme);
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
      if (!(e.ctrlKey || e.metaKey) || (k !== 'z' && k !== 'y') || (e.target as HTMLElement).closest?.('input, textarea') || s.dialogs.length || s.shared) return;
      e.preventDefault();
      if (k === 'y' || e.shiftKey) s.redo(); else s.undo();
    };
    // Alt + Enter goes in and out of full screen, anywhere in the app.
    const whole = (e: KeyboardEvent) => { if (e.altKey && e.code === 'Enter' && !e.repeat && document.fullscreenEnabled) { e.preventDefault(); e.stopPropagation(); void fullScreen(!document.fullscreenElement); } };
    addEventListener('keydown', whole, true);
    addEventListener('keydown', key);
    return () => { removeEventListener('keydown', key); removeEventListener('keydown', whole, true); };
  }, []);

  useEffect(() => {
    // Away from the house, Esc still brings up the menu when nothing else is open.
    const key = (e: KeyboardEvent) => {
      const s = useStore.getState();
      if (e.code !== 'Escape' || s.dialogs.length || s.mode === 'build' || s.mode === 'showroom' || (e.target as HTMLElement).closest?.('input, textarea')) return;
      e.preventDefault(); s.open({ kind: 'options' });
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  useEffect(() => {
    // B opens the catalog and goes back to where you were, like a buy menu.
    let from: Mode = 'build';
    const key = (e: KeyboardEvent) => {
      const s = useStore.getState();
      if (!EDITING || e.code !== 'KeyB' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || s.dialogs.length || s.shared || (e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) return;
      if (s.mode === 'buy') s.setMode(from); else { from = s.mode; s.setMode('buy'); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  if (!ready) return <Loading title="Opening your project…" steps={[{ text: 'Reading your project from this device', done: false }]} />;
  const dragged = catalog.find((o) => o.id === dragId);

  return (
    <DndContext
      sensors={sensors} collisionDetection={collide}
      onDragStart={(e) => setDragId(String(e.active.data.current?.optionId))}
      onDragCancel={() => setDragId(null)}
      onDragEnd={(e) => { setDragId(null); onDrop(e); }}
    >
      <div className={`app${dragId ? ' is-dragging' : ''}`}>
        {saveError && <p className="save-error" role="alert">{saveError}</p>}
        {mode === 'buy' ? <BuyMode /> : mode === 'rooms' ? <Suspense fallback={<main className="world"><Loading steps={[{ text: 'Loading the 3D view', done: false }]} /></main>}><Rooms /></Suspense> : mode === 'docs' ? <Suspense fallback={<p className="loading">Drawing the sheets…</p>}><Docs /></Suspense> : <Suspense fallback={<main className="world"><Loading steps={[{ text: 'Loading the 3D view', done: false }]} /></main>}><Stage /></Suspense>}
        {mode !== 'build' && mode !== 'showroom' && mode !== 'rooms' && <IconButton className="hud menu-button" size={22} icon="menu" label="Options (Esc)" onClick={() => open({ kind: 'options' })} />}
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
