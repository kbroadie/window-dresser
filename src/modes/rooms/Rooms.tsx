import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { OptionThumb } from '../../components/OptionThumb';
import { Icon, IconButton } from '../../components/ui';
import { asItIs } from '../../data/defaultProject';
import { SAMPLES } from '../../data/samples';
import { chosenOn, forget, put, type Scope } from '../../model/apply';
import { makeLookup } from '../../model/budget';
import { pickableAs, RAISED_BAR, WALL_AREA } from '../../model/categories';
import { OUTSIDE } from '../../model/structure';
import { roomOf, shapeOf, thingSize } from '../../model/things';
import type { Option, Project, Target } from '../../model/types';
import { clockAt } from '../../model/sun';
import { useStore } from '../../store';
import { World } from '../../world/World';
import { KINDS, kindOf } from './kinds';
import { SampleSheet } from './SampleSheet';
import './rooms.css';

/**
 * One room at a time, made for a phone: the room floats on its own with the ceiling off and the walls nearest you left
 * out, so nothing is ever in the way. Drag to turn it, pinch to come closer, tap a surface to try samples on it.
 */

const CABINETS = new Set(['cabinetBase', 'cabinetUpper', 'cabinetTall']);
const TOPPED = new Set(['cabinetBase', 'vanity', 'ledge']);
const WALL_TILE = new Set(['Wall tile', 'Backsplash']);

/** What can be tried on something, the likeliest first. */
function kindsFor(p: Project, t: Target, high: boolean): string[] {
  if (t.kind === 'floor') return ['Floor'];
  if (t.kind === 'wall') return ['Wall paint', 'Backsplash', 'Wall tile'];
  if (t.kind !== 'thing') return [];
  const x = p.things.find((q) => q.id === t.id);
  if (!x) return [];
  const shape = shapeOf(x);
  if (x.category === WALL_AREA) return ['Backsplash', 'Wall tile', 'Wall paint'];
  if (x.category === RAISED_BAR) return ['Countertop'];
  if (shape === 'surround') return ['Wall tile'];
  if (shape === 'vanity') return high ? ['Countertop', 'Vanity'] : ['Vanity', 'Countertop'];
  if (CABINETS.has(shape)) return TOPPED.has(shape) && high ? ['Countertop', 'Base cabinets'] : TOPPED.has(shape) ? ['Base cabinets', 'Countertop'] : ['Base cabinets'];
  return [];
}

/** Floors, paint and counters go on the whole room. Tile goes on the one wall, and a vanity on the one vanity. */
const SCOPES: Record<string, Scope> = { Floor: 'room', 'Wall paint': 'room', Countertop: 'room' };

/** Put a sample on something, or what is there now with null. Every cabinet in a room takes the same look. */
export function tryOn(p: Project, t: Target, category: string, id: string | null): Project {
  if (category === 'Base cabinets' && t.kind === 'thing') {
    const lookup = makeLookup(p.catalog), x = p.things.find((q) => q.id === t.id);
    if (!x) return p;
    const room = roomOf(p, x, lookup);
    return { ...p, things: p.things.map((q) => (CABINETS.has(shapeOf(q)) && roomOf(p, q, lookup) === room ? { ...q, optionId: id, size: thingSize(q, lookup(q.optionId)), custom: true } : q)) };
  }
  return put(p, t, SCOPES[category] ?? 'one', category, id) ?? p;
}

function onNow(p: Project, t: Target, category: string): string | null {
  if (category === 'Base cabinets' && t.kind === 'thing') return p.things.find((q) => q.id === t.id)?.optionId ?? null;
  return chosenOn(p, t, category);
}

const nameOf = (p: Project, t: Target) => {
  if (t.kind === 'floor') return 'Floor';
  if (t.kind === 'wall') return 'Wall';
  if (t.kind === 'thing') { const x = p.things.find((q) => q.id === t.id); return x ? x.name ?? (CABINETS.has(shapeOf(x)) ? 'Cabinets' : x.category) : ''; }
  return '';
};

/** Samples you collected come first, newest first, then the built-in ones to start with. */
export function samplesFor(catalog: Option[], category: string) {
  const mine = catalog.filter((o) => !o.isNone && !o.sample && pickableAs(o, category)).reverse();
  // Tile made for walls comes before floor tile, and a tile that is both a backsplash and a wall tile shows once.
  const rank = (o: Option) => (WALL_TILE.has(o.category) ? 0 : 1), seen = new Set<string>();
  const more = SAMPLES.filter((o) => !o.isNone && pickableAs(o, category)).sort((a, b) => rank(a) - rank(b)).filter((o) => !seen.has(o.name) && !!seen.add(o.name));
  return { mine, more };
}

export default function Rooms() {
  const host = useRef<HTMLDivElement>(null);
  const [world, setWorld] = useState<World | null>(null);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const project = useStore((s) => s.project), textures = useStore((s) => s.textures), roomId = useStore((s) => s.roomId), sun = useStore((s) => s.sun), shade = useStore((s) => s.shade);
  const rooms = useMemo(() => project.rooms.filter((r) => r.shape.length && r.id !== OUTSIDE), [project.rooms]);
  const room = rooms.find((r) => r.id === roomId) ?? rooms[0];
  const [sel, setSel] = useState<{ target: Target; kinds: string[] } | null>(null);
  const [before, setBefore] = useState(false);
  const [sheet, setSheet] = useState<'peek' | 'open'>('peek');
  const [adding, setAdding] = useState<{ category?: string; option?: Option } | null>(null);
  const [library, setLibrary] = useState(false);
  const plain = useMemo(() => (before ? asItIs(project) : null), [before, project]);

  useEffect(() => {
    let w: World;
    try {
      w = new World(host.current!, { room: () => {}, moved: () => {}, view: () => {}, opened: () => setOpen(true), turned: () => {} });
    } catch (e) { console.error(e); setFailed(true); return; }
    const s = useStore.getState();
    w.setDoors(true); w.setBody(s.eye, s.field); w.setLight(s.sun, s.shade);
    w.show(s.project, s.textures);
    w.focus((s.project.rooms.find((r) => r.id === s.roomId && r.shape.length && r.id !== OUTSIDE) ?? s.project.rooms[0]).id, -0.75);
    setWorld(w);
    if (import.meta.env.DEV) Object.assign(window, { rig: { world: w }, store: useStore });
    return () => { w.dispose(); setWorld(null); };
  }, []);

  useEffect(() => { world?.show(plain ?? project, textures); }, [world, project, plain, textures]);
  useEffect(() => { world?.setLight(sun, shade); }, [world, sun, shade]);
  useEffect(() => { const every = setInterval(() => { const s = useStore.getState(); if (s.live) useStore.setState({ sun: clockAt(new Date()) }); }, 30_000); return () => clearInterval(every); }, []);
  useEffect(() => { if (world && room && world.iso !== room.id) { world.focus(room.id); setSel(null); } }, [world, room]);
  useEffect(() => {
    if (!world) return;
    world.clearMarks();
    if (sel && !before) world.mark([sel.target], 'pick');
  }, [world, sel, before, project]);

  // Turning, coming closer and sliding, by finger or mouse.
  useEffect(() => {
    const el = host.current;
    if (!world || !el) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); world.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022), e.clientX, e.clientY); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [world]);
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const press = useRef<{ moved: boolean; at: number; x: number; y: number; slide: boolean } | null>(null);
  const lastTap = useRef({ at: 0, x: 0, y: 0 });
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 1) press.current = { moved: false, at: performance.now(), x: e.clientX, y: e.clientY, slide: e.button === 2 || e.shiftKey };
    else if (press.current) press.current.moved = true;
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = pts.current.get(e.pointerId), g = press.current;
    if (!p || !g || !world) return;
    if (pts.current.size === 1) {
      if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 8) return;
      g.moved = true;
      if (g.slide) world.pan(p.x, p.y, e.clientX, e.clientY); else world.orbit((e.clientX - p.x) * 0.007, (e.clientY - p.y) * 0.005);
    } else if (pts.current.size === 2) {
      const other = [...pts.current.entries()].find(([id]) => id !== e.pointerId)![1];
      const was = Math.hypot(p.x - other.x, p.y - other.y), now = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      const mid0 = { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 }, mid1 = { x: (e.clientX + other.x) / 2, y: (e.clientY + other.y) / 2 };
      if (was > 10 && now > 10) world.zoom(was / now, mid1.x, mid1.y);
      world.pan(mid0.x, mid0.y, mid1.x, mid1.y);
    }
    p.x = e.clientX; p.y = e.clientY;
  };
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    pts.current.delete(e.pointerId);
    const g = press.current;
    if (pts.current.size || !g) return;
    press.current = null;
    if (g.moved || e.type === 'pointercancel' || performance.now() - g.at > 600) return;
    const t = lastTap.current, now = performance.now();
    if (now - t.at < 320 && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 30) { lastTap.current = { at: 0, x: 0, y: 0 }; world?.refit(); return; }
    lastTap.current = { at: now, x: e.clientX, y: e.clientY };
    pick(e.clientX, e.clientY);
  };

  const pick = (x: number, y: number) => {
    if (!world || before) return;
    const p = useStore.getState().project, hit = world.at(x, y);
    let t = hit?.target;
    // A door or window picks the wall it is in, a faucet the vanity it sits on, and a tub the shower walls around it.
    if (t?.kind === 'opening') t = hit?.aim.face ? { kind: 'wall', room: hit.aim.face.room, face: hit.aim.face.id } : undefined;
    if (t?.kind === 'thing') {
      const x = p.things.find((q) => q.id === (t as { id: string }).id), around = x && p.things.find((q) => q.on === x.id && shapeOf(q) === 'surround');
      if (around) t = { kind: 'thing', id: around.id };
      else if (x?.on && shapeOf(x) !== 'surround') t = { kind: 'thing', id: x.on };
    }
    const kinds = t ? kindsFor(p, t, (hit?.aim.z ?? 0) > 30) : [];
    if (!t || !kinds.length || (sel && JSON.stringify(sel.target) === JSON.stringify(t))) { setSel(null); return; }
    setSel({ target: t, kinds });
    setSheet(matchMedia('(min-width: 900px)').matches ? 'open' : 'peek');
  };

  const choose = (category: string, id: string | null) => {
    if (!sel) return;
    const s = useStore.getState();
    s.edit((p) => tryOn(p, sel.target, category, id), `try-${category}`);
  };

  // Keep the room in the part of the screen the panels along the bottom, or at the side, leave free.
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = main.current?.querySelector<HTMLElement>('.rooms-tray, .rooms-dock');
    if (!world || !el) return;
    let wait: ReturnType<typeof setTimeout> | undefined;
    const measure = () => { clearTimeout(wait); wait = setTimeout(() => { const wide = matchMedia('(min-width: 900px)').matches; const r = el.getBoundingClientRect(); world.setInset(wide ? 0 : Math.max(0, innerHeight - r.top), wide && el.classList.contains('rooms-tray') ? Math.max(0, innerWidth - r.left) : 0); }, 80); };
    const watch = new ResizeObserver(measure);
    watch.observe(el); measure();
    return () => { watch.disconnect(); clearTimeout(wait); };
  }, [world, sel, sheet]);

  const go = (by: number) => { const i = rooms.findIndex((r) => r.id === room?.id); useStore.getState().openRoom(rooms[(i + by + rooms.length) % rooms.length].id); };
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => { strip.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }, [room?.id]);

  return (
    <main className="rooms" ref={main} data-sheet={sel ? sheet : 'none'}>
      <div className="rooms-view" ref={host} role="img" aria-label={`${room?.name ?? 'A room'}, from above, with the ceiling off`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()} />
      {!open && !failed && <p className="loading" role="status">Opening the house…</p>}
      {failed && <div className="no-world"><h2>3D isn't available here</h2><p>This browser has 3D graphics turned off. Try another browser, or turn on hardware acceleration in its settings.</p></div>}

      <header className="rooms-top">
        <IconButton className="rooms-round" size={22} icon="menu" label="Options" onClick={() => useStore.getState().open({ kind: 'options' })} />
        <nav className="rooms-strip" ref={strip} aria-label="Rooms">
          {rooms.map((r) => <button key={r.id} aria-current={r.id === room?.id} onClick={() => useStore.getState().openRoom(r.id)}>{r.name}</button>)}
        </nav>
      </header>

      <div className="rooms-side" role="toolbar" aria-label="View">
        <button
          className={`rooms-round before${before ? ' on' : ''}`} aria-label="Hold to see it as it is now" aria-pressed={before}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setBefore(true); }} onPointerUp={() => setBefore(false)} onPointerCancel={() => setBefore(false)}
          onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') setBefore(true); }} onKeyUp={() => setBefore(false)} onContextMenu={(e) => e.preventDefault()}
        ><Icon name="eye" size={22} /></button>
        <IconButton className="rooms-round" size={22} icon="fit" label="Fit the room (or double-tap)" onClick={() => world?.refit()} />
      </div>
      {before && <p className="rooms-before" role="status">As it is now</p>}

      <div className="rooms-arrows">
        <IconButton className="rooms-round" size={22} icon="left" label="Previous room" onClick={() => go(-1)} />
        <IconButton className="rooms-round" size={22} icon="right" label="Next room" onClick={() => go(1)} />
      </div>

      {sel ? (
        <Tray key={JSON.stringify(sel.target)} target={sel.target} kinds={sel.kinds} sheet={sheet} setSheet={setSheet} onChoose={choose} onClose={() => setSel(null)} onAdd={(category) => setAdding({ category })} />
      ) : (
        <div className="rooms-dock">
          <p className="rooms-hint">Tap a floor, wall, shower, counter, vanity or cabinet to try samples on it.</p>
          <div className="rooms-dock-row">
            <button className="rooms-pill" onClick={() => setLibrary(true)}><Icon name="swatch" size={20} /> Samples</button>
            <button className="rooms-pill primary" onClick={() => setAdding({})}><Icon name="camera" size={20} /> Add a sample</button>
          </div>
        </div>
      )}

      {library && <Library onClose={() => setLibrary(false)} onEdit={(option) => setAdding({ option })} />}
      {adding && (
        <SampleSheet
          category={adding.category ?? sel?.kinds[0]} option={adding.option} onClose={() => setAdding(null)}
          onSaved={(o) => {
            setAdding(null);
            // A new sample goes straight onto what is picked, when it fits there.
            if (!adding.option && sel && sel.kinds.includes(o.category)) { choose(o.category, o.id); useStore.getState().say(`${o.name} is on the ${nameOf(useStore.getState().project, sel.target).toLowerCase()} now.`, true); }
            else useStore.getState().say(adding.option ? 'Saved.' : `Added ${o.name}.`, !adding.option);
          }}
        />
      )}
    </main>
  );
}

/** What can go on the picked surface, one row for each kind. */
function Tray({ target, kinds, sheet, setSheet, onChoose, onClose, onAdd }: { target: Target; kinds: string[]; sheet: 'peek' | 'open'; setSheet: (s: 'peek' | 'open') => void; onChoose: (category: string, id: string | null) => void; onClose: () => void; onAdd: (category: string) => void }) {
  const project = useStore((s) => s.project);
  const [kind, setKind] = useState(kinds[0]);
  const drag = useRef<{ y: number; id: number } | null>(null);
  const { mine, more } = samplesFor(project.catalog, kind), now = onNow(project, target, kind), def = kindOf(kind);
  const chip = (o: Option | null) => (
    <li key={o?.id ?? 'now'}>
      <button className="rooms-chip" aria-pressed={(o?.id ?? null) === now} onClick={() => onChoose(kind, o?.id ?? null)}>
        {o ? <OptionThumb option={o} /> : <span className="thumb as-now"><Icon name="house" size={22} /></span>}
        <span>{o ? o.name : 'As it is now'}</span>
      </button>
    </li>
  );
  return (
    <section className={`rooms-tray ${sheet}`} aria-label={`Samples for the ${nameOf(project, target).toLowerCase()}`}>
      <div
        className="rooms-grip" role="button" tabIndex={0} aria-label={sheet === 'open' ? 'Show less' : 'Show more'} aria-expanded={sheet === 'open'}
        onClick={() => setSheet(sheet === 'open' ? 'peek' : 'open')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSheet(sheet === 'open' ? 'peek' : 'open'); } }}
        onPointerDown={(e) => { drag.current = { y: e.clientY, id: e.pointerId }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerUp={(e) => { const d = drag.current; drag.current = null; if (!d) return; const dy = e.clientY - d.y; if (dy < -30) setSheet('open'); else if (dy > 30) { if (sheet === 'open') setSheet('peek'); else onClose(); } }}
      ><span /></div>
      <div className="rooms-tray-head">
        <h2>{nameOf(project, target)}</h2>
        <IconButton size={20} icon="close" label="Done" onClick={onClose} />
      </div>
      {kinds.length > 1 && <div className="rooms-kinds" role="tablist">{kinds.map((k) => <button key={k} role="tab" aria-selected={k === kind} onClick={() => setKind(k)}><Icon name={kindOf(k)?.icon ?? 'grid'} size={18} />{kindOf(k)?.label ?? k}</button>)}</div>}
      <ul className="rooms-chips">
        <li><button className="rooms-chip add" onClick={() => onAdd(kind)}><span className="thumb"><Icon name="camera" size={24} /></span><span>Add {def?.label.toLowerCase() ?? 'sample'}</span></button></li>
        {chip(null)}
        {mine.map(chip)}
      </ul>
      {sheet === 'open' && more.length > 0 && <><h3 className="rooms-more">To start with</h3><ul className="rooms-chips grid">{more.map(chip)}</ul></>}
      {sheet === 'peek' && more.length > 0 && <ul className="rooms-chips">{more.slice(0, 12).map(chip)}</ul>}
    </section>
  );
}

/** Every sample you have collected, to look over, change or remove. */
function Library({ onClose, onEdit }: { onClose: () => void; onEdit: (o: Option) => void }) {
  const catalog = useStore((s) => s.project.catalog);
  const groups = KINDS.map((k) => ({ k, list: catalog.filter((o) => !o.sample && !o.isNone && o.category === k.category).reverse() })).filter((g) => g.list.length);
  return (
    <section className="rooms-sheet" role="dialog" aria-modal="true" aria-label="Your samples">
      <div className="rooms-sheet-head"><h2>Your samples</h2><IconButton size={22} icon="close" label="Close" onClick={onClose} /></div>
      {!groups.length && <p className="rooms-empty">Nothing yet. Add a sample with a photo, and it shows up here and in each room.</p>}
      {groups.map(({ k, list }) => (
        <div key={k.category}>
          <h3 className="rooms-more">{k.label}</h3>
          <ul className="rooms-list">
            {list.map((o) => (
              <li key={o.id}>
                <OptionThumb option={o} />
                <div><strong>{o.name}</strong><span>{[o.store, o.model].filter(Boolean).join(' · ')}</span>{o.notes && <small>{o.notes}</small>}</div>
                <IconButton size={20} icon="edit" label={`Change ${o.name}`} onClick={() => onEdit(o)} />
                <IconButton size={20} icon="trash" className="danger" label={`Remove ${o.name}`} onClick={() => { useStore.getState().edit((p) => forget(p, o.id)); useStore.getState().say(`Removed ${o.name}.`, true); }} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
