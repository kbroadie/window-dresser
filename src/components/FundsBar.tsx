import { useMemo, useState } from 'react';
import { computeBudget, houseBudget, usd, usd0 } from '../model/budget';
import { useRoom, useStore } from '../store';
import { Segmented } from './ui';

export function useBudget() {
  const project = useStore((s) => s.project);
  return useMemo(() => computeBudget(project), [project]);
}

/** Always on screen: what's left, what's spent. */
export function FundsBar() {
  const [scope, setScope] = useState<'room' | 'house'>('room');
  const project = useStore((s) => s.project);
  const open = useStore((s) => s.open);
  const room = useRoom();
  const budget = useBudget();
  const inRoom = scope === 'room';
  const subtotal = inRoom ? (budget.byRoom[room.id] ?? 0) : budget.subtotal;
  const tax = subtotal * project.settings.taxPct / 100;
  const total = subtotal + tax;
  const ceiling = inRoom ? (room.budget ?? 0) : houseBudget(project);
  const left = ceiling - total;
  const used = ceiling ? Math.min(1, total / ceiling) : 0;
  return (
    <footer className="funds">
      <Segmented label="Budget for" value={scope} onChange={setScope} options={[{ value: 'room', label: 'Room' }, { value: 'house', label: 'House' }]} />
      <div className="funds-main" aria-live="polite">
        <span className="funds-label">{!ceiling ? 'Total so far' : left < 0 ? 'Over budget' : 'Left to spend'}</span>
        <strong className={ceiling && left < 0 ? 'over' : ''} data-testid="funds">{usd0(ceiling ? Math.abs(left) : total)}</strong>
      </div>
      <div className="meter" role="img" aria-label={ceiling ? `${usd(total)} of ${usd(ceiling)} used` : 'No budget set'}>
        <span style={{ width: `${used * 100}%` }} className={left < 0 ? 'over' : ''} />
      </div>
      <dl>
        <div><dt>Subtotal</dt><dd>{usd(subtotal)}</dd></div>
        <div><dt>Tax {project.settings.taxPct}%</dt><dd>{usd(tax)}</dd></div>
        <div className="sum"><dt>Total</dt><dd data-testid="total">{usd(total)}</dd></div>
      </dl>
      <button className="btn on-dark" onClick={() => open({ kind: 'budget' })}>Budget<span className="wide-only"> details</span></button>
    </footer>
  );
}
