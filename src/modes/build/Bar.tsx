import { useEffect, useRef, useState } from 'react';
import { categoryIcon, GROUP_ICONS, OPENING_ICONS } from '../../components/icons';
import { OptionThumb } from '../../components/OptionThumb';
import { Icon, IconButton, Segmented, useMedia, useNarrow, type Choice, type IconName } from '../../components/ui';
import { affected, categoriesFor, chosenOn, cover, coverOf, type Scope } from '../../model/apply';
import { makeLookup } from '../../model/lookup';
import { categoryDef, RAISED_BAR, WALL_AREA, type CategoryGroup } from '../../model/categories';
import { canFlip, canTurn, nameOf, OPENING_NAMES } from '../../model/place';
import { isOrdered } from '../../model/stock';
import { cellsArea, facesOf, floorCells, floorName, exactIn, floorsOf, formatIn, shapeArea, shapeBox } from '../../model/structure';
import { COUNTER, counterOf, hasCounter, ownCounter, shapeOf, thingSize } from '../../model/things';
import { outlineOf, surfaceOf } from '../../model/counters';
import { DOOR_THICK } from '../../model/fronts';
import { pieceById } from '../../model/pieces';
import type { Cover, Layout, Option, Project, Room, Target } from '../../model/types';
import { layoutChoices } from '../../textures/pattern';
import { useStore, type Tool } from '../../store';
import { Details } from './Details';
import { SAMPLES } from '../../data/samples';
import { ADDS, Hands, kindsIn, MENU } from './hands';
import { useRig } from './rig';

/** Along the bottom: what you can add, what you have picked, or what is in your hand. The products for it sit underneath. */
export function Bar({ problem }: { problem?: string }) {
  const tool = useStore((s) => s.tool), sel = useStore((s) => s.sel), category = useStore((s) => s.category), touch = !useMedia('(hover: hover) and (pointer: fine)');
  // With a mouse, products are picked from the menu and the arrows change what is in hand. A finger can swap it from here.
  const strip = category && (touch ? !(tool && (tool.kind === 'slide' || tool.kind === 'wall' || tool.kind === 'opening' || (tool.kind === 'thing' && tool.from))) : !tool);
  // Whatever floats above the bar needs to know how tall it is.
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = document.documentElement.style, seen = new ResizeObserver(() => root.setProperty('--bar', `${box.current?.offsetHeight ?? 0}px`));
    seen.observe(box.current!);
    return () => { seen.disconnect(); root.removeProperty('--bar'); };
  }, []);
  return (
    <section className={`build-bar${tool && !touch ? ' held' : ''}`} aria-label="Edit" ref={box}>
      {tool ? (touch ? <HandRow tool={tool} problem={problem} /> : <Held tool={tool} problem={problem} />) : sel ? <PickedRow key={JSON.stringify(sel)} sel={sel} /> : <MenuRow />}
      {strip && <Strip category={category} />}
    </section>
  );
}

function MenuRow() {
  const { hands } = useRig();
  const category = useStore((s) => s.category), group = useStore((s) => s.group), project = useStore((s) => s.project);
  const { setCategory, setGroup } = useStore.getState();
  const narrow = useNarrow(), inside = kindsIn(group), favorites = useStore((s) => s.favorites), all = [...project.catalog, ...SAMPLES];
  const pickGroup = (g: CategoryGroup | null) => { setGroup(g); if (g === 'Other' && kindsIn(g).length < 2) setCategory('Other'); };
  return (
    <div className="bar-row">
      {!(narrow && group) && <div className="bar-set groups" role="group" aria-label="Kinds of thing">
        {MENU.map((g) => <IconButton key={g} size={24} icon={GROUP_ICONS[g]} label={g} pressed={group === g} onClick={() => pickGroup(group === g ? null : g)} />)}
      </div>}
      {!group && favorites.length > 0 && <>
        <span className="bar-rule" />
        <div className="bar-set favorites" role="group" aria-label="Favorites, on the number keys">
          {favorites.map((id, i) => { const o = all.find((x) => x.id === id); return o && <button key={id} className="fav" title={`${i + 1}: ${o.name}`} aria-label={`Favorite ${i + 1}: ${o.name}`} onClick={() => hands.favorite(i)}><OptionThumb option={o} /><kbd>{i + 1}</kbd></button>; })}
        </div>
      </>}
      {group && <>
        {narrow ? <IconButton size={24} icon="left" label="Back" onClick={() => pickGroup(null)} /> : <span className="bar-rule" />}
        <div className="bar-set" role="group" aria-label={group}>
          {group === 'Doors & windows' && <>
            {ADDS.map((k) => <IconButton key={k} size={24} icon={k === 'wall' ? 'wall' : OPENING_ICONS[k]} label={`Add: ${k === 'wall' ? k : OPENING_NAMES[k].toLowerCase()}`} onClick={() => hands.add(k)} />)}
          </>}
          {inside.map((c) => <IconButton key={c} size={24} icon={categoryIcon(c)} label={c} pressed={category === c} onClick={() => setCategory(category === c ? null : c)} />)}
          {group === 'Surfaces' && <IconButton size={24} icon="patch" label="Add: part of a wall with its own finish" onClick={() => hands.use(WALL_AREA, null)} />}
        </div>
        <span className="bar-title">{category ?? group}</span>
      </>}
    </div>
  );
}

/* ---------- Something is picked ---------- */

function describe(p: Project, t: Target): { name: string; note?: string } {
  const lookup = makeLookup(p.catalog), room = 'room' in t ? p.rooms.find((r) => r.id === t.room) : undefined;
  switch (t.kind) {
    case 'thing': {
      const x = p.things.find((q) => q.id === t.id); if (!x) return { name: '' };
      // A cabinet's box is measured on its own, apart from its counter, which is picked by itself, and a stock one's doors too.
      const z = thingSize(x, lookup(x.optionId)), top = ownCounter(x) ? counterOf(x, z).size : undefined, high = hasCounter(x) ? z.h - COUNTER : z.h, doors = pieceById(x.piece) && (shapeOf(x) === 'cabinetBase' || shapeOf(x) === 'cabinetUpper');
      // A spacer is a strip of the cabinets' wood, and an end panel a board of it, cut to what it fills.
      const plain = pieceById(x.piece);
      if (plain?.form === 'spacer' || plain?.form === 'panel') return { name: `${plain.name}, ${nameOf(x, lookup)}`, note: `${exactIn(z.w)} ${plain.form === 'panel' ? 'thick' : 'wide'}, ${exactIn(z.d)} deep, ${exactIn(high)} high, cut to fit` };
      return { name: nameOf(x, lookup), note: `${top || doors ? 'Box ' : ''}${exactIn(z.w)} wide, ${exactIn(z.d)} deep, ${exactIn(high)} ${x.category === 'Skylight' ? 'up to the dome' : 'high'}${doors ? `, doors ${exactIn(DOOR_THICK)} thick` : ''}${isOrdered(x, z) ? ', usually ordered' : ''}` };
    }
    case 'top': {
      // A counter is measured as the whole surface it is part of.
      const x = p.things.find((q) => q.id === t.id), ids = surfaceOf(p, t.id, lookup), o = outlineOf(p, ids, lookup);
      if (!x || !o) return { name: '' };
      const turns = o.edges.length > 4, many = ids.length > 1 ? `One surface over ${ids.length} cabinets${turns ? `, ${o.edges.length} edges` : ''}, ` : '';
      return { name: lookup(x.topId)?.name ?? 'Countertop', note: `${many}${exactIn(o.box.x1 - o.box.x0)} by ${exactIn(o.box.y1 - o.box.y0)}${turns ? ' overall' : ''}, ${exactIn(COUNTER)} thick, ${sqFt(o.area)}` };
    }
    case 'opening': { const o = p.openings.find((q) => q.id === t.id); return o ? { name: lookup(o.optionId)?.name ?? OPENING_NAMES[o.kind], note: `${formatIn(o.w)} wide, ${formatIn(o.h)} high` } : { name: '' }; }
    default: { const c = room && coverOf(room, t), at = t.kind === 'wall' ? 'Wall' : t.kind === 'floor' ? (room ? floorName(room) : 'Floor') : 'Ceiling'; return { name: lookup(c?.optionId)?.name ?? `${at} as it is now`, note: room ? `${at}, ${planeSize(p, t, room)}` : at }; }
  }
}

const sqFt = (sqIn: number) => `${Math.round(sqIn / 144).toLocaleString()} sq ft`;
/** How big a wall, floor or ceiling is, and its area. A wall's leaves out its doors and windows. */
function planeSize(p: Project, t: Target, room: Room): string {
  if (t.kind === 'wall') {
    const f = facesOf(p, room.id).find((x) => x.id === t.face);
    if (!f) return '';
    const long = Math.max(...f.strips.map((s) => s.c1)) - Math.min(...f.strips.map((s) => s.c0)), high = Math.max(...f.strips.flatMap((s) => [s.t0, s.t1])) - Math.min(...f.strips.flatMap((s) => [s.b0, s.b1]));
    return `${formatIn(long)} long, ${formatIn(high)} high, ${sqFt(f.area)}`;
  }
  // A floor in several rooms has one area, and no one length or width that would mean much.
  const floor = t.kind === 'floor' ? floorsOf(p.rooms).find((f) => f.rooms.some((r) => r.id === room.id))?.rooms ?? [] : [];
  if (floor.length > 1) return sqFt(floor.reduce((s, r) => s + cellsArea(floorCells(p, r)), 0));
  const cells = floorCells(p, room), b = cells.length ? { x0: Math.min(...cells.map((c) => c.x0)), x1: Math.max(...cells.map((c) => c.x1)), y0: Math.min(...cells.map((c) => c.y0)), y1: Math.max(...cells.map((c) => c.y1)) } : shapeBox(room.shape);
  return `${formatIn(b.x1 - b.x0)} by ${formatIn(b.y1 - b.y0)}, ${sqFt(cells.length ? cellsArea(cells) : shapeArea(room.shape))}`;
}

const SCOPES: Record<Target['kind'], Partial<Record<Scope, [string, IconName]>>> = {
  wall: { one: ['Only this wall', 'one'], room: ['Every wall in this room', 'walls'], house: ['Every wall in the house', 'house'] },
  // A floor is the same in every room it is in.
  floor: {},
  ceiling: { one: ['Only this room', 'one'], house: ['Every room', 'house'] },
  opening: { one: ['Only this one', 'one'], room: ['All of these in this room', 'walls'], house: ['All of these in the house', 'house'] },
  thing: { one: ['Only this one', 'one'], room: ['All of these in this room', 'walls'], house: ['All of these in the house', 'house'] },
  // A counter goes with every counter it makes one surface with.
  top: { one: ['Only this counter', 'one'], room: ['Every counter in this room', 'walls'], house: ['Every counter in the house', 'house'] },
};

function ScopePicker({ kind, count }: { kind: Target['kind']; count?: (s: Scope) => number }) {
  const scope = useStore((s) => s.scope);
  const { setScope } = useStore.getState();
  let seen = 0;
  const options = Object.entries(SCOPES[kind]).flatMap(([value, [label, icon]]): Choice<Scope>[] => {
    const n = count?.(value as Scope) ?? Infinity;
    if (n !== Infinity && n <= seen) return [];
    seen = n === Infinity ? 0 : n;
    return [{ value: value as Scope, label, icon }];
  });
  return options.length > 1 ? <Segmented<Scope> label="How much to change" value={scope} options={options} onChange={setScope} /> : null;
}

const LAYOUT_ICON: Record<Layout, IconName> = { grid: 'grid', half: 'half', diagonal: 'diagonal', checker: 'checker' };

function PickedRow({ sel }: { sel: Target }) {
  const { hands } = useRig();
  const project = useStore((s) => s.project), category = useStore((s) => s.category);
  const { setCategory, select, edit } = useStore.getState();
  const [details, setDetails] = useState(false);
  const kinds = categoriesFor(project, sel), { name, note } = describe(project, sel), lookup = makeLookup(project.catalog);
  const thing = sel.kind === 'thing' ? project.things.find((t) => t.id === sel.id) : undefined, opening = sel.kind === 'opening' ? project.openings.find((o) => o.id === sel.id) : undefined;
  const c = sel.kind === 'thing' || sel.kind === 'opening' || sel.kind === 'top' ? undefined : coverOf(project.rooms.find((r) => r.id === sel.room)!, sel), option = lookup(c?.optionId);
  const ways = option?.sizeIn ? layoutChoices(option).filter((w) => !w.blocked) : [], way = ways.find((w) => w.layout === (c?.layout ?? 'grid')) ?? ways[0], after = ways[(ways.indexOf(way) + 1) % ways.length];
  return (
    <>
      {details && (thing || opening) && <Details thing={thing} opening={opening} onClose={() => setDetails(false)} />}
      <div className="bar-row picked-row">
        <IconButton size={22} icon="close" label="Let go" onClick={() => select(null)} />
        <span className="bar-name" role="status"><strong>{name}</strong><small>{note}</small></span>
        {kinds.length > 1 && <div className="bar-set kinds" role="group" aria-label="What to change">{kinds.map((k) => <IconButton key={k} size={22} icon={categoryIcon(k)} label={k} pressed={category === k} onClick={() => setCategory(k)} />)}</div>}
        <ScopePicker kind={sel.kind} count={sel.kind === 'thing' || sel.kind === 'opening' ? (s) => affected(project, sel, s).length : undefined} />
        <span className="spacer" />
        <div className={`bar-set actions${thing ? '' : ' few'}`} role="toolbar" aria-label="Actions">
          {thing && <>
            {hands.works(thing.id) && <IconButton size={22} icon="bulb" label="Lights on or off" onClick={() => hands.work(thing.id)} />}
            <IconButton size={22} icon="move" label="Move" disabled={thing.locked} onClick={() => hands.pickUp()} />
            {canTurn(thing) && <IconButton size={22} icon="turn" label="Turn" disabled={thing.locked} onClick={() => hands.turn(45)} />}
            {canFlip(thing) && <IconButton size={22} icon="flip" label="Swap left and right" onClick={() => hands.flip()} />}
            <IconButton size={22} icon="copy" label="Copy" onClick={() => hands.copy()} />
            <IconButton size={22} icon={thing.locked ? 'lock' : 'unlock'} label={thing.locked ? 'Unlock' : 'Lock in place'} pressed={!!thing.locked} onClick={() => edit((p) => { const t = p.things.find((x) => x.id === thing.id)!; if (t.locked) delete t.locked; else t.locked = true; })} />
          </>}
          {opening && <>
            <IconButton size={22} icon="move" label="Move along the wall, or to another one" onClick={() => hands.pickUp()} />
            {hands.opens(opening.id) && <IconButton size={22} icon="doorOpen" label="Open or shut" onClick={() => hands.work(opening.id)} />}
            {(opening.kind === 'door' || (opening.kind === 'window' && !opening.sloped)) && <IconButton size={22} icon="flip" label="Open it another way" onClick={() => hands.flip()} />}
            <IconButton size={22} icon="copy" label="Copy" onClick={() => hands.copy()} />
          </>}
          {sel.kind === 'wall' && <IconButton size={22} icon="move" label="Slide this wall" onClick={() => hands.pickUp()} />}
          {way && after !== way && <IconButton size={22} icon={LAYOUT_ICON[way.layout]} label={`${way.label}. Change to ${after.label.toLowerCase()}`} onClick={() => hands.relay()} />}
          {option && (option.sizeIn || option.gen || option.textureId) && <IconButton size={22} icon="turn" label="Turn the pattern" pressed={!!c?.turned} onClick={() => hands.turn(90)} />}
          {c?.layout === 'checker' && option && <SecondTile sel={sel} option={option} altId={c.altOptionId} />}
          {option && <IconButton size={22} icon="paint" label={`Use ${option.name} somewhere else`} onClick={() => hands.copy()} />}
          {(thing || opening) && <IconButton size={22} icon="ruler" label="Size and details" pressed={details} onClick={() => setDetails(!details)} />}
          {(thing || opening) && <IconButton size={22} icon="trash" className="danger" label="Take out" disabled={thing?.locked} onClick={() => hands.remove()} />}
          {sel.kind === 'wall' && <IconButton size={22} icon="wallOut" className="danger" label="Take out this wall" onClick={() => hands.remove()} />}
        </div>
      </div>
    </>
  );
}

/** Steps through the tiles that could make the other color of a checkerboard. */
function SecondTile({ sel, option, altId }: { sel: Target; option: Option; altId?: string }) {
  const project = useStore((s) => s.project), scope = useStore((s) => s.scope);
  const { edit } = useStore.getState();
  const fits = Hands.options(project, option.category).filter((o): o is Option => !!o && o.id !== option.id && o.sizeIn?.w === option.sizeIn?.w && o.sizeIn?.h === option.sizeIn?.h);
  const now = fits.findIndex((o) => o.id === altId), next = fits[now + 1];
  if (!fits.length) return null;
  return (
    <button type="button" className="icon-btn second-tile" aria-label={`Second tile: ${fits[now]?.name ?? 'darker'}. Change`} title={`Second tile: ${fits[now]?.name ?? 'darker'}`} onClick={() => edit((p) => cover(p, sel, scope, (was) => { const n: Cover = { ...was!, altOptionId: next?.id }; if (!next) delete n.altOptionId; return n; }))}>
      {fits[now] ? <OptionThumb option={fits[now]} /> : <Icon name="checker" size={22} />}
    </button>
  );
}

/* ---------- Something is in hand ---------- */

function HandRow({ tool, problem }: { tool: Tool; problem?: string }) {
  const { hands } = useRig();
  const project = useStore((s) => s.project), narrow = useNarrow();
  const lookup = makeLookup(project.catalog);
  const name = tool.kind === 'thing' ? nameOf(tool.thing, lookup) : tool.kind === 'opening' ? OPENING_NAMES[tool.opening.kind] : tool.kind === 'wall' ? 'New wall' : tool.kind === 'slide' ? 'Wall' : lookup(tool.optionId)?.name ?? 'As it is now';
  const brush = tool.kind === 'brush', away = !!problem?.startsWith('Point'), turns = tool.kind === 'thing' ? canTurn(tool.thing) : tool.kind === 'wall' || (tool.kind === 'opening' && tool.opening.kind === 'door');
  return (
    <div className="bar-row hand-row">
      <IconButton size={22} icon="close" label={brush ? 'Put it away' : 'Cancel'} onClick={() => hands.cancel()} />
      <span className="bar-name" role="status"><strong>{name}</strong><small className={problem && !away ? 'bad' : ''}>{problem ?? (brush ? 'Tap where it goes' : 'Tap or drag')}</small></span>
      {brush && <ScopePicker kind={tool.category === 'Floor' ? 'floor' : categoryDef(tool.category).kind === 'surface' && tool.category !== 'Ceiling' ? 'wall' : 'ceiling'} />}
      <span className="spacer" />
      <div className="bar-set actions" role="toolbar" aria-label="Actions">
        {tool.kind === 'wall' && <Lengths tool={tool} />}
        {turns && <IconButton size={22} icon={tool.kind === 'opening' ? 'flip' : 'turn'} label={tool.kind === 'opening' ? 'Hinge on the other side' : 'Turn'} onClick={() => hands.turn(45)} />}
        {(tool.kind === 'thing' || tool.kind === 'opening') && tool.from && <IconButton size={22} icon="trash" className="danger" label="Take out" onClick={() => hands.remove()} />}
        {!brush && <button className={`btn primary${problem ? ' anyway' : ''}`} disabled={away} onClick={() => hands.commit(false, true)} aria-label={problem && !away ? 'Put it here anyway' : 'Put it here'} title={problem && !away ? 'Put it here anyway' : 'Put it here'}><Icon name={problem && !away ? 'warn' : 'check'} size={22} />{!narrow && (problem && !away ? 'Anyway' : 'Here')}</button>}
      </div>
    </div>
  );
}

/** With a mouse, only what is in hand and anything wrong with where it is. The keys do the rest. */
function Held({ tool, problem }: { tool: Tool; problem?: string }) {
  const project = useStore((s) => s.project), lookup = makeLookup(project.catalog);
  const name = tool.kind === 'thing' ? nameOf(tool.thing, lookup) : tool.kind === 'opening' ? OPENING_NAMES[tool.opening.kind] : tool.kind === 'wall' ? `New wall, ${formatIn(tool.length)}` : tool.kind === 'slide' ? 'Wall' : lookup(tool.optionId)?.name ?? 'As it is now';
  const size = tool.kind === 'thing' ? thingSize(tool.thing, lookup(tool.thing.optionId)) : tool.kind === 'opening' ? { w: tool.opening.w, h: tool.opening.h } : undefined;
  return (
    <div className="bar-row hand-row" role="status">
      <span className="bar-name"><strong>{name}</strong><small className={problem && !problem.startsWith('Point') ? 'bad' : ''}>{problem ? (problem.startsWith('Point') ? problem : `${problem.replace(/\.?$/, '.')} E again to set it down anyway.`) : (size && ('d' in size ? `${exactIn(size.w)} wide, ${exactIn(size.d)} deep, ${exactIn(size.h)} high` : `${formatIn(size.w)} wide, ${formatIn(size.h)} high`))}</small></span>
    </div>
  );
}

/** Longer and shorter, a foot at a time. */
function Lengths({ tool }: { tool: Extract<Tool, { kind: 'wall' }> }) {
  const { hold } = useStore.getState(), put = (by: number) => hold({ ...tool, length: Math.max(12, Math.min(480, tool.length + by)) });
  return <><IconButton size={20} icon="minus" label="Shorter" onClick={() => put(-12)} /><span className="wall-length">{formatIn(tool.length)}</span><IconButton size={20} icon="plus" label="Longer" onClick={() => put(12)} /></>;
}

/* ---------- Products ---------- */

function Strip({ category }: { category: string }) {
  const { hands } = useRig();
  const project = useStore((s) => s.project), sel = useStore((s) => s.sel), tool = useStore((s) => s.tool);
  const { open } = useStore.getState();
  const box = useRef<HTMLDivElement>(null), kind = categoryDef(category).kind;
  const all = Hands.options(project, category), onSel = !!sel && categoriesFor(project, sel).includes(category);
  const list = kind === 'object' && !onSel && all.some((o) => o) ? all.filter((o) => o) : all;
  const asked = category === WALL_AREA ? 'Accent wallpaper' : category === RAISED_BAR ? 'Countertop' : category;
  const now = tool ? (tool.kind === 'brush' ? tool.optionId : tool.kind === 'thing' ? tool.thing.optionId : undefined) : onSel ? chosenOn(project, sel!, category) : undefined;
  const isOn = (o: Option | null) => now !== undefined && (o?.id ?? null) === now;
  const at = list.findIndex(isOn), mine = new Set(project.catalog.map((o) => o.id));
  useEffect(() => { if (at >= 0) box.current?.children[at]?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }, [at, category]);
  useEffect(() => { if (at < 0) box.current?.scrollTo({ left: 0 }); }, [category]);
  // A mouse wheel moves the strip sideways.
  useEffect(() => {
    const el = box.current!, f = (e: WheelEvent) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); el.scrollLeft += e.deltaY; } };
    el.addEventListener('wheel', f, { passive: false });
    return () => el.removeEventListener('wheel', f);
  }, []);
  return (
    <div className="strip-box" ref={box} role="group" aria-label={category}>
      {list.map((o) => (
        <div key={o?.id ?? 'now'} className="swatch-cell">
          <button type="button" className="swatch" aria-pressed={isOn(o)} title={o?.name ?? 'As it is now'} onClick={() => hands.use(category, o)}>
            {o ? <OptionThumb option={o} /> : <span className="thumb as-is"><Icon name="undo" size={22} /></span>}
            <span>{o?.name ?? 'As it is now'}</span>
          </button>
          {o && mine.has(o.id) && <button type="button" className="swatch-edit" aria-label={`Change ${o.name}`} title={`Change ${o.name}`} onClick={() => open({ kind: 'edit', id: o.id })}><Icon name="edit" size={13} /></button>}
        </div>
      ))}
      {(asked === 'Wall paint' || asked === 'Ceiling') && <button type="button" className="swatch" onClick={() => open({ kind: 'mixer' })}><span className="thumb as-is"><Icon name="mixer" size={24} /></span><span>Mix a paint</span></button>}
      <button type="button" className="swatch" onClick={() => open({ kind: 'edit', id: null, category: asked })}><span className="thumb as-is"><Icon name="plus" size={22} /></span><span>Add a product</span></button>
    </div>
  );
}
