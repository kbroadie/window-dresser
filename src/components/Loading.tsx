import type { Step } from '../world/World';

/** What opening the house has got to: every step so far, ticked off, and the one it is on. */
export function Loading({ steps, title = 'Opening the house…' }: { steps: Step[]; title?: string }) {
  return (
    <div className="loading" role="status" aria-live="polite">
      <div className="loading-box">
        <p>{title}</p>
        {steps.length > 0 && <ol>{steps.map((s) => <li key={s.text} className={s.done ? 'done' : 'now'}>{s.text}</li>)}</ol>}
      </div>
    </div>
  );
}
