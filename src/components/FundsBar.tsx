import { useMemo } from 'react';
import { computeBudget, houseBudget, usd, usd0 } from '../model/budget';
import { useStore } from '../store';
import { Icon, useNarrow } from './ui';

export function useBudget() {
  const project = useStore((s) => s.project);
  return useMemo(() => computeBudget(project), [project]);
}

/** What's left and what's spent, across the bottom of Buy. */
export function FundsBar() {
  const project = useStore((s) => s.project);
  const { open } = useStore.getState();
  const narrow = useNarrow();
  const { subtotal, tax, total } = useBudget();
  const ceiling = houseBudget(project);
  const left = ceiling - total;
  const used = ceiling ? Math.min(1, total / ceiling) : 0;
  return (
    <footer className="funds">
      <div className="funds-main" aria-live="polite">
        <strong className={ceiling && left < 0 ? 'over' : ''} data-testid="funds">{usd0(ceiling ? Math.abs(left) : total)}</strong>
        <span className="funds-label">{!ceiling ? 'so far' : left < 0 ? 'over budget' : 'left to spend'}</span>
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
