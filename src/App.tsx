import { closestCenter, DndContext, DragOverlay, MouseSensor, pointerWithin, TouchSensor, useSensor, useSensors, type CollisionDetection, type DragEndEvent } from '@dnd-kit/core';
import { useEffect, useState } from 'react';
import { FundsBar } from './components/FundsBar';
import { RoomPanel } from './components/HouseMap';
import { OptionThumb } from './components/OptionThumb';
import { Dialog, IconButton, useMedia } from './components/ui';
import { CombosDialog, ShareDialog, SharedView } from './dialogs/Combos';
import { ImportDialog } from './dialogs/ImportDialog';
import { BudgetDialog, CompareProducts, SettingsDialog } from './dialogs/MoneyDialogs';
import { ProductEditor } from './dialogs/ProductEditor';
import { AddSlotDialog, ApplyDialog, buildSlot, NewRoomDialog } from './dialogs/RoomDialogs';
import { TextureStudio } from './dialogs/TextureStudio';
import { readShareHash, type Shared } from './io/share';
import { accepts } from './model/categories';
import { partLabel, slotsFor } from './model/parts';
import { BuildMode } from './modes/build/BuildMode';
import { PartDetail } from './modes/build/SlotDetail';
import { BuyMode } from './modes/buy/BuyMode';
import { Showroom } from './modes/showroom/Showroom';
import { chooseFor, naturalSlots, useRoom, useStore, type DialogState, type Mode } from './store';

type DropData = { type: 'slot'; roomId: string; slotId: string } | { type: 'room'; roomId: string } | { type: 'set'; setId: string };

const findSlot = (d: DropData) => {
  const room = d.type === 'slot' && useStore.getState().project.rooms.find((r) => r.id === d.roomId);
  return room ? slotsFor(room, d.slotId)[0] : undefined;
};

/** Drop on the smallest thing under the pointer that can take the product. */
const collide: CollisionDetection = (args) => {
  if (!args.pointerCoordinates) return closestCenter(args);
  const product = useStore.getState().project.catalog.find((o) => o.id === args.active.data.current?.optionId);
  const area = (id: string | number) => { const r = args.droppableRects.get(id); return r ? r.width * r.height : Infinity; };
  return pointerWithin(args)
    .filter((c) => {
      const d = args.droppableContainers.find((x) => x.id === c.id)?.data.current as DropData | undefined;
      const slot = d && findSlot(d);
      return d && (d.type !== 'slot' || (slot && product && accepts(slot, product.category)));
    })
    .sort((a, b) => Number(a.id === 'canvas') - Number(b.id === 'canvas') || area(a.id) - area(b.id));
};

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
  const room = s.project.rooms.find((r) => r.id === d.roomId)!;
  if (d.type === 'slot') {
    chooseFor(room.id, slotsFor(room, d.slotId).map((x) => x.id), option);
    s.say(`${partLabel(room, d.slotId)}: ${option.name}`, true);
    return;
  }
  const slots = naturalSlots(room, option.category);
  if (slots.length) {
    chooseFor(room.id, slots.map((x) => x.id), option);
    s.say(`${room.name}, ${slots.length === 4 ? 'all walls' : slots.map((x) => x.label.toLowerCase()).join(', ')}: ${option.name}`, true);
  } else if (option.isNone || ['Floor', 'Ceiling', 'Wall paint'].includes(option.category)) {
    s.say(`${room.name} has nowhere for that.`);
  } else {
    const slot = { ...buildSlot(room, option.category, option.category, s.roomId === room.id && s.view !== 'plan' ? s.view : 'N'), optionId: option.id };
    s.edit((p) => { p.rooms.find((r) => r.id === room.id)!.slots.push(slot); });
    if (s.roomId === room.id) s.selectSlot(slot.id);
    s.say(`Added ${option.name} to ${room.name}.`, true);
  }
}

function SlotSheet({ onClose }: { onClose: () => void }) {
  const room = useRoom();
  const title = partLabel(room, useStore((s) => s.slotId));
  return title ? <Dialog title={title} onClose={onClose}><PartDetail room={room} /></Dialog> : null;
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
    case 'newRoom': return <NewRoomDialog onClose={close} />;
    case 'addSlot': return room ? <AddSlotDialog room={room} onClose={close} /> : null;
    case 'combos': return room ? <CombosDialog room={room} onClose={close} /> : null;
    case 'share': {
      const combo = project.combos.find((c) => c.id === d.roomId);
      const target = combo?.room ?? room;
      return target ? <ShareDialog room={target} name={combo?.name ?? target.name} onClose={close} /> : null;
    }
    case 'budget': return <BudgetDialog onClose={close} />;
    case 'settings': return <SettingsDialog onClose={close} />;
    case 'rooms': return <Dialog title="Rooms" onClose={close}><RoomPanel sheet /></Dialog>;
    case 'slot': return <SlotSheet onClose={close} />;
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
  const { setMode, setTheme, open } = useStore.getState();
  const theme = useStore((s) => s.theme), darkDevice = useMedia('(prefers-color-scheme: dark)');
  const dark = theme ? theme === 'dark' : darkDevice;
  const catalog = useStore((s) => s.project.catalog);
  const [dragId, setDragId] = useState<string | null>(null);
  const [shared, setShared] = useState<Shared | null>(null);
  const [badLink, setBadLink] = useState(false);
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }));

  useEffect(() => {
    const read = () => {
      const s = readShareHash(location.hash);
      if (s === undefined) return;
      setShared(s);
      setBadLink(!s);
    };
    read();
    addEventListener('hashchange', read);
    return () => removeEventListener('hashchange', read);
  }, []);
  useEffect(() => { if (theme) document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest?.('input, textarea');
      if (typing || useStore.getState().dialogs.length || useStore.getState().mode === 'showroom') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) useStore.getState().redo(); else useStore.getState().undo(); }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); useStore.getState().redo(); }
      if (e.key === 'Escape') useStore.getState().selectSlot(null);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  if (!ready) return <p className="loading">Opening your project…</p>;
  const closeShared = () => { setShared(null); setBadLink(false); history.replaceState(null, '', location.pathname + location.search); };
  const dragged = catalog.find((o) => o.id === dragId);
  const tabs: { value: Mode; label: string; hint: string }[] = [{ value: 'buy', label: 'Buy', hint: 'Catalog' }, { value: 'build', label: 'Build', hint: 'Rooms' }, { value: 'showroom', label: 'Showroom', hint: 'Look around' }];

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
            {tabs.map((t) => <button key={t.value} aria-current={mode === t.value ? 'page' : undefined} onClick={() => setMode(t.value)}>{t.label}<small>{t.hint}</small></button>)}
          </nav>
          <span className="icons">
            <IconButton icon={dark ? 'sun' : 'moon'} label={dark ? 'Light mode' : 'Dark mode'} size={20} className="on-dark" onClick={() => setTheme(dark ? 'light' : 'dark')} />
            <IconButton icon="settings" label="Settings and backup" size={20} className="on-dark" onClick={() => open({ kind: 'settings' })} />
          </span>
        </header>
        {saveError && <p className="save-error" role="alert">{saveError}</p>}
        {mode === 'buy' ? <BuyMode /> : mode === 'build' ? <BuildMode /> : <Showroom />}
        {mode === 'buy' && <FundsBar />}
      </div>
      <Toast />
      <DragOverlay dropAnimation={null}>{dragged && <div className="drag-ghost"><OptionThumb option={dragged} /><span>{dragged.name}</span></div>}</DragOverlay>
      {dialogs.map((d, i) => <OpenDialog key={`${i}-${d.kind}-${'id' in d ? d.id : ''}`} d={d} />)}
      {shared && <SharedView shared={shared} onClose={closeShared} />}
      {badLink && <Dialog title="This link didn't work" onClose={closeShared}><p>Part of the link is missing, which can happen when it's cut off in a message. Ask for it to be sent again.</p></Dialog>}
    </DndContext>
  );
}
