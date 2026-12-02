import { memo, useId, useState } from 'react';
import { categoryDef, isCovering } from '../model/categories';
import type { Option } from '../model/types';
import { covering } from '../render/Covering';
import { frontView } from '../render/shapes';
import { useStore } from '../store';

/** Product photo if it loads, otherwise a scale drawing from the texture or swatch. */
export const OptionThumb = memo(function OptionThumb({ option, drawnOnly }: { option: Option; drawnOnly?: boolean }) {
  const [broken, setBroken] = useState<string>();
  const photo = option.imageUrl ?? option.look?.thumb;
  if (photo && broken !== photo && !drawnOnly) {
    return <img className="thumb photo" src={photo} alt="" loading="lazy" decoding="async" draggable={false} referrerPolicy="no-referrer" onError={() => setBroken(photo)} />;
  }
  return <Drawn option={option} />;
});

function Drawn({ option }: { option: Option }) {
  const uid = useId().replace(/[^\w-]/g, '_');
  const textures = useStore((s) => s.textures);
  if (option.isNone) {
    return <svg className="thumb" viewBox="0 0 40 30" aria-hidden="true"><rect width="40" height="30" fill="var(--thumb)" /><path d="M12 22L28 8" stroke="var(--ink-2)" strokeWidth="1" strokeLinecap="round" /></svg>;
  }
  const { defs, fill } = covering({ id: uid, option, textures, layout: option.checker ? 'grid' : 'half' });
  const def = categoryDef(option.category);
  if (isCovering(option.category) || def.kind === 'top') {
    // Show enough to read the pattern: about two tiles, or one wallpaper repeat.
    const span = Math.max(16, Math.min(64, (option.sizeIn?.w ?? option.gen?.widthIn ?? option.textureWidthIn ?? option.look?.maps?.w ?? 24) * 1.7));
    return (
      <svg className="thumb" viewBox={`0 0 ${span} ${span * 0.75}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>{defs}</defs><rect width={span} height={span * 0.75} fill={fill} />
      </svg>
    );
  }
  if (def.kind === 'object' && def.shape && def.size) {
    const flat = def.shape === 'rug', w = option.sizeIn?.w ?? def.size.w, h = flat ? option.depthIn ?? def.size.d : option.sizeIn?.h ?? def.size.h;
    const k = Math.max(w / 32, h / 24);
    const W = 40 * k, H = 30 * k;
    return (
      <svg className="thumb" viewBox={`${(w - W) / 2} ${(h - H) / 2} ${W} ${H}`} aria-hidden="true">
        <defs>{defs}</defs>
        <rect x={(w - W) / 2} y={(h - H) / 2} width={W} height={H} fill="var(--thumb)" />
        {frontView(def.shape, w, h, { color: option.swatch, face: fill })}
      </svg>
    );
  }
  return <svg className="thumb" viewBox="0 0 40 30" aria-hidden="true"><rect width="40" height="30" fill="var(--thumb)" /><rect x="11" y="6" width="18" height="18" rx="2" fill={option.swatch} stroke="hsla(165, 25%, 14%, 0.4)" strokeWidth="0.5" /></svg>;
}
