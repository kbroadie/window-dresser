import { useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { Dialog, Icon, IconButton } from '../components/ui';
import { newId } from '../io/schema';
import { across, ends, facingFrom, lineOfSight, planned, readLength, report, roomFaces, spanOfFace } from '../model/measured';
import { ceilingAt, isFlat, roomAt, shapeBox, type Face } from '../model/structure';
import type { FieldMeasure, Project } from '../model/types';
import { turnBox, upright } from '../render/turn';
import { useStore } from '../store';

/** Off by more than this, in inches, and a measure is marked. */
const CLOSE = 0.5;

const keyOf = (f: Face) => `${f.room}|${f.id}`;
/** Which side of the room a wall is on. North is down the plan, so a room north of its wall has it on the south. */
const sideOf = (f: Face) => (isFlat(f.wall) ? (f.side === '+' ? 'south' : 'north') : f.side === '+' ? 'east' : 'west');
/** To the nearest sixteenth of an inch, as a laser reads it: 168 1/4". */
const fine = (n: number) => {
  const sixteenths = Math.round(Math.abs(n) * 16), whole = Math.floor(sixteenths / 16), part = sixteenths % 16, g = part ? [8, 4, 2, 1].find((d) => part % d === 0)! : 1;
  return `${n < 0 ? '-' : ''}${whole || !part ? whole : ''}${part ? `${whole ? ' ' : ''}${part / g}/${16 / g}` : ''}"`;
};
const feet = (n: number) => `${Math.floor(Math.round(n * 16) / 192)}' ${fine(n - Math.floor(Math.round(n * 16) / 192) * 12)}`;

/** A floor plan to type in distances measured with a laser: wall to the wall across from it, or floor to ceiling. */
export function MeasuredDialog({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project), turn = useStore((s) => s.turn), list = project.measured ?? [];
  const [from, setFrom] = useState<Face>();
  const [draft, setDraft] = useState<FieldMeasure>();
  const [typed, setTyped] = useState('');
  const plan = useRef<SVGGElement>(null);
  const all = useMemo(() => roomFaces(project), [project]), byKey = useMemo(() => new Map(all.map((f) => [keyOf(f), f])), [all]);
  const targets = useMemo(() => new Set(from ? facingFrom(project, from).map(keyOf) : []), [project, from]);
  const rooms = project.rooms.filter((r) => r.shape.length), b = shapeBox(rooms.flatMap((r) => r.shape)), box = turnBox(b.x0 - 24, b.y0 - 24, b.x1 - b.x0 + 48, b.y1 - b.y0 + 48, turn);
  const name = (room: string) => project.rooms.find((r) => r.id === room)?.name ?? room;
  const title = (m: FieldMeasure) => {
    if (m.kind === 'height') return `${name(m.room)}, floor to ceiling`;
    const a = byKey.get(`${m.a.room}|${m.a.face}`), bb = byKey.get(`${m.b.room}|${m.b.face}`);
    return a && bb ? (a.room === bb.room ? `${name(a.room)}, ${sideOf(a)} wall to ${sideOf(bb)} wall` : `${name(a.room)} ${sideOf(a)} wall to ${name(bb.room)} ${sideOf(bb)} wall`) : 'A wall that is gone';
  };
  const save = (next: FieldMeasure[]) => useStore.getState().edit((p: Project) => { p.measured = next; });

  /** Where a click on the plan is, in plan inches. */
  const spot = (e: MouseEvent) => {
    const g = plan.current, m = g?.getScreenCTM();
    if (!g || !m) return undefined;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  const startDraft = (m: FieldMeasure) => { setDraft(m); setTyped(''); setFrom(undefined); };
  const pickFace = (f: Face) => {
    if (draft) return;
    if (!from || from === f) { setFrom(from === f ? undefined : f); return; }
    const along = lineOfSight(project, from, f);
    if (along === undefined) { setFrom(f); return; }
    startDraft({ id: newId('measure'), kind: 'across', a: { room: from.room, face: from.id }, b: { room: f.room, face: f.id }, along, model: across(from, f), length: 0 });
  };
  const pickRoom = (e: MouseEvent) => {
    if (draft || from) { setFrom(undefined); return; }
    const at = spot(e), room = at && roomAt(project.rooms, at.x, at.y), top = at && ceilingAt(project, at.x, at.y);
    if (!at || !room || !top) return;
    startDraft({ id: newId('measure'), kind: 'height', room: room.id, x: Math.round(at.x), y: Math.round(at.y), model: top, length: 0 });
  };
  const value = readLength(typed);
  const keep = () => { if (!draft || value === undefined) return; save([...list, { ...draft, length: Math.round(value * 1000) / 1000 }]); setDraft(undefined); setTyped(''); };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); keep(); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setDraft(undefined); }
  };
  const copy = async () => { await navigator.clipboard.writeText(report(project, list, name)); useStore.getState().say(`Copied ${list.length} measure${list.length === 1 ? '' : 's'}. Paste them where the plan gets worked out again.`); };
  const say = draft ? 'Type what the laser reads, then Enter. Inches unless you say: 168 1/2, 14\' 0.5", 14.04 ft or 4.28 m.'
    : from ? 'Now click the wall the laser hits. The green ones face it with nothing in the way.' : 'Click the side of a wall where the laser sits, or click inside a room for floor to ceiling.';

  const line = (m: FieldMeasure, cls: string) => {
    const e = ends(project, m);
    if (!e) return null;
    const [[x0, y0], [x1, y1]] = e, now = planned(project, m), mid = [(x0 + x1) / 2, (y0 + y1) / 2] as const, label = m.length ? fine(m.length) : fine(m.model);
    const off = m.length && now !== undefined && Math.abs(m.length - now) > CLOSE;
    return (
      <g key={m.id} className={`${cls}${off ? ' off' : ''}`}>
        {m.kind === 'height' ? <circle cx={x0} cy={y0} r={6} /> : <line x1={x0} y1={y0} x2={x1} y2={y1} />}
        <text x={mid[0]} y={mid[1] + (m.kind === 'height' ? -10 : 0)} transform={upright(mid[0], mid[1], turn)} textAnchor="middle" dominantBaseline="middle">{label}</text>
      </g>
    );
  };

  return (
    <Dialog title="Measured" size="wide" onClose={onClose}>
      <div className="measured">
        <svg className="measured-plan" viewBox={box.viewBox} role="group" aria-label="Floor plan. Click a wall, then the wall across from it, or inside a room.">
          <g ref={plan} transform={box.transform}>
            {rooms.map((r) => <polygon key={r.id} className="m-room" points={r.shape.map((p) => p.join(',')).join(' ')} onClick={pickRoom} />)}
            {project.walls.map((w) => { const flat = isFlat(w), [x0, x1] = [Math.min(w.a[0], w.b[0]), Math.max(w.a[0], w.b[0])], [y0, y1] = [Math.min(w.a[1], w.b[1]), Math.max(w.a[1], w.b[1])];
              return <rect key={w.id} className="m-wall" x={flat ? x0 : x0 - w.t / 2} y={flat ? y0 - w.t / 2 : y0} width={flat ? x1 - x0 : w.t} height={flat ? w.t : y1 - y0} />; })}
            {rooms.map((r) => { const [x, y] = [(Math.min(...r.shape.map((p) => p[0])) + Math.max(...r.shape.map((p) => p[0]))) / 2, (Math.min(...r.shape.map((p) => p[1])) + Math.max(...r.shape.map((p) => p[1]))) / 2];
              return <text key={r.id} className="m-name" x={x} y={y} transform={upright(x, y, turn)} textAnchor="middle">{r.name}</text>; })}
            {all.map((f) => {
              const [c0, c1] = spanOfFace(f), n = f.at + (f.side === '+' ? 5 : -5), k = keyOf(f), state = from && keyOf(from) === k ? 'from' : targets.has(k) ? 'to' : from ? 'dim' : '';
              const [x0, y0, x1, y1] = isFlat(f.wall) ? [c0 + 4, n, c1 - 4, n] : [n, c0 + 4, n, c1 - 4];
              return (
                <g key={k} className={`m-face ${state}`} role="button" aria-label={`${name(f.room)}, ${sideOf(f)} wall`} onClick={(e) => { e.stopPropagation(); pickFace(f); }}>
                  <line className="m-hit" x1={x0} y1={y0} x2={x1} y2={y1} /><line x1={x0} y1={y0} x2={x1} y2={y1} />
                </g>
              );
            })}
            {list.map((m) => line(m, 'm-measure'))}
            {draft && line(draft, 'm-measure draft')}
          </g>
        </svg>
        <aside className="measured-side">
          <p className="measured-say">{say}</p>
          {draft && (
            <div className="measured-entry">
              <strong>{title(draft)}</strong>
              <small>The plan says {fine(draft.model)}, or {feet(draft.model)}.</small>
              <div className="measured-type">
                <input autoFocus value={typed} placeholder={fine(draft.model).replace('"', '')} aria-label="What the laser reads" onChange={(e) => setTyped(e.target.value)} onKeyDown={onKey} />
                <IconButton size={20} icon="check" label="Keep it (Enter)" disabled={value === undefined} onClick={keep} />
                <IconButton size={20} icon="close" label="Not this one (Esc)" onClick={() => setDraft(undefined)} />
              </div>
              {typed && <small>{value === undefined ? 'That can\'t be read as a length.' : `${fine(value)}: ${Math.abs(value - draft.model) <= CLOSE ? 'the plan has it right' : `${fine(Math.abs(value - draft.model))} ${value > draft.model ? 'more' : 'less'} than the plan`}.`}</small>}
            </div>
          )}
          <ol className="measured-list">
            {list.map((m) => {
              const now = planned(project, m), off = now === undefined ? undefined : m.length - now;
              return (
                <li key={m.id} className={off !== undefined && Math.abs(off) > CLOSE ? 'off' : ''}>
                  <span><strong>{title(m)}</strong><small>Measured {fine(m.length)}{now !== undefined && `, plan ${fine(now)}${Math.abs(off!) > CLOSE ? `, off by ${fine(Math.abs(off!))}` : ''}`}</small></span>
                  <IconButton size={18} icon="trash" label="Take it out" onClick={() => save(list.filter((x) => x.id !== m.id))} />
                </li>
              );
            })}
          </ol>
          {!list.length && !draft && <p className="measured-none"><Icon name="ruler" size={18} /> Nothing measured yet.</p>}
          <IconButton className="measured-copy" size={20} icon="copy" label="Copy every measure, to work the plan out again from them" disabled={!list.length} onClick={() => void copy()} />
        </aside>
      </div>
    </Dialog>
  );
}
