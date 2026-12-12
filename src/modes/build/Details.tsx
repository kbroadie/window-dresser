import { WALL_AREA } from '../../model/categories';
import { useMemo } from 'react';
import { Icon, IconButton, NumberField, Stepper } from '../../components/ui';
import { makeLookup } from '../../model/lookup';
import { isStocked, MOST_OVER, toStock, withOverhang } from '../../model/stock';
import { blockedBy } from '../../model/place';
import { hasCounter, middle, mountOf, overhangOf, thingSize } from '../../model/things';
import type { Opening, Overhang, Thing } from '../../model/types';
import { useStore } from '../../store';

/** Exact numbers for whatever is picked. */
export function Details({ thing, opening, onClose }: { thing?: Thing; opening?: Opening; onClose: () => void }) {
  const catalog = useStore((s) => s.project.catalog), lookup = useMemo(() => makeLookup(catalog), [catalog]);
  const { open } = useStore.getState();
  const option = lookup(thing?.optionId ?? opening?.optionId), own = option && catalog.some((o) => o.id === option.id);
  return (
    <div className="details" role="group" aria-label="Size and details">
      <div className="details-head">
        <h2>Size</h2>
        <span className="icons">
          {own && <IconButton icon="edit" label={`Edit ${option.name}`} onClick={() => open({ kind: 'edit', id: option.id })} />}
          <IconButton icon="close" label="Close" onClick={onClose} />
        </span>
      </div>
      {thing && <ThingSize t={thing} />}
      {opening && <OpeningSize o={opening} />}
    </div>
  );
}

function ThingSize({ t }: { t: Thing }) {
  const catalog = useStore((s) => s.project.catalog), lookup = useMemo(() => makeLookup(catalog), [catalog]);
  const { edit } = useStore.getState(), option = lookup(t.optionId), z = thingSize(t, option), mount = mountOf(t), own = t.custom && t.category !== WALL_AREA && option && (option.sizeIn || option.depthIn);
  const change = (f: (x: Thing) => void, key: string) => edit((p) => f(p.things.find((x) => x.id === t.id)!), `size-${t.id}-${key}`);
  const resize = (x: Thing, k: 'w' | 'd' | 'h', n: number) => {
    const keep = middle(x, z.d);
    x.size = { ...z, [k]: n }; x.custom = true;
    // Cabinets and appliances come only in real sizes, and a long run is made up of real boxes.
    if (isStocked(x)) { const s = toStock(x, x.size); x.size = s.size; if (s.boxes) x.boxes = s.boxes; else delete x.boxes; if (s.deep !== undefined) x.deep = s.deep; }
    // Something in the open grows from its middle, and something on a wall grows away from it.
    if (k === 'd' && mount === 'ceiling') { const m = middle(x, n); x.x += keep.x - m.x; x.y += keep.y - m.y; }
  };
  const size = (k: 'w' | 'd' | 'h', n: number | undefined) => {
    if (!n || n === z[k]) return;
    // A size that would run into something isn't taken.
    const p = useStore.getState().project, x = structuredClone(p.things.find((q) => q.id === t.id)!);
    resize(x, k, n);
    const hit = blockedBy({ ...p, things: p.things.map((q) => (q.id === x.id ? x : q)) }, x, lookup);
    if (hit) { useStore.getState().say(hit); return; }
    change((q) => resize(q, k, n), k);
  };
  const over = overhangOf(t), hang = (side: keyof Overhang, n: number | undefined) => {
    if (n === undefined || n === over[side]) return;
    const p = useStore.getState().project, x = withOverhang(t, side, n), hit = blockedBy({ ...p, things: p.things.map((q) => (q.id === x.id ? x : q)) }, x, lookup);
    if (hit) { useStore.getState().say(hit); return; }
    change((q) => { q.over = x.over; }, `over-${side}`);
  };
  return (
    <>
      <div className="nums">
        <NumberField lazy required label="Wide" suffix="in." min={0.5} max={600} value={z.w} onChange={(n) => size('w', n)} />
        {t.category !== 'Wall area' && <NumberField lazy required label="Deep" suffix="in." min={0.1} max={600} value={z.d} onChange={(n) => size('d', n)} />}
        {t.category !== 'Rug' && <NumberField lazy required label={t.category === 'Skylight' ? 'Up to the dome' : 'High'} suffix="in." min={0.5} max={200} value={z.h} onChange={(n) => size('h', n)} />}
        {mount !== 'ceiling' && <NumberField lazy required label="Off the floor" suffix="in." max={200} value={t.elev} onChange={(n) => n !== undefined && change((x) => { x.elev = n; }, 'elev')} />}
      </div>
      {hasCounter(t) && <>
        <span className="field-label">Counter past the cabinet</span>
        <div className="nums">
          {(['left', 'right', 'front', 'back'] as const).map((side) => <NumberField key={side} lazy required label={side[0].toUpperCase() + side.slice(1)} suffix="in." max={MOST_OVER} value={over[side]} onChange={(n) => hang(side, n)} />)}
        </div>
      </>}
      {(mount === 'wall' || mount === 'ceiling') && !['Wall area', 'Tub surround', 'Skylight'].includes(t.category) && (
        <div className="nums">
          <div className="field"><span className="field-label">How many</span><Stepper label="How many" min={1} max={12} value={t.repeat?.count} auto={1} onChange={(n) => change((x) => { if (!n || n < 2) delete x.repeat; else x.repeat = { count: n, spacing: x.repeat?.spacing ?? Math.max(12, Math.ceil(z.w * 2)) }; }, 'count')} /></div>
          {t.repeat && <NumberField lazy required label="Apart" suffix="in." min={1} max={240} value={t.repeat.spacing} hint="Center to center" onChange={(n) => n && change((x) => { x.repeat!.spacing = n; }, 'apart')} />}
        </div>
      )}
      {own && <button className="btn" onClick={() => change((x) => { delete x.custom; }, 'own')}><Icon name="undo" size={16} /> Use the product's own size</button>}
    </>
  );
}

function OpeningSize({ o }: { o: Opening }) {
  const { edit } = useStore.getState();
  const change = (f: (x: Opening) => void, key: string) => edit((p) => f(p.openings.find((x) => x.id === o.id)!), `size-${o.id}-${key}`);
  return (
    <div className="nums">
      <NumberField lazy required label="Wide" suffix="in." min={6} max={400} value={o.w} onChange={(n) => n && change((x) => { x.at += (x.w - n) / 2; x.w = n; }, 'w')} />
      {!o.sloped && <NumberField lazy required label="High" suffix="in." min={6} max={140} value={o.h} onChange={(n) => n && change((x) => { x.h = n; }, 'h')} />}
      {o.kind === 'window' && <NumberField lazy required label="Off the floor" suffix="in." max={130} value={o.sill} onChange={(n) => n !== undefined && change((x) => { x.sill = n; }, 'sill')} />}
    </div>
  );
}
