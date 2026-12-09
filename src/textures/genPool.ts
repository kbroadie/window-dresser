import type { GenTexture, StoredTexture } from '../model/types';
import { generateTexture, keepMade, madeAlready } from './generate';

/**
 * Made-up finishes painted by a few workers at once, off the page. Each is painted once and kept, so drawing it later on the page,
 * as a swatch or in the texture studio, finds it already made. Where workers can't paint, it is painted on the page as before.
 */
const workers: Worker[] = [], waiting = new Map<number, (t: StoredTexture | null) => void>(), asked = new Map<string, Promise<StoredTexture>>();
let next = 0, turn = 0;

const canPaint = typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined';

function worker(): Worker {
  const most = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
  if (workers.length < most) {
    const w = new Worker(new URL('./gen.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ id: number; out?: StoredTexture }>) => { waiting.get(e.data.id)?.(e.data.out ?? null); waiting.delete(e.data.id); };
    w.onerror = () => { for (const f of waiting.values()) f(null); waiting.clear(); };
    workers.push(w);
  }
  return workers[turn++ % workers.length];
}

export function generateLater(g: GenTexture): Promise<StoredTexture> {
  const had = madeAlready(g);
  if (had) return Promise.resolve(had);
  if (!canPaint) return Promise.resolve(generateTexture(g));
  const key = JSON.stringify(g), on = asked.get(key);
  if (on) return on;
  const id = ++next, p = new Promise<StoredTexture>((done) => {
    waiting.set(id, (t) => { asked.delete(key); if (t) { keepMade(g, t); done(t); } else done(generateTexture(g)); });
    worker().postMessage({ id, g });
  });
  asked.set(key, p);
  return p;
}
