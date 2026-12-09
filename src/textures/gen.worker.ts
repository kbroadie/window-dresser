import type { GenTexture } from '../model/types';
import { paint, relief, sideOf } from './generate';

/** Paints a made-up finish, such as a wood veneer or a speckled quartz, away from the page so it doesn't hold up the 3D view. The same painting as on the page, saved the same way. */
self.onmessage = async (e: MessageEvent<{ id: number; g: GenTexture }>) => {
  const { id, g } = e.data;
  try {
    const W = sideOf(g), canvas = new OffscreenCanvas(W, W);
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) as unknown as CanvasRenderingContext2D;
    const url = async () => { const blob = await canvas.convertToBlob({ type: 'image/png' }); return new Promise<string>((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result as string); r.onerror = fail; r.readAsDataURL(blob); }); };
    paint(ctx, g, W, W);
    const src = await url(), height = relief(ctx, g, W, W) ? await url() : undefined;
    postMessage({ id, out: { src, w: W, h: W, ...(height && { height }) } });
  } catch (err) {
    postMessage({ id, error: String(err) });
  }
};
