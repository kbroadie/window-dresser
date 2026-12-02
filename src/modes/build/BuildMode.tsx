import { useDndContext, useDroppable } from '@dnd-kit/core';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { RoomPanel } from '../../components/HouseMap';
import { OptionThumb } from '../../components/OptionThumb';
import { priceText, TrayCard } from '../../components/ProductCard';
import { download, Icon, IconButton, Segmented, useMedia, useNarrow } from '../../components/ui';
import { wallName } from '../../data/rooms';
import { dragInPlan, moveOnWall, turnTo } from '../../model/arrange';
import { isDecided, makeLookup } from '../../model/budget';
import { accepts, categoryRank } from '../../model/categories';
import { fitIssues } from '../../model/fit';
import { formatIn, openFloorSqFt } from '../../model/geometry';
import type { ObjectSlot, Room, Slot } from '../../model/types';
import { SIDES } from '../../model/types';
import { RENDERERS } from '../../render';
import { chooseFor, useRoom, useStore, type View } from '../../store';
import { HouseInspector, houseExtent, HousePlan } from './HouseView';
import { ObjectBar, placing } from './ObjectBar';
import { SlotDetail } from './SlotDetail';

const PX_PER_IN = 5;

/** Which view is on the drawing: plan, or one of the walls. */
const VIEWS = [{ value: 'plan' as View, label: 'Floor plan', icon: 'plan' as const }, ...SIDES.map((s) => ({ value: s as View, label: s, tip: wallName(s) }))];

function UndoRedo() {
  const { past, future, undo, redo } = useStore();
  return (
    <span className="icons">
      <IconButton icon="undo" label="Undo" size={20} onClick={undo} disabled={!past.length} />
      <IconButton icon="redo" label="Redo" size={20} onClick={redo} disabled={!future.length} />
    </span>
  );
}

function Canvas({ room, house }: { room: Room; house: boolean }) {
  const { view, slotId, textures } = useStore();
  const { setView, selectSlot, edit, open, say } = useStore.getState();
  const catalog = useStore((s) => s.project.catalog);
  const rooms = useStore((s) => s.project.rooms);
  const lookup = useMemo(() => makeLookup(catalog), [catalog]);
  const narrow = useNarrow();
  const noSidebar = useMedia('(max-width: 1000px)');
  const [zoom, setZoom] = useState<number | null>(null);
  const [moving, setMoving] = useState<Room | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const { active } = useDndContext();
  const { setNodeRef } = useDroppable({ id: 'canvas', data: { type: 'room', roomId: room.id }, disabled: house });
  const dragged = lookup(active?.data.current?.optionId as string | undefined);

  const plan = view === 'plan';
  const r = plan ? RENDERERS.plan : RENDERERS.elevation;
  const side = plan ? undefined : view;
  const extent = house ? houseExtent(rooms) : r.extent(room, side);
  const shown = moving ?? room;
  const picked = room.slots.find((s): s is ObjectSlot => s.id === slotId && s.kind === 'object');

  const show = (next: Room, done: boolean, key: string) => {
    if (!done) { setMoving(next); return; }
    setMoving(null);
    if (next !== room) edit((p) => { p.rooms = p.rooms.map((x) => (x.id === room.id ? next : x)); }, key);
  };
  const interact = {
    selectedId: slotId,
    dragging: dragged?.category ?? null,
    onSelect: (s: Slot) => selectSlot(s.id),
    // From above, a faucet or sconce is easy to catch by accident, so it brings its vanity unless you picked it first.
    grab: (s: Slot) => {
      const parent = plan && s.kind === 'object' && s.attachTo && slotId !== s.id ? room.slots.find((x) => x.id === s.attachTo) : undefined;
      return parent?.kind === 'object' && !parent.locked ? parent.id : s.id;
    },
    onMove: (id: string, dx: number, dy: number, done: boolean) => {
      if (slotId !== id) selectSlot(id);
      show(plan ? dragInPlan(room, id, lookup, dx, dy) : moveOnWall(room, id, lookup, dx, -dy), done, `move${id}`);
    },
    onTurn: (id: string, rot: ObjectSlot['rot'], done: boolean) => show(turnTo(room, id, lookup, rot), done, `turn${id}`),
    onLocked: (s: Slot) => { selectSlot(s.id); say(`${s.label} is locked in place. Unlock it to move it.`); },
  };
  useEffect(() => {
    if (!picked) return;
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'r' || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.('input, textarea, select') || useStore.getState().dialogs.length) return;
      placing(room, picked).turn(e.shiftKey ? -1 : 1);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [room, picked]);
  const fitted = () => {
    const b = box.current;
    return b ? Math.min(b.clientWidth / extent.w, b.clientHeight / extent.h) : PX_PER_IN;
  };
  const step = (k: number) => setZoom(Math.min(20, Math.max(1, (zoom ?? fitted()) * k)));

  const savePicture = async () => {
    const svg = box.current?.querySelector('svg');
    if (!svg) return;
    const copy = svg.cloneNode(true) as SVGSVGElement;
    copy.querySelectorAll('[data-ui]').forEach((el) => el.remove());
    const W = extent.w * PX_PER_IN * 2, H = extent.h * PX_PER_IN * 2;
    copy.setAttribute('width', String(W));
    copy.setAttribute('height', String(H));
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const img = new Image();
    const loaded = new Promise((done, fail) => { img.onload = done; img.onerror = fail; });
    img.src = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }));
    try {
      await loaded;
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = 'hsl(0, 0%, 100%)';
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(img, 0, 0, W, H);
      const blob = await new Promise<Blob | null>((done) => c.toBlob(done, 'image/png'));
      if (blob) download(`${house ? 'House plan' : `${room.name} ${plan ? 'plan' : wallName(side!)}`}.png`, blob);
    } catch { say("The picture couldn't be saved in this browser."); } finally { URL.revokeObjectURL(img.src); }
  };

  const style: CSSProperties = zoom ? { width: extent.w * zoom, height: extent.h * zoom } : { width: '100%', height: '100%' };
  return (
    <section className="canvas" aria-label={house ? 'House drawing' : `${room.name} drawing`}>
      <div className="toolbar">
        {house ? <strong className="view-name">Whole house</strong> : <Segmented<View> label="View" value={view} onChange={setView} options={VIEWS} />}
        <span className="spacer" />
        {!noSidebar && <UndoRedo />}
        <span className="zoom">
          <IconButton icon="minus" label="Zoom out" size={20} onClick={() => step(1 / 1.3)} />
          <IconButton icon="plus" label="Zoom in" size={20} onClick={() => step(1.3)} />
          <IconButton icon="fit" label="Fit to the screen" size={20} pressed={zoom === null} onClick={() => setZoom(null)} />
          {!house && <IconButton icon="ruler" label="Fixed scale, 5 pixels per inch" size={20} pressed={zoom === PX_PER_IN} onClick={() => setZoom(PX_PER_IN)} />}
        </span>
        <IconButton icon="image" label="Save as a picture" size={20} onClick={() => void savePicture()} />
        {!house && <IconButton icon="layers" label="Combos: save and compare" size={20} onClick={() => open({ kind: 'combos', roomId: room.id })} />}
        {!house && <IconButton icon="share" label="Share this room" size={20} onClick={() => open({ kind: 'share', roomId: room.id })} />}
      </div>
      <div className="stage-wrap">
        <div ref={(el) => { box.current = el; setNodeRef(el); }} className="stage" data-zoomed={zoom !== null || undefined} onClick={() => selectSlot(null)}>
          <div style={style} className="sheet">
            {house ? <HousePlan /> : <r.Component room={shown} lookup={lookup} textures={textures} side={side} interact={interact} />}
          </div>
        </div>
        {!narrow && !house && picked && <div className="floating"><strong>{picked.label}</strong><ObjectBar room={room} slot={picked} /></div>}
      </div>
    </section>
  );
}
function SlotRow({ room, slot }: { room: Room; slot: Slot }) {
  const narrow = useNarrow();
  const { setNodeRef, isOver } = useDroppable({ id: `list:${slot.id}`, data: { type: 'slot', roomId: room.id, slotId: slot.id } });
  const { active } = useDndContext();
  const catalog = useStore((s) => s.project.catalog);
  const selected = useStore((s) => s.slotId === slot.id);
  const { selectSlot, open } = useStore.getState();
  const option = catalog.find((o) => o.id === slot.optionId);
  const dragged = catalog.find((o) => o.id === active?.data.current?.optionId);
  const welcome = !!dragged && accepts(slot, dragged.category);
  const expanded = selected && !narrow;
  const row = useRef<HTMLLIElement | null>(null);
  useEffect(() => { if (expanded) row.current?.scrollIntoView({ block: 'nearest' }); }, [expanded]);
  return (
    <li ref={(el) => { row.current = el; setNodeRef(el); }} className={`slot${welcome ? ' welcome' : ''}${isOver && welcome ? ' over' : ''}${expanded ? ' open' : ''}`}>
      <button
        className="slot-head" aria-expanded={narrow ? undefined : expanded} aria-haspopup={narrow ? 'dialog' : undefined}
        onClick={() => { if (narrow) { selectSlot(slot.id); open({ kind: 'slot' }); } else selectSlot(selected ? null : slot.id); }}
      >
        {option ? <OptionThumb option={option} /> : <span className={`thumb blank${slot.resolution ? ' settled' : ''}`}>{slot.resolution && <Icon name="check" size={16} />}</span>}
        <span className="slot-text">
          <span className="slot-label">{slot.label}</span>
          <span className="slot-value">{option ? option.name : slot.resolution === 'keep' ? 'Keeping what is there' : slot.resolution === 'none' ? 'Not needed' : 'Choose'}</span>
        </span>
        {option && <span className="price">{priceText(option)}</span>}
      </button>
      {expanded && <SlotDetail room={room} slot={slot} />}
    </li>
  );
}

function Inspector({ room }: { room: Room }) {
  const catalog = useStore((s) => s.project.catalog);
  const { open, selectSlot } = useStore.getState();
  const lookup = useMemo(() => makeLookup(catalog), [catalog]);
  const issues = useMemo(() => fitIssues(room, lookup), [room, lookup]);
  const slots = [...room.slots].sort((a, b) => categoryRank(a.category) - categoryRank(b.category));
  const done = room.slots.filter(isDecided).length;
  return (
    <section className="inspector" aria-label={`${room.name} choices`}>
      <header className="room-head">
        <div>
          <h1>{room.name}</h1>
          <p className="meta">{formatIn(room.w)} x {formatIn(room.d)} · {Math.round(room.floorSqFt ?? openFloorSqFt(room, lookup))} sq ft floor · {done} of {room.slots.length} decided</p>
        </div>
        <span className="icons"><IconButton icon="plus" label="Add something to this room" size={20} onClick={() => open({ kind: 'addSlot', roomId: room.id })} /><IconButton icon="edit" label="Room size, ceiling, doors and windows" size={20} onClick={() => open({ kind: 'room', id: room.id })} /></span>
      </header>
      {room.estimated && <p className="note">{room.notes ?? "Sizes are scaled from the floor plan, not measured."} Measure before you order.</p>}
      {issues.length > 0 && (
        <ul className="issues" aria-label="Fit warnings">
          {issues.map((i) => <li key={i.text}><button onClick={() => selectSlot(i.slotIds[0])}><Icon name="warn" size={16} /> {i.text}</button></li>)}
        </ul>
      )}
      <ul className="slots">{slots.map((s) => <SlotRow key={s.id} room={room} slot={s} />)}</ul>
    </section>
  );
}

/** Catalog strip under the drawing. Shows what fits the selected spot, or everything by category. */
function Tray({ room, house }: { room: Room; house: boolean }) {
  const catalog = useStore((s) => s.project.catalog);
  const slotId = useStore((s) => s.slotId);
  const { say } = useStore.getState();
  const [category, setCategory] = useState('');
  const slot = room.slots.find((s) => s.id === slotId);
  const inRoom = new Set(room.slots.map((s) => s.category));
  const categories = [...new Set(catalog.map((o) => o.category))].sort((a, b) => Number(!inRoom.has(a)) - Number(!inRoom.has(b)) || categoryRank(a) - categoryRank(b));
  const items = slot ? catalog.filter((o) => accepts(slot, o.category)) : category ? catalog.filter((o) => o.category === category) : [...catalog].sort((a, b) => categories.indexOf(a.category) - categories.indexOf(b.category));
  return (
    <section className="tray" aria-label="Catalog">
      <div className="tray-head">
        {slot ? <strong>For {slot.label.toLowerCase()}</strong> : (
          <label>Show <select value={category} onChange={(e) => setCategory(e.target.value)}><option value="">everything</option>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
        )}
        <span className="hint">{slot ? 'Click one to use it here, or drag it anywhere it fits.' : house ? 'Drag onto a room.' : 'Drag onto the drawing, a list row or a room on the map.'}</span>
      </div>
      <div className="tray-scroll">
        {items.map((o) => <TrayCard key={o.id} option={o} chosen={slot?.optionId === o.id} onPick={() => (slot ? chooseFor(room.id, [slot.id], o) : say(house ? 'Drag this onto a room.' : 'Select a part of the room first, or drag this onto it.'))} />)}
        {!items.length && <p className="empty">Nothing in the catalog fits here yet. Add products in Buy.</p>}
      </div>
    </section>
  );
}

export function BuildMode() {
  const room = useRoom();
  const rooms = useStore((s) => s.project.rooms);
  const slotId = useStore((s) => s.slotId);
  const house = useStore((s) => s.house);
  const { openRoom, open, setHouse } = useStore.getState();
  const narrow = useNarrow();
  const noSidebar = useMedia('(max-width: 1000px)');
  const slot = room.slots.find((s) => s.id === slotId);
  return (
    <main className="build">
      {noSidebar
        ? (
          <div className="room-select">
            <select aria-label="Room" value={house ? '' : room.id} onChange={(e) => (e.target.value ? openRoom(e.target.value) : setHouse(true))}>
              <option value="">Whole house</option>
              {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
            <UndoRedo />
          </div>
        )
        : <aside className="left"><RoomPanel hint="Drop a product on a room to use it there." /></aside>}
      <div className="center">
        <Canvas key={house ? 'house' : room.id} room={room} house={house} />
        {!narrow ? <Tray room={room} house={house} /> : slot && !house && (
          <div className="picked">
            <strong>{slot.label}</strong>
            {slot.kind === 'object' && <ObjectBar room={room} slot={slot} />}
            <button className="btn primary" onClick={() => open({ kind: 'slot' })}>Change</button>
          </div>
        )}
      </div>
      {house ? <HouseInspector /> : <Inspector key={`i${room.id}`} room={room} />}
    </main>
  );
}