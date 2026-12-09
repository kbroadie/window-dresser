import type { ReactNode } from 'react';
import { lightness, shade } from '../model/color';
import type { Layout, Option, Textures } from '../model/types';
import { fillWith, isTiled, resolveTexture, sheetCell, staggerOf, tileCell, type Placed, type Tex } from '../textures/pattern';

const JOINT = 0.14;

const Picture = ({ src, p }: { src: string; p: Placed }) => {
  const sx = p.flipX ? -1 : 1, sy = p.flipY ? -1 : 1;
  return (
    <image
      href={src} width={p.w + 0.02} height={p.h + 0.02} preserveAspectRatio="none"
      transform={`translate(${p.x + (p.flipX ? p.w : 0)} ${p.y + (p.flipY ? p.h : 0)}) scale(${sx} ${sy})`}
    />
  );
};

/** The face of one tile, in its own untuned orientation, with the picture shifted by `ox`, `oy`. */
function TileFace({ id, size, option, tex, ox, oy }: {
  id: string; size: { w: number; h: number }; option: Option; tex: Tex | null; ox: number; oy: number;
}) {
  return (
    <>
      <rect width={size.w} height={size.h} fill={option.swatch} />
      {tex && (
        <g clipPath={`url(#${id}-clip)`}>
          {fillWith(tex, size.w + ox, size.h + oy).map((p, i) => <Picture key={i} src={tex.src} p={{ ...p, x: p.x - ox, y: p.y - oy }} />)}
        </g>
      )}
    </>
  );
}

export interface CoveringSpec {
  id: string;
  option: Option | undefined;
  textures: Textures;
  layout?: Layout;
  turned?: boolean;
  alt?: Option;
  x?: number;
  y?: number;
}

/**
 * Builds an SVG fill for a product at its real size. `defs` goes in the drawing once;
 * `fill` is what to paint with. All numbers are inches.
 */
export function covering({ id, option, textures, layout = 'grid', turned, alt, x = 0, y = 0 }: CoveringSpec): { defs: ReactNode; fill: string } {
  if (!option) return { defs: null, fill: 'none' };
  const tex = resolveTexture(option, textures);

  // A photo wider than one tile already shows several tiles and their joints, so lay it as a sheet.
  const photoOfMany = !!option.textureId && !!tex && !!option.sizeIn && tex.mode !== 'single' && tex.w > option.sizeIn.w * 1.3;

  if (isTiled(option) && option.sizeIn && !photoOfMany) {
    const size = option.sizeIn;
    const usable = layout === 'checker' && Math.abs(size.w - size.h) >= 0.1 ? 'grid' : layout;
    const base = tileCell(size, usable, turned, staggerOf(option));
    const texAlt = alt ? resolveTexture(alt, textures) : null;
    // Generated stone is bigger than a tile: cut each tile from a different part so they don't all match.
    const vary = !!tex && !option.textureId && (tex.w > size.w * 1.2 || tex.h > size.h * 1.2);
    const n = vary ? 4 : 1;
    const joint = shade(option.swatch, lightness(option.swatch) > 45 ? -22 : 14);
    const parts: ReactNode[] = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      base.tiles.forEach((t, k) => {
        // Tiles split across the cell edge must show the same cut on both sides.
        const col = t.x < 0 ? (i + n - 1) % n : i, row = t.y < 0 ? (j + n - 1) % n : j;
        const pick = (row * 5 + col * 3 + (t.which || k ? 7 : 0)) % 16;
        const ox = vary && tex ? ((pick % 4) / 4) * tex.w : 0, oy = vary && tex ? (Math.floor(pick / 4) / 4) * tex.h : 0;
        const useAlt = t.which === 1 && usable === 'checker' && alt;
        parts.push(
          <g key={`${i}-${j}-${k}`} transform={`translate(${i * base.w + t.x} ${j * base.h + t.y})`}>
            <g transform={turned ? `translate(${t.w} 0) rotate(90)` : undefined}>
              <TileFace id={id} size={size} option={useAlt ? alt : option} tex={useAlt ? texAlt : tex} ox={ox} oy={oy} />
              {t.which === 1 && usable === 'checker' && !alt && <rect width={size.w} height={size.h} fill="hsla(160, 20%, 12%, 0.62)" />}
            </g>
            <rect width={t.w} height={t.h} fill="none" stroke={joint} strokeWidth={JOINT} />
          </g>,
        );
      });
    }
    return {
      fill: `url(#${id})`,
      defs: (
        <>
          <clipPath id={`${id}-clip`}><rect width={size.w} height={size.h} /></clipPath>
          <pattern
            id={id} patternUnits="userSpaceOnUse" x={x} y={y} width={base.w * n} height={base.h * n}
            patternTransform={base.angle ? `rotate(${base.angle})` : undefined}
          >
            {parts}
          </pattern>
        </>
      ),
    };
  }

  if (!tex) return { defs: null, fill: option.swatch };
  const cell = sheetCell(tex);
  return {
    fill: `url(#${id})`,
    defs: (
      <pattern id={id} patternUnits="userSpaceOnUse" x={x} y={y} width={cell.w} height={cell.h} patternTransform={turned ? 'rotate(90)' : undefined}>
        <rect width={cell.w} height={cell.h} fill={option.swatch} />
        {cell.images.map((p, i) => <Picture key={i} src={tex.src} p={p} />)}
      </pattern>
    ),
  };
}
