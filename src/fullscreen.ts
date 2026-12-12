/** Full screen, which only ever happens when you ask for it: from Options, or with Alt + Enter. */

/** Keys a browser keeps for itself, like Ctrl + W, unless the page has the whole screen. */
const OURS = ['Escape', 'Tab', 'Space', ...'WASDERFGQBCVMTOHZYNXLPKIJ'.split('').map((k) => `Key${k}`), ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `Digit${n}`)];
type Keyboard = { lock?: (codes: string[]) => Promise<void>; unlock?: () => void };
/** Take the whole screen, and those keys with it where the browser allows that, or give it back. Only ever when you ask. */
export async function fullScreen(on: boolean) {
  const k = (navigator as Navigator & { keyboard?: Keyboard }).keyboard;
  if (!on) { k?.unlock?.(); if (document.fullscreenElement) await document.exitFullscreen(); return; }
  if (!document.fullscreenEnabled) return;
  if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  await k?.lock?.(OURS);
}

// However full screen began, keep Esc and the other keys for the app, so Esc never leaves it. Holding Esc down still does.
if (typeof document !== 'undefined') document.addEventListener('fullscreenchange', () => {
  const k = (navigator as Navigator & { keyboard?: Keyboard }).keyboard;
  if (document.fullscreenElement) void k?.lock?.(OURS)?.catch(() => {}); else k?.unlock?.();
});
