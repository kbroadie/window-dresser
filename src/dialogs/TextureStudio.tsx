import { useDeferredValue, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { ColorField, Dialog, Field, Icon, IconButton, IconPicker, NumberField, Segmented } from '../components/ui';
import { newId } from '../io/schema';
import { formatHsl, rgbToHsl } from '../model/color';
import type { GenKind, GenTexture, Option, TextureMode } from '../model/types';
import { useStore } from '../store';
import { GEN_INFO, generateTexture } from '../textures/generate';
import { averageColor, findRepeat, FULL, loadPhoto, makeTile, quadAspect, type Quad } from '../textures/photo';
import { resolveTexture } from '../textures/pattern';

type Shows = 'tile' | 'pattern' | 'material';

/** Colors for the little picture of each material. */
const SAMPLE: Record<GenKind, string[]> = {
  terrazzo: ['hsl(40, 25%, 88%)', 'hsl(168, 30%, 38%)', 'hsl(18, 55%, 55%)', 'hsl(42, 60%, 60%)'], limestone: ['hsl(40, 24%, 82%)', 'hsl(36, 18%, 66%)'], marble: ['hsl(200, 8%, 94%)', 'hsl(205, 8%, 50%)'],
  checker: ['hsl(168, 28%, 24%)', 'hsl(45, 30%, 90%)'], wood: ['hsl(30, 45%, 52%)', 'hsl(26, 45%, 34%)'], palm: ['hsl(45, 30%, 92%)', 'hsl(150, 35%, 34%)', 'hsl(140, 28%, 52%)', 'hsl(120, 20%, 66%)'],
  cane: ['hsl(38, 50%, 68%)', 'hsl(30, 30%, 32%)'], grasscloth: ['hsl(44, 32%, 74%)', 'hsl(38, 26%, 58%)'], diamond: ['hsl(160, 22%, 72%)', 'hsl(160, 20%, 48%)'], plaster: ['hsl(20, 30%, 82%)', 'hsl(18, 22%, 68%)'],
  carpet: ['hsl(38, 24%, 77%)', 'hsl(34, 20%, 60%)'], block: ['hsl(40, 17%, 86%)', 'hsl(36, 10%, 62%)'], grain: ['hsl(34, 40%, 62%)', 'hsl(28, 38%, 44%)'], veneer: ['hsl(29, 50%, 46%)', 'hsl(24, 54%, 31%)'],
  stripe: ['hsl(42, 38%, 84%)', 'hsl(150, 22%, 30%)', 'hsl(40, 50%, 56%)'], damask: ['hsl(150, 26%, 20%)', 'hsl(148, 20%, 28%)'], persian: ['hsl(355, 46%, 30%)', 'hsl(220, 36%, 20%)', 'hsl(40, 46%, 70%)', 'hsl(30, 30%, 16%)'], wainscot: ['hsl(150, 24%, 22%)'], clouds: ['hsl(204, 46%, 82%)', 'hsl(40, 40%, 97%)', 'hsl(220, 20%, 84%)'],
};

/** Nine copies side by side, so a bad seam is obvious before you save. */
function Repeats({ src, w, h, mirror, halfDrop, n = 3 }: { src: string; w: number; h: number; mirror?: boolean; halfDrop?: boolean; n?: number }) {
  const cells = Array.from({ length: n * (n + 1) }, (_, i) => [i % n, Math.floor(i / n)]);
  return (
    <figure className="repeats">
      <svg viewBox={`0 0 ${w * n} ${h * n}`} role="img" aria-label="Preview of the texture repeated">
        {cells.map(([x, y]) => {
          const fx = mirror && x % 2 ? -1 : 1, fy = mirror && y % 2 ? -1 : 1;
          const top = y * h - (halfDrop && x % 2 ? h / 2 : 0);
          return <image key={`${x}-${y}`} href={src} width={w * 1.002} height={h * 1.002} preserveAspectRatio="none" transform={`translate(${x * w + (fx < 0 ? w : 0)} ${top + (fy < 0 ? h : 0)}) scale(${fx} ${fy})`} />;
        })}
      </svg>
      <figcaption>{n} x {n} repeats. One repeat is {Math.round(w * 10) / 10} x {Math.round(h * 10) / 10} in.</figcaption>
    </figure>
  );
}

function Corners({ photo, quad, onChange }: { photo: ImageData; quad: Quad; onChange: (q: Quad) => void }) {
  const ref = useRef<SVGSVGElement>(null);
  const drag = useRef<number | null>(null);
  const url = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = photo.width; c.height = photo.height;
    c.getContext('2d')!.putImageData(photo, 0, 0);
    return c.toDataURL('image/jpeg', 0.85);
  }, [photo]);
  const W = 100, H = (photo.height / photo.width) * 100;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const put = (i: number, x: number, y: number) => onChange(quad.map((p, k) => (k === i ? { x: clamp(x), y: clamp(y) } : p)) as Quad);
  const move = (e: PointerEvent) => {
    if (drag.current === null) return;
    const b = ref.current!.getBoundingClientRect();
    put(drag.current, (e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height);
  };
  const pts = quad.map((p) => `${p.x * W},${p.y * H}`).join(' ');
  return (
    <svg ref={ref} className="corners" viewBox={`0 0 ${W} ${H}`} onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
      <image href={url} width={W} height={H} />
      <path d={`M0 0H${W}V${H}H0Z M${pts.split(' ').join('L')}Z`} fillRule="evenodd" fill="hsla(168, 40%, 10%, 0.55)" />
      <polygon points={pts} fill="none" stroke="hsl(42, 90%, 60%)" strokeWidth={0.6} />
      {quad.map((p, i) => (
        <g
          key={i} role="button" tabIndex={0} aria-label={`${['Top left', 'Top right', 'Bottom right', 'Bottom left'][i]} corner. Arrow keys move it.`} className="corner"
          onPointerDown={(e) => { drag.current = i; e.currentTarget.ownerSVGElement!.setPointerCapture(e.pointerId); }}
          onKeyDown={(e) => {
            const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
            if (d) { e.preventDefault(); put(i, p.x + d[0] * 0.005, p.y + d[1] * 0.005); }
          }}
        >
          <circle cx={p.x * W} cy={p.y * H} r={6} fill="transparent" />
          <circle cx={p.x * W} cy={p.y * H} r={2} fill="hsl(42, 90%, 60%)" stroke="hsl(168, 42%, 15%)" strokeWidth={0.6} />
        </g>
      ))}
    </svg>
  );
}

export function TextureStudio({ option, onClose }: { option: Option; onClose: () => void }) {
  const textures = useStore((s) => s.textures);
  const { edit, saveTexture, say } = useStore.getState();
  const [tab, setTab] = useState<'photo' | 'draw'>(option.gen && !option.textureId ? 'draw' : 'photo');
  const patch = (f: (o: Option) => void) => edit((p) => f(p.catalog.find((o) => o.id === option.id)!));

  /* Photo */
  const [photo, setPhoto] = useState<ImageData | null>(null);
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);
  const [quad, setQuad] = useState<Quad>(FULL);
  const [shows, setShows] = useState<Shows>(/Floor|tile|Backsplash/i.test(option.category) && option.sizeIn ? 'tile' : 'pattern');
  const [widthIn, setWidthIn] = useState<number | undefined>(option.textureWidthIn ?? option.sizeIn?.w);
  const [heightIn, setHeightIn] = useState<number | undefined>();
  const [blend, setBlend] = useState(0);
  const [even, setEven] = useState(false);
  const [mirror, setMirror] = useState(false);
  const [halfDrop, setHalfDrop] = useState(!!option.halfDrop);
  const [sure, setSure] = useState(false);
  const [useAverage, setUseAverage] = useState(true);
  const [found, setFound] = useState('');

  const take = async (file: Blob | null | undefined) => {
    if (!file) return;
    try {
      setPhoto(await loadPhoto(file));
      setQuad(FULL); setError(''); setFound(''); setHeightIn(undefined);
    } catch { setError("That file couldn't be opened as a picture. Try a JPG or PNG."); }
  };
  const pickShows = (s: Shows) => {
    setShows(s);
    setBlend(s === 'tile' ? 0 : s === 'pattern' ? 0.03 : 0.2);
    setMirror(false);
    if (s !== 'pattern') setHalfDrop(false);
    if (s === 'tile' && option.sizeIn) setWidthIn(option.sizeIn.w);
  };
  useEffect(() => { pickShows(shows); /* once, for the starting blend */ }, []); // eslint-disable-line
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'))?.getAsFile();
      if (f) { e.preventDefault(); setTab('photo'); void take(f); }
    };
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  }, []);

  const autoHeight = photo && widthIn ? widthIn / quadAspect(quad, photo.width, photo.height) : undefined;
  const settings = useDeferredValue(useMemo(
    () => (photo && widthIn ? { quad, widthIn, heightIn: heightIn ?? widthIn / quadAspect(quad, photo.width, photo.height), blend: mirror ? 0 : blend, even } : null),
    [photo, quad, widthIn, heightIn, blend, even, mirror],
  ));
  const tile = useMemo(() => (photo && settings && settings.heightIn > 0.05 && settings.heightIn < 1000 ? makeTile(photo, settings, 640) : null), [photo, settings]);
  const mode: TextureMode = shows === 'tile' ? 'single' : mirror ? 'mirror' : 'seamless';

  const savePhoto = () => {
    if (!photo || !settings) return;
    const t = makeTile(photo, settings);
    const id = newId('tex');
    saveTexture(id, { src: t.src, w: t.w, h: t.h });
    const swatch = formatHsl(rgbToHsl(...averageColor(photo, settings.quad)));
    patch((o) => {
      Object.assign(o, { textureId: id, textureWidthIn: Math.round(t.widthIn * 100) / 100, textureHeightIn: Math.round(t.heightIn * 100) / 100, textureMode: mode, halfDrop: halfDrop || undefined, scaleVerified: sure });
      delete o.look;
      if (useAverage) o.swatch = swatch;
    });
    say(`Saved a texture for ${option.name}.`, true);
    onClose();
  };

  /* Drawn */
  const [gen, setGen] = useState<GenTexture>(option.gen ?? { kind: /floor/i.test(option.category) ? 'limestone' : 'palm', colors: [option.swatch], widthIn: 24, featureIn: 8, seed: 1 });
  const info = GEN_INFO[gen.kind];
  const colors = info.colors.map((_, i) => gen.colors[i] ?? formatHsl({ ...{ h: 150, s: 20, l: 80 - i * 14, a: 1 } }));
  const full: GenTexture = { ...gen, colors: gen.colors.length > info.colors.length ? gen.colors : colors };
  const shown = useDeferredValue(full);
  const drawn = useMemo(() => generateTexture(shown), [JSON.stringify(shown)]); // eslint-disable-line
  const setKind = (kind: GenKind) => {
    const d = GEN_INFO[kind];
    setGen((g) => ({ ...g, kind, ...d.defaults, colors: d.colors.map((_, i) => colors[i] ?? g.colors[0]) }));
  };
  const saveDrawn = () => {
    patch((o) => {
      o.gen = full;
      for (const k of ['textureId', 'textureWidthIn', 'textureHeightIn', 'textureMode', 'halfDrop', 'look'] as const) delete o[k];
    });
    say(`Saved a drawn texture for ${option.name}.`, true);
    onClose();
  };

  const current = resolveTexture(option, textures);
  const hasPhoto = !!option.textureId && !!textures[option.textureId];

  return (
    <Dialog
      title="Texture" size="wide" onClose={onClose}
      footer={tab === 'photo'
        ? <><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!tile} onClick={savePhoto}>Save texture</button></>
        : <><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={saveDrawn}>Save texture</button></>}
    >
      <p className="lead">{option.name}</p>
      <Segmented label="Make it from" value={tab} onChange={setTab} options={[{ value: 'photo', label: 'From a photo' }, { value: 'draw', label: 'Draw one' }]} />

      {tab === 'photo' && (
        <div className="studio">
          <div>
            {!photo ? (
              <label
                className={`drop${over ? ' over' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
                onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files[0]); }}
              >
                <Icon name="image" size={34} />
                <strong>Choose a photo</strong>
                <span>or drop one here, or copy a picture from a product page and paste it.</span>
                <input type="file" accept="image/*" className="sr" onChange={(e) => void take(e.target.files?.[0])} />
              </label>
            ) : (
              <>
                <Corners photo={photo} quad={quad} onChange={setQuad} />
                <p className="hint">Drag the corners to the part you want. A photo taken at an angle is straightened.</p>
                <div className="choice-row">
                  {shows === 'pattern' && <button className="chip" onClick={() => {
                    const r = findRepeat(photo, quad);
                    if (r.x || r.y) {
                      const before = quadAspect(quad, photo.width, photo.height);
                      const side = (q: Quad) => Math.hypot((q[1].x - q[0].x) * photo.width, (q[1].y - q[0].y) * photo.height);
                      const k = side(r.quad) / side(quad);
                      setQuad(r.quad);
                      if (widthIn) setWidthIn(Math.round(widthIn * k * 100) / 100);
                      if (heightIn && before) setHeightIn(undefined);
                    }
                    setFound(r.x && r.y ? 'Found the repeat both ways. Check the width below.' : r.x || r.y ? `Found a repeat ${r.x ? 'across' : 'down'} only. Set the other side by hand.` : 'No clear repeat found. Drag the corners around one repeat by hand.');
                  }}>Find the repeat</button>}
                  <IconButton icon="fit" label="Use the whole photo" onClick={() => setQuad(FULL)} />
                  <IconButton icon="image" label="Choose a different photo" onClick={() => setPhoto(null)} />
                </div>
                {found && <p className="note" role="status">{found}</p>}
              </>
            )}
            {error && <p className="error" role="alert">{error}</p>}
            {!photo && current && hasPhoto && (
              <fieldset>
                <legend>Current photo texture</legend>
                <Repeats src={current.src} w={current.w} h={current.h} mirror={current.mode === 'mirror'} halfDrop={current.halfDrop} />
                <NumberField label="Real width of one repeat" suffix="in." min={0.5} value={option.textureWidthIn} required onChange={(n) => n && patch((o) => { o.textureHeightIn = o.textureHeightIn && o.textureWidthIn ? (o.textureHeightIn * n) / o.textureWidthIn : undefined; o.textureWidthIn = n; })} />
                <label className="check"><input type="checkbox" checked={!!option.scaleVerified} onChange={(e) => { const on = e.target.checked; patch((o) => { o.scaleVerified = on; }); }} /> I measured this width</label>
                <IconButton icon="trash" className="danger" label="Remove photo texture" onClick={() => patch((o) => { for (const k of ['textureId', 'textureWidthIn', 'textureHeightIn', 'textureMode', 'scaleVerified', 'halfDrop'] as const) delete o[k]; })} />
              </fieldset>
            )}
          </div>
          <div>
            <fieldset>
              <legend>What does the photo show?</legend>
              <Segmented<Shows> label="Photo shows" value={shows} onChange={pickShows} options={[{ value: 'tile', label: 'One tile' }, { value: 'pattern', label: 'A pattern' }, { value: 'material', label: 'Stone or wood' }]} />
              <p className="hint">{shows === 'tile' ? 'Select exactly one tile. Joints and layout are drawn for you.' : shows === 'pattern' ? 'Select exactly one repeat, such as one full leaf motif.' : 'Select any clean area. The edges are blended so no seam shows.'}</p>
            </fieldset>
            <div className="nums">
              <NumberField label="Real width of selection" suffix="in." min={0.25} value={widthIn} onChange={setWidthIn} />
              <NumberField label="Real height" suffix="in." min={0.25} value={heightIn} placeholder={autoHeight ? autoHeight.toFixed(1) : 'auto'} onChange={setHeightIn} />
            </div>
            <label className="check"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> I measured this, or it's from the product specs</label>
            {shows !== 'tile' && (
              <>
                <Field label={`Blend edges: ${Math.round(blend * 100)}%`}><input type="range" min={0} max={0.4} step={0.01} value={blend} disabled={mirror} onChange={(e) => setBlend(Number(e.target.value))} /></Field>
                <label className="check"><input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} /> Mirror every other repeat instead</label>
              </>
            )}
            {shows === 'pattern' && <label className="check"><input type="checkbox" checked={halfDrop} onChange={(e) => setHalfDrop(e.target.checked)} /> Half-drop match</label>}
            <label className="check"><input type="checkbox" checked={even} onChange={(e) => setEven(e.target.checked)} /> Even out the lighting</label>
            <label className="check"><input type="checkbox" checked={useAverage} onChange={(e) => setUseAverage(e.target.checked)} /> Use the photo's average color as the swatch</label>
            {tile ? <Repeats src={tile.src} w={tile.widthIn} h={tile.heightIn} mirror={mode === 'mirror'} halfDrop={halfDrop} /> : <p className="empty">{photo ? 'Enter the real width to see the repeat.' : 'The repeat preview shows here.'}</p>}
            <p className="hint">Photos stay on this device and in your backups. Share links don't include them.</p>
          </div>
        </div>
      )}

      {tab === 'draw' && (
        <div className="studio">
          <div><Repeats src={drawn.src} w={shown.widthIn} h={shown.widthIn} n={2} /></div>
          <div>
            <IconPicker<GenKind> label="Material" value={gen.kind} onChange={setKind} options={Object.entries(GEN_INFO).map(([k, v]) => ({ value: k as GenKind, label: v.label, picture: <img src={generateTexture({ kind: k as GenKind, colors: SAMPLE[k as GenKind], ...v.defaults, seed: 1 }).src} alt="" /> }))} />
            {full.colors.map((c, i) => <ColorField key={i} label={info.colors[i] ?? `Color ${i + 1}`} value={c} onChange={(v) => setGen({ ...gen, colors: full.colors.map((x, k) => (k === i ? v : x)) })} />)}
            <div className="nums">
              <NumberField label={info.feature} suffix="in." min={0.1} max={120} value={gen.featureIn} required onChange={(n) => n && setGen({ ...gen, featureIn: n })} />
              <NumberField label="Repeat width" suffix="in." min={1} max={120} value={gen.widthIn} required onChange={(n) => n && setGen({ ...gen, widthIn: n })} />
            </div>
            <button className="btn" onClick={() => setGen({ ...gen, seed: gen.seed + 1 })}><Icon name="turn" size={16} /> Try another arrangement</button>
            <p className="hint">A drawn texture is a stand-in, not a picture of the product. It does travel with share links.</p>
          </div>
        </div>
      )}
    </Dialog>
  );
}
