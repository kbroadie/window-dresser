import { memo, useEffect, useMemo, useReducer } from 'react';
import { newThing } from '../model/apply';
import { makeLookup } from '../model/lookup';
import { categoryOfPiece, usualFit, type Piece } from '../model/pieces';
import { useStore } from '../store';
import { onThumbs, thumbOf } from '../world/thumbs';

/** A stock cabinet, cupboard or tall cabinet drawn in 3D, finished like the others of its kind in the house. */
export const PieceThumb = memo(function PieceThumb({ piece }: { piece: Piece }) {
  const things = useStore((s) => s.project.things), catalog = useStore((s) => s.project.catalog), textures = useStore((s) => s.textures);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => onThumbs(redraw), []);
  const lookup = useMemo(() => makeLookup(catalog), [catalog]);
  const category = categoryOfPiece(piece), like = things.find((t) => t.category === category && t.optionId), size = usualFit(piece);
  const t = { ...newThing(category, like?.optionId ?? null, 'thumb'), piece: piece.id, size, custom: true, ...(piece.corner ? { corner: true } : {}) };
  let url: string | undefined;
  try { url = thumbOf(t, size, lookup(t.optionId), lookup(like?.topId), textures, lookup); } catch { url = undefined; }
  return url ? <img className="thumb" src={url} alt="" draggable={false} /> : <span className="thumb blank" />;
});
