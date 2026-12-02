import { copies, elevationRect, footprint, isDrawn, objectSize, overlap, type Lookup, type Rect } from './geometry';
import type { ObjectSlot, Room } from './types';

export interface FitIssue { slotIds: string[]; text: string }

const inches = (n: number) => `${Math.round(n * 10) / 10} in.`;

/** Plain warnings about things that won't physically fit. A guide, not a code check. */
export function fitIssues(room: Room, lookup: Lookup): FitIssue[] {
  const out: FitIssue[] = [];
  const objs = room.slots
    .filter((s): s is ObjectSlot => s.kind === 'object')
    .map((s) => ({ s, opt: lookup(s.optionId) }))
    .filter(({ s, opt }) => isDrawn(s, opt))
    .map(({ s, opt }) => ({ s, size: objectSize(s, opt) }));

  const related = (a: ObjectSlot, b: ObjectSlot) => a.attachTo === b.id || b.attachTo === a.id;
  const bounds: Rect = { x: 0, y: 0, w: room.w, h: room.d };
  const floor = objs.filter(({ s }) => s.mount === 'floor' && s.shape !== 'tubDoor');

  for (const { s, size } of objs) {
    for (const along of copies(s)) {
      const f = footprint(s, size, along);
      const over = Math.max(-f.x, -f.y, f.x + f.w - bounds.w, f.y + f.h - bounds.h);
      if (over > 0.1) { out.push({ slotIds: [s.id], text: `${s.label} runs ${inches(over)} past the wall.` }); break; }
    }
  }

  for (let i = 0; i < floor.length; i++) {
    for (let j = i + 1; j < floor.length; j++) {
      const a = floor[i], b = floor[j];
      if (related(a.s, b.s)) continue;
      const hit = overlap(footprint(a.s, a.size), footprint(b.s, b.size));
      if (hit) out.push({ slotIds: [a.s.id, b.s.id], text: `${a.s.label} and ${b.s.label} overlap by ${inches(Math.min(hit.w, hit.h))}` });
    }
  }

  // Toilets need 15 in. from the center line to anything beside them.
  for (const { s } of floor.filter((f) => f.s.shape === 'toilet')) {
    const clear = footprint(s, { w: 30, d: 24 });
    let short = Math.max(-clear.x, -clear.y, clear.x + clear.w - room.w, clear.y + clear.h - room.d, 0);
    for (const o of floor) {
      if (o.s.id === s.id) continue;
      const hit = overlap(clear, footprint(o.s, o.size));
      if (hit) short = Math.max(short, s.rot % 180 === 0 ? hit.w : hit.h);
    }
    if (short > 0.1) out.push({ slotIds: [s.id], text: `${s.label} is ${inches(short)} short of 15 in. of clearance on one side.` });
  }

  const wall = objs.filter(({ s }) => s.mount === 'wall' && s.shape !== 'trim' && s.shape !== 'faucet' && s.shape !== 'sink');
  const faces = wall.flatMap(({ s, size }) => copies(s).map((along) => ({ s, r: elevationRect(room, s, size, along) })));
  const seen = new Set<string>();
  const report = (ids: string[], text: string) => {
    const key = ids.join();
    if (!seen.has(key)) { seen.add(key); out.push({ slotIds: ids, text }); }
  };
  for (let i = 0; i < faces.length; i++) {
    for (let j = i + 1; j < faces.length; j++) {
      const a = faces[i], b = faces[j];
      if (a.r.wall !== b.r.wall || related(a.s, b.s)) continue;
      const hit = overlap(a.r, b.r);
      if (!hit) continue;
      report([a.s.id, b.s.id], a.s.id === b.s.id
        ? `The two ${a.s.label.toLowerCase()} overlap.`
        : `${a.s.label} and ${b.s.label} overlap by ${inches(Math.min(hit.w, hit.h))}`);
    }
    for (const z of room.slots) {
      if (z.kind !== 'zone' || z.category !== 'Tub surround') continue;
      for (const r of z.rects) {
        const hit = r.wall === faces[i].r.wall && overlap(faces[i].r, r);
        if (hit) report([faces[i].s.id, z.id], `${faces[i].s.label} and the tub surround overlap by ${inches(hit.w)}`);
      }
    }
  }
  return out.map((i) => ({ ...i, text: i.text.endsWith('.') ? i.text : i.text + '.' }));
}
