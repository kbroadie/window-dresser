import { useBudget } from '../components/FundsBar';
import { STATUSES } from '../components/icons';
import { OptionThumb } from '../components/OptionThumb';
import { priceText, sizeText } from '../components/ProductCard';
import { Dialog, IconButton, NumberField, Stepper } from '../components/ui';
import { houseBudget, usd } from '../model/budget';
import { categoryRank } from '../model/categories';
import type { Option, Settings } from '../model/types';
import { useStore } from '../store';

const setSetting = <K extends keyof Settings>(k: K, v: Settings[K]) =>
  useStore.getState().edit((p) => { if (v === undefined) delete p.settings[k]; else p.settings[k] = v; }, `set-${k}`);

export function BudgetDialog({ onClose }: { onClose: () => void }) {
  const project = useStore((s) => s.project);
  const { edit, open } = useStore.getState();
  const b = useBudget();
  const ceiling = houseBudget(project);
  const roomName = (id: string) => project.rooms.find((r) => r.id === id)?.name ?? '';
  const lines = [...b.lines].sort((x, y) => categoryRank(x.option.category) - categoryRank(y.option.category));
  return (
    <Dialog title="Budget" size="wide" onClose={onClose}>
      <div className="totals">
        <div><span>Subtotal</span><strong>{usd(b.subtotal)}</strong></div>
        <div><span>Tax</span><strong>{usd(b.tax)}</strong></div>
        <div><span>Total</span><strong>{usd(b.total)}</strong></div>
        <div><span>Ordered or installed</span><strong>{usd(b.committed)}</strong></div>
        <div><span>{ceiling && b.total > ceiling ? 'Over budget' : 'Left'}</span><strong className={ceiling && b.total > ceiling ? 'over' : ''}>{ceiling ? usd(Math.abs(ceiling - b.total)) : 'No budget set'}</strong></div>
      </div>
      <div className="nums">
        <NumberField label="Sales tax" suffix="%" max={100} value={project.settings.taxPct} required onChange={(n) => n !== undefined && setSetting('taxPct', n)} />
        <NumberField label="Extra for waste" suffix="%" max={100} value={project.settings.wastePct} required onChange={(n) => n !== undefined && setSetting('wastePct', n)} />
        <div className="field"><span className="field-label">Coats of paint</span><Stepper label="Coats of paint" min={1} max={10} value={project.settings.paintCoats} auto={2} onChange={(n) => setSetting('paintCoats', n ?? 2)} /></div>
        <NumberField label="Whole-house budget" prefix="$" chars={8} value={project.settings.budget} placeholder={String(project.rooms.reduce((a, r) => a + (r.budget ?? 0), 0))} onChange={(n) => setSetting('budget', n)} hint={project.settings.budget === undefined ? 'Adds up the room budgets until you set one.' : undefined} />
      </div>
      <h3>Rooms</h3>
      <div className="table-wrap"><table className="rooms">
        <thead><tr><th scope="col">Room</th><th scope="col">With tax</th><th scope="col">Budget</th><th scope="col">Left</th><th scope="col"><span className="sr">Looks</span></th></tr></thead>
        <tbody>{project.rooms.map((r) => {
          const t = (b.byRoom[r.id] ?? 0) * (1 + project.settings.taxPct / 100);
          return <tr key={r.id}><th scope="row">{r.name}</th><td>{usd(t)}</td>
            <td className="own"><NumberField bare label={`Budget for ${r.name}, tax included`} prefix="$" chars={7} value={r.budget} placeholder="None" onChange={(n) => edit((p) => { const x = p.rooms.find((y) => y.id === r.id)!; if (n === undefined) delete x.budget; else x.budget = n; }, `budget-${r.id}`)} /></td>
            <td className={r.budget && t > r.budget ? 'over' : ''}>{r.budget ? usd(r.budget - t) : ''}</td>
            <td><IconButton icon="layers" label={`Compare what looks cost for ${r.name}`} onClick={() => open({ kind: 'looks', roomId: r.id })} /></td></tr>;
        })}</tbody>
      </table></div>
      <h3>Shopping list</h3>
      <p className="hint">Flooring and paint are added up across rooms, then rounded up once. Change a quantity to set your own, or clear it to go back.</p>
      <div className="table-wrap"><table className="lines">
        <thead><tr><th scope="col">Product</th><th scope="col">Price</th><th scope="col">Quantity</th><th scope="col">Cost</th></tr></thead>
        <tbody>{lines.map((l) => (
          <tr key={l.option.id}>
            <th scope="row">
              <button className="link" onClick={() => open({ kind: 'edit', id: l.option.id })}>{l.option.name}</button>
              <span className="meta">{[l.rooms.map((r) => roomName(r.roomId)).join(', '), l.sqFt && `${Math.round(l.sqFt)} sq ft`, STATUSES.find((s) => s.value === l.option.status)?.label].filter(Boolean).join(' · ')}</span>
              {l.issue && <span className="tag warn">{l.issue}</span>}
            </th>
            <td>{usd(l.option.price)}</td>
            <td className="qty"><Stepper label={`Quantity of ${l.option.name}`} value={project.qtyOverrides[l.option.id]} auto={l.autoQty} unit={l.option.unit === 'each' ? undefined : l.option.unit} onChange={(n) => edit((p) => { if (n === undefined) delete p.qtyOverrides[l.option.id]; else p.qtyOverrides[l.option.id] = n; }, `qty-${l.option.id}`)} /></td>
            <td>{usd(l.cost)}</td>
          </tr>
        ))}</tbody>
      </table></div>
      {!lines.length && <p className="empty">Nothing chosen yet.</p>}
    </Dialog>
  );
}

export function CompareProducts({ onClose }: { onClose: () => void }) {
  const ids = useStore((s) => s.compareIds);
  const catalog = useStore((s) => s.project.catalog);
  const { open } = useStore.getState();
  const items = ids.map((id) => catalog.find((o) => o.id === id)).filter((o): o is Option => !!o);
  const perSqFt = (o: Option) => (o.sqFtPerUnit ? `${usd(o.price / o.sqFtPerUnit)} / sq ft` : '');
  const rows: [string, (o: Option) => string | undefined][] = [
    ['Price', priceText], ['By area', perSqFt], ['Size', sizeText], ['Category', (o) => o.category], ['Store', (o) => o.store], ['Brand', (o) => o.brand],
    ['Model', (o) => o.model], ['Status', (o) => STATUSES.find((s) => s.value === o.status)?.label], ['Notes', (o) => o.notes], ['Price from', (o) => o.priceAsOf],
  ];
  return (
    <Dialog title="Compare products" size="wide" onClose={() => { onClose(); }} footer={<><button className="btn" onClick={() => { useStore.setState({ compareIds: [] }); onClose(); }}>Clear comparison</button><span className="spacer" /><button className="btn primary" onClick={onClose}>Done</button></>}>
      <div className="table-wrap"><table className="compare">
        <thead><tr><td />{items.map((o) => <th scope="col" key={o.id}><OptionThumb option={o} /><button className="link" onClick={() => open({ kind: 'edit', id: o.id })}>{o.name}</button></th>)}</tr></thead>
        <tbody>{rows.filter(([, f]) => items.some((o) => f(o))).map(([label, f]) => <tr key={label}><th scope="row">{label}</th>{items.map((o) => <td key={o.id}>{f(o)}</td>)}</tr>)}</tbody>
      </table></div>
    </Dialog>
  );
}

