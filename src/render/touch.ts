/**
 * Browsers ignore `touch-action` on shapes inside an SVG, so a finger on a vanity scrolls the page and cancels the drag.
 * Instead, the box around the drawing stops scrolling for as long as something in it is held.
 */
let held = false;

/** Call when a drag may be starting. Lets go by itself. */
export function holdTouch() {
  held = true;
  const release = () => {
    held = false;
    removeEventListener('pointerup', release, true);
    removeEventListener('pointercancel', release, true);
  };
  addEventListener('pointerup', release, true);
  addEventListener('pointercancel', release, true);
}

/** Put this on the HTML element around a drawing. Returns a way to undo it. */
export function steadyWhileHeld(el: HTMLElement) {
  const still = (e: TouchEvent) => { if (held && e.cancelable) e.preventDefault(); };
  el.addEventListener('touchmove', still, { passive: false });
  return () => el.removeEventListener('touchmove', still);
}
