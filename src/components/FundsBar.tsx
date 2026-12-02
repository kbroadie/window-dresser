import { useMemo } from 'react';
import { computeBudget, houseBudget, usd, usd0 } from '../model/budget';
import { useRoom, useStore } from '../store';
import { Icon, Segmented, useNarrow } from './ui';

export function useBudget() {
  const project = useStore((s) => s.project);
  return useMemo(() => computeBudget(project), [project]);
}

/** Always on screen: what's left, what's spent. Room and House also switch what Build shows. */
export function FundsBar() {
  const project = useStore((s) => s.project);
  const mode = useStore((s) => s.mode);
  const house = useStore((s) => s.house);
  const { open, setHouse } = useStore.getState();
  const narrow = useNarrow();
  const room = useRoom();
  const budget = useBudget();
  const inRoom = mode === 'build' && !house;
  const subtotal = inRoom ? (budget.byRoom[room.id] ?? 0) : budget.subtotal;
  const tax = subtotal * project.settings.taxPct / 100;
  const total = subtotal + tax;
  const ceiling = inRoom ? (room.budget ?? 0) : houseBudget(project);
  const left = ceiling - total;
  const used = ceiling ? Math.min(1, total / ceiling) : 0;
  const where = inRoom ? room.name : 'whole house';
  return (
    <footer className="funds">
      {mode === 'build' && (
        <Segmented
          label="Show" value={house ? 'house' : 'room'} onChange={(v) => setHouse(v === 'house')}
          options={[{ value: 'room', label: 'Room', icon: 'door', text: !narrow }, { value: 'house', label: 'House', icon: 'house', text: !narrow }]}
        />
      )}
      <div className="funds-main" aria-live="polite">
        <span className="funds-label">{!ceiling ? 'Total so far' : left < 0 ? 'Over budget' : 'Left to spend'}<span className="wide-only">, {where}</span></span>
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
      <button className="btn on-dark" onClick={() => open({ kind: 'budget' })} aria-label="Budget and shopping list" title="Budget and shopping list"><Icon name="receipt" size={18} />{!narrow && ' Budget'}</button>
    </footer>
  );
}
