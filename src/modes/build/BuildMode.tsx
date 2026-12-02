import { useDndContext, useDroppable } from '@dnd-kit/core';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Compass } from '../../components/Compass';
import { categoryIcon, usePlaces, wallPlace, WallIcon } from '../../components/icons';
import { OptionThumb } from '../../components/OptionThumb';
import { TrayCard } from '../../components/ProductCard';
import { download, Icon, IconButton, Segmented, useMedia, useNarrow, type Choice } from '../../components/ui';
import { dragInPlan, dragOpening, moveOnWall, slideOpening, slideZone, SNAP, turnTo } from '../../model/arrange';
import { isDecided, makeLookup } from '../../model/budget';
import { accepts, categoryRank } from '../../model/categories';
import { fitIssues } from '../../model/fit';
import { backSide, formatIn, openFloorSqFt } from '../../model/geometry';
import { isWall, openingFor, partLabel, slotsFor, WALLS } from '../../model/parts';
import { SIDES, type ObjectSlot, type Opening, type Room } from '../../model/types';
import { RENDERERS } from '../../render';
import { steadyWhileHeld } from '../../render/touch';
import { toPlan } from '../../render/turn';
import { chooseFor, useRoom, useStore, type View } from '../../store';
import { houseBox, HousePlan } from './HouseView';
import { PlanEditor, PlanInspector } from './PlanEditor';
import { ObjectBar, OpeningBar, placing } from './ObjectBar';
import { PartDetail } from './SlotDetail';

const PX_PER_IN = 5;

type Look = 'house' | 'plan' | 'wall';
const LOOKS: Choice<Look>[] = [{ value: 'house', label: 'Whole house', icon: 'house' }, { value: 'plan', label: 'Floor plan', icon: 'plan' }, { value: 'wall', label: 'Facing a wall', icon: 'elevation' }];

function UndoRedo() {
  const { past, future, undo, redo } = useStore();
  return (
    <span className="icons">
      <IconButton icon="undo" label="Undo" size={20} onClick={undo} disabled={!past.length} />
      <IconButton icon="redo" label="Redo" size={20} onClick={redo} disabled={!future.length} />
    </span>
  );
}

/** Where you are, and a way to go somewhere else. */
function Place({ name }: { name: string }) {
  const { open } = useStore.getState();
  return <><IconButton icon="map" label="Choose a room" size={22} onClick={() => open({ kind: 'rooms' })} /><strong className="place">{name}</strong></>;
}

interface Drawer { name: string; list: boolean; onList: () => void }

const ListButton = ({ list, onList }: Drawer) => <IconButton icon="list" label={list ? 'Close the list' : 'Open the list'} size={22} pressed={list} onClick={onList} />;

function Canvas({ room, house, drawer }: { room: Room; house: boolean; drawer: Drawer }) {
  const { view, slotId, textures, turn } = useStore();
  const places = usePlaces();
  const { setView, setHouse, setPlanEdit, setWallsTogether, selectSlot, edit, open, say } = useStore.getState();
  const catalog = useStore((s) => s.project.catalog);
  const rooms = useStore((s) => s.project.rooms);
  const planEdit = useStore((s) => s.planEdit) && house, together = useStore((s) => s.wallsTogether);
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
  const upright = r.extent(room, side);
  const extent = house ? houseBox(rooms, turn, planEdit) : plan && turn % 180 ? { w: upright.h, h: upright.w } : upright;
  const shown = moving ?? room;
  const picked = room.slots.find((s): s is ObjectSlot => s.id === slotId && s.kind === 'object');
  const pickedOpening = openingFor(room, slotId);
  const look: Look = house ? 'house' : plan ? 'plan' : 'wall';
  const setLook = (to: Look) => {
    if (to === 'house') { setHouse(true); return; }
    if (house) setHouse(false);
    if (to === 'plan') { setView('plan'); return; }
    // Face whatever is selected, or the wall you looked at last.
    const at = slotsFor(room, slotId)[0];
    if (picked && picked.mount !== 'ceiling') setView(backSide(picked));
    else if (pickedOpening) setView(pickedOpening.wall);
    else if (at?.kind === 'zone') setView(at.rects[0].wall);
    else if (at && slotId !== WALLS && isWall(at)) setView(at.surface as View);
    else if (plan || house) setView(useStore.getState().wall);
  };
  const lookAside = (by: 1 | 3) => { if (side) setView(SIDES[(SIDES.indexOf(side) + by) % 4]); };

  const show = (next: Room, done: boolean, key: string) => {
    if (!done) { setMoving(next); return; }
    setMoving(null);
    if (next !== room) edit((p) => { p.rooms = p.rooms.map((x) => (x.id === room.id ? next : x)); }, key);
  };
  const interact = {
    selectedId: slotId,
    dragging: dragged?.category ?? null,
    onSelect: selectSlot,
    // From above, a faucet or sconce is easy to catch by accident, so it brings its vanity unless you picked it first.
    grab: (id: string) => {
      const s = room.slots.find((x) => x.id === id);
      const parent = plan && s?.kind === 'object' && s.attachTo && slotId !== id ? room.slots.find((x) => x.id === s.attachTo) : undefined;
      return parent?.kind === 'object' && !parent.locked ? parent.id : id;
    },
    onMove: (id: string, pageX: number, pageY: number, how: { done: boolean; snap: boolean }) => {
      const [dx, dy] = plan ? toPlan(pageX, pageY, turn) : [pageX, pageY];
      if (slotId !== id) selectSlot(id);
      const snap = how.snap ? SNAP : 0, zone = room.slots.find((s) => s.id === id && s.kind === 'zone');
      const next = openingFor(room, id) ? (plan ? dragOpening(room, id, lookup, dx, dy, snap) : slideOpening(room, id, lookup, dx, -dy, snap))
        : zone?.kind === 'zone' ? slideZone(room, id, zone.rects.findIndex((z) => z.wall === side), lookup, dx, -dy, snap)
        : plan ? dragInPlan(room, id, lookup, dx, dy, snap) : moveOnWall(room, id, lookup, dx, -dy, snap);
      show(next, how.done, `move${id}`);
    },
    onTurn: (id: string, rot: ObjectSlot['rot'], done: boolean) => show(turnTo(room, id, lookup, rot), done, `turn${id}`),
    onLocked: (id: string) => { selectSlot(id); say(`${partLabel(room, id)} is locked in place. Unlock it to move it.`); },
    onFace: setView,
  };
  useEffect(() => {
    if (!picked) return;
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'r' || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.('input, textarea') || useStore.getState().dialogs.length) return;
      placing(room, picked).turn(e.shiftKey ? -1 : 1);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [room, picked]);
  const fitted = () => {
    const b = box.current;
    return b ? Math.min(b.clientWidth / extent.w, b.clientHeight / extent.h) : PX_PER_IN;
  };
  const step = (k: number) => setZoom(Math.min(20, Math.max(Math.min(1, fitted()), (zoom ?? fitted()) * k)));
  useEffect(() => steadyWhileHeld(box.current!), []);
  // Zoom in on the room being edited, not on the corner of the house.
  useEffect(() => {
    const b = box.current;
    if (!b || !zoom || !planEdit) return;
    const { map } = useStore.getState().project.rooms.find((x) => x.id === room.id)!, page = houseBox(rooms, turn, true), [x, y] = page.at(map.x + map.w / 2, map.y + map.h / 2);
    b.scrollTo((x - page.x) * zoom - b.clientWidth / 2, (y - page.y) * zoom - b.clientHeight / 2);
  }, [zoom, turn]);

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
      if (blob) download(`${house ? 'House plan' : `${room.name} ${plan ? 'plan' : 'wall'}`}.png`, blob);
    } catch { say("The picture couldn't be saved in this browser."); } finally { URL.revokeObjectURL(img.src); }
  };

  const style: CSSProperties = zoom ? { width: extent.w * zoom, height: extent.h * zoom } : { width: '100%', height: '100%' };
  return (
    <section className="canvas" aria-label={house ? 'House drawing' : `${room.name} drawing`}>
      <div className="toolbar">
        {!noSidebar && <Place name={drawer.name} />}
        <Segmented<Look> label="View" value={look} onChange={setLook} options={LOOKS} />
        {narrow && (house || plan) && <Compass inline />}
        {look === 'wall' && side && (
          <span className="icons turn-around">
            <IconButton icon="left" label="Turn to the wall on the left" size={20} onClick={() => lookAside(3)} />
            <span className="facing" role="img" aria-label={wallPlace(places[side])} title={wallPlace(places[side])}><WallIcon side={side} size={22} /></span>
            <IconButton icon="right" label="Turn to the wall on the right" size={20} onClick={() => lookAside(1)} />
          </span>
        )}
        {house && !planEdit && <IconButton icon="edit" label="Edit the plan: move rooms and walls" size={20} onClick={() => setPlanEdit(true)} />}
        {planEdit && <button className="btn primary" onClick={() => setPlanEdit(false)}>Done</button>}
        {planEdit && <IconButton icon="joined" label={together ? 'Walls move the rooms on both sides. Click to move one room only.' : 'Walls move one room only. Click to move both sides.'} size={20} pressed={together} onClick={() => setWallsTogether(!together)} />}
        <span className="spacer" />
        {!noSidebar && <UndoRedo />}
        <span className={`zoom${planEdit ? ' always' : ''}`}>
          <IconButton icon="minus" label="Zoom out" size={20} onClick={() => step(1 / 1.3)} />
          <IconButton icon="plus" label="Zoom in" size={20} onClick={() => step(1.3)} />
          <IconButton icon="fit" label="Fit to the screen" size={20} pressed={zoom === null} onClick={() => setZoom(null)} />
        </span>
        {!planEdit && <IconButton icon="image" label="Save as a picture" size={20} onClick={() => void savePicture()} />}
        {!house && <IconButton icon="layers" label="Combos: save and compare" size={20} onClick={() => open({ kind: 'combos', roomId: room.id })} />}
        {!house && <IconButton icon="share" label="Share this room" size={20} onClick={() => open({ kind: 'share', roomId: room.id })} />}
        {!noSidebar && (!house || planEdit) && <ListButton {...drawer} />}
      </div>
      <div className="stage-wrap">
        <div ref={(el) => { box.current = el; setNodeRef(el); }} className="stage" data-zoomed={zoom !== null || undefined} onClick={() => selectSlot(null)}>
          <div style={style} className="sheet">
            {planEdit ? <PlanEditor /> : house ? <HousePlan /> : <r.Component room={shown} lookup={lookup} textures={textures} side={side} turn={turn} interact={interact} />}
          </div>
        </div>
        {!narrow && (house || plan) && <Compass />}
        {!narrow && !house && partLabel(room, slotId) && (
          <div className="floating">
            <strong>{partLabel(room, slotId)}</strong>
            {picked && <ObjectBar room={room} slot={picked} />}
            {pickedOpening && <OpeningBar room={room} opening={pickedOpening} />}
            {!drawer.list && <IconButton icon="edit" label="Size, position and options" onClick={() => open({ kind: 'slot' })} />}
          </div>
        )}
      </div>
    </section>
  );
}

/** One line in the room's list: a slot, all the walls together, or a door or window. */
function PartRow({ room, id }: { room: Room; id: string }) {
  const narrow = useNarrow();
  const { setNodeRef, isOver } = useDroppable({ id: `list:${id}`, data: { type: 'slot', roomId: room.id, slotId: id } });
  const { active } = useDndContext();
  const catalog = useStore((s) => s.project.catalog);
  const slots = slotsFor(room, id), slot = slots[0] as (typeof slots)[0] | undefined, opening = openingFor(room, id);
  const selected = useStore((s) => s.slotId === id || (id === WALLS && slots.some((w) => w.id === s.slotId)));
  const { selectSlot, open } = useStore.getState();
  const option = catalog.find((o) => o.id === slot?.optionId);
  const mixed = slots.some((s) => s.optionId !== slot?.optionId || s.resolution !== slot?.resolution);
  const dragged = catalog.find((o) => o.id === active?.data.current?.optionId);
  const welcome = !!dragged && !!slot && accepts(slot, dragged.category);
  const expanded = selected && !narrow;
  const row = useRef<HTMLLIElement | null>(null);
  useEffect(() => { if (expanded) row.current?.scrollIntoView({ block: 'nearest' }); }, [expanded]);
  const value = opening ? `${formatIn(opening.w)} x ${formatIn(opening.h)}`
    : mixed ? 'Different on each wall' : option ? option.name : slot?.resolution === 'keep' ? 'Keeping what is there' : slot?.resolution === 'none' ? 'Not needed' : 'Choose';
  return (
    <li ref={(el) => { row.current = el; setNodeRef(el); }} className={`slot${welcome ? ' welcome' : ''}${isOver && welcome ? ' over' : ''}${expanded ? ' open' : ''}`}>
      <button
        className="slot-head" aria-expanded={narrow ? undefined : expanded} aria-haspopup={narrow ? 'dialog' : undefined}
        onClick={() => { if (narrow) { selectSlot(id); open({ kind: 'slot' }); } else selectSlot(selected ? null : id); }}
      >
        {option ? <OptionThumb option={option} />
          : <span className={`thumb blank${slot?.resolution || opening ? ' settled' : ''}`}><Icon name={slot?.resolution ? 'check' : opening ? opening.kind : categoryIcon(slot?.category ?? '')} size={18} /></span>}
        <span className="slot-text">
          <span className="slot-label">{partLabel(room, id)}</span>
          <span className="slot-value">{value}</span>
        </span>
      </button>
      {expanded && <PartDetail room={room} />}
    </li>
  );
}

function Inspector({ room }: { room: Room }) {
  const catalog = useStore((s) => s.project.catalog);
  const { open, selectSlot, setPlanEdit } = useStore.getState();
  const lookup = useMemo(() => makeLookup(catalog), [catalog]);
  const issues = useMemo(() => fitIssues(room, lookup), [room, lookup]);
  const oneWall = room.slots.filter(isWall).length < 2;
  const ids = [...new Set([...room.slots].sort((a, b) => categoryRank(a.category) - categoryRank(b.category)).map((s) => (isWall(s) && !oneWall ? WALLS : s.id)))];
  const done = room.slots.filter(isDecided).length;
  return (
    <section className="inspector" aria-label={`${room.name} choices`}>
      <header className="room-head">
        <div>
          <h1>{room.name}</h1>
          <p className="meta">{formatIn(room.w)} x {formatIn(room.d)} · {Math.round(room.floorSqFt ?? openFloorSqFt(room, lookup))} sq ft floor · {done} of {room.slots.length} decided</p>
        </div>
        <span className="icons"><IconButton icon="plus" label="Add something to this room" size={20} onClick={() => open({ kind: 'addSlot', roomId: room.id })} /><IconButton icon="edit" label="Room size and ceiling" size={20} onClick={() => setPlanEdit(true, room.id)} /></span>
      </header>
      {room.estimated && <p className="note">{room.notes ?? "Sizes are scaled from the floor plan, not measured."} Measure before you order.</p>}
      {issues.length > 0 && (
        <ul className="issues" aria-label="Fit warnings">
          {issues.map((i) => <li key={i.text}><button onClick={() => selectSlot(i.slotIds[0])}><Icon name="warn" size={16} /> {i.text}</button></li>)}
        </ul>
      )}
      <ul className="slots">{ids.map((id) => <PartRow key={id} room={room} id={id} />)}</ul>
      {room.openings.length > 0 && <><h2 className="list-head">Doors and windows</h2><ul className="slots">{room.openings.map((o: Opening) => <PartRow key={o.id} room={room} id={o.id} />)}</ul></>}
    </section>
  );
}

/** Catalog strip under the drawing. Shows what fits the selected spot, or everything by category. */
function Tray({ room, house }: { room: Room; house: boolean }) {
  const catalog = useStore((s) => s.project.catalog);
  const slotId = useStore((s) => s.slotId);
  const { say } = useStore.getState();
  const [category, setCategory] = useState('');
  const slots = slotsFor(room, slotId), slot = slots[0] as (typeof slots)[0] | undefined;
  const inRoom = new Set(room.slots.map((s) => s.category));
  const categories = [...new Set(catalog.map((o) => o.category))].sort((a, b) => Number(!inRoom.has(a)) - Number(!inRoom.has(b)) || categoryRank(a) - categoryRank(b));
  const items = slot ? catalog.filter((o) => accepts(slot, o.category)) : category ? catalog.filter((o) => o.category === category) : [...catalog].sort((a, b) => categories.indexOf(a.category) - categories.indexOf(b.category));
  return (
    <section className="tray" aria-label="Catalog">
      <div className="tray-head">
        {slot ? <><strong>For {partLabel(room, slotId).toLowerCase()}</strong><span className="hint">Click one to use it here, or drag it anywhere it fits.</span></> : (
          <div className="strip" role="group" aria-label="Show">
            <IconButton icon="all" label="Everything" pressed={!category} onClick={() => setCategory('')} />
            {categories.map((c) => <IconButton key={c} icon={categoryIcon(c)} label={c} pressed={category === c} onClick={() => setCategory(category === c ? '' : c)} />)}
          </div>
        )}
      </div>
      <div className="tray-scroll">
        {items.map((o) => <TrayCard key={o.id} option={o} chosen={!!slot && slots.every((s) => s.optionId === o.id)} onPick={() => (slot ? chooseFor(room.id, slots.map((s) => s.id), o) : say(house ? 'Drag this onto a room.' : 'Select a part of the room first, or drag this onto it.'))} />)}
        {!items.length && <p className="empty">Nothing in the catalog fits here yet. Add products in Buy.</p>}
      </div>
    </section>
  );
}

export function BuildMode() {
  const room = useRoom();
  const slotId = useStore((s) => s.slotId);
  const house = useStore((s) => s.house), planEdit = useStore((s) => s.planEdit) && house;
  const { open } = useStore.getState();
  const narrow = useNarrow();
  const noSidebar = useMedia('(max-width: 1000px)');
  const object = room.slots.find((s): s is ObjectSlot => s.id === slotId && s.kind === 'object');
  const picked = partLabel(room, slotId);
  /** The drawing gets the room until you ask for the list. */
  const [list, setList] = useState(false);
  const hasList = !house || planEdit;
  const drawer: Drawer = { name: planEdit ? 'Edit the plan' : house ? 'Whole house' : room.name, list, onList: () => setList(!list) };
  return (
    <main className={`build${list && hasList ? ' with-list' : ''}`}>
      {noSidebar && <div className="room-select"><Place name={drawer.name} /><UndoRedo />{hasList && <ListButton {...drawer} />}</div>}
      <div className="center">
        <Canvas key={planEdit ? 'plan' : house ? 'house' : room.id} room={room} house={house} drawer={drawer} />
        {!narrow ? !planEdit && <Tray room={room} house={house} /> : picked && !house && (
          <div className="picked">
            <strong>{picked}</strong>
            {object && <ObjectBar room={room} slot={object} />}
            <button className="btn primary" onClick={() => open({ kind: 'slot' })}>Change</button>
          </div>
        )}
      </div>
      {list && hasList && (planEdit ? <PlanInspector /> : <Inspector key={`i${room.id}`} room={room} />)}
    </main>
  );
}