import { faces, isFlat, type Face } from './structure';
import type { Area, House, Room } from './types';

/** The finish that covers only part of one wall, over the paint, if that wall has one. */
export const areaCover = (room: Room | undefined, face: string) => (room?.cover[face]?.area ? room.cover[face] : undefined);

export const faceOf = (h: House, room: string, face: string) => faces(h).find((f) => f.room === room && f.id === face);

/** How far a wall goes, along it, and up to the ceiling at its highest. */
export function spanOf(f: Face): Area {
  const top = Math.max(...f.strips.map((q) => Math.max(Math.min(q.t0, q.h0), Math.min(q.t1, q.h1))));
  return { c0: Math.min(...f.strips.map((q) => q.c0)), c1: Math.max(...f.strips.map((q) => q.c1)), b: 0, t: Math.round(top * 100) / 100 };
}

/** One piece of a finish, between two places along the wall, with its bottom and top at each. */
export interface Piece { c0: number; c1: number; b0: number; b1: number; t0: number; t1: number }

/** The pieces of a wall a finish covers: the part asked for, less doors and windows, and no higher than the ceiling. */
export function piecesOf(f: Face, a: Area): Piece[] {
  const out: Piece[] = [];
  for (const q of f.strips) {
    const c0 = Math.max(q.c0, a.c0), c1 = Math.min(q.c1, a.c1);
    if (c1 - c0 < 0.01) continue;
    const at = (v0: number, v1: number, c: number) => (q.c1 === q.c0 ? v0 : v0 + ((v1 - v0) * (c - q.c0)) / (q.c1 - q.c0));
    const b = (c: number) => Math.max(at(q.b0, q.b1, c), a.b), t = (c: number) => Math.min(at(q.t0, q.t1, c), at(q.h0, q.h1, c), a.t);
    const p = { c0, c1, b0: b(c0), b1: b(c1), t0: t(c0), t1: t(c1) };
    if (p.t0 - p.b0 < 0.01 && p.t1 - p.b1 < 0.01) continue;
    out.push({ ...p, t0: Math.max(p.t0, p.b0), t1: Math.max(p.t1, p.b1) });
  }
  return out;
}

/** Square inches a finish covers. */
export const areaIn = (f: Face, a: Area) => piecesOf(f, a).reduce((s, p) => s + ((p.t0 - p.b0 + p.t1 - p.b1) / 2) * (p.c1 - p.c0), 0);

export type Edge = 'left' | 'right' | 'up' | 'down';

/** Which way along the wall is right, as you face it. */
const rightOf = (f: Face) => (isFlat(f.wall) ? 1 : -1) * (f.side === '+' ? 1 : -1);

/** The handles on a finish: its ends and its top and bottom, a little off the wall, and which way each pulls, as x and y on the plan and height. */
export function edgesOf(f: Face, a: Area): { key: Edge; at: [number, number, number]; way: [number, number, number] }[] {
  const flat = isFlat(f.wall), n = f.at + (f.side === '+' ? 0.5 : -0.5), r = rightOf(f), mid = (a.c0 + a.c1) / 2, up = (a.b + a.t) / 2;
  const at = (c: number, z: number): [number, number, number] => (flat ? [c, n, z] : [n, c, z]);
  const along = (k: number): [number, number, number] => (flat ? [k, 0, 0] : [0, k, 0]);
  return [
    { key: r > 0 ? 'left' : 'right', at: at(a.c0, up), way: along(-1) },
    { key: r > 0 ? 'right' : 'left', at: at(a.c1, up), way: along(1) },
    { key: 'up', at: at(mid, a.t), way: [0, 0, 1] },
    { key: 'down', at: at(mid, a.b), way: [0, 0, -1] },
  ];
}

/** A handle pulled this far, a whole inch at a time, kept on the wall and at least an inch across. */
export function pullArea(f: Face, a: Area, edge: Edge, by: number): Area {
  const span = spanOf(f), n = Math.round(by), r = rightOf(f), next = { ...a };
  const end = edge === 'up' ? 't' : edge === 'down' ? 'b' : (edge === 'right') === r > 0 ? 'c1' : 'c0';
  if (end === 'c1') next.c1 = Math.min(span.c1, Math.max(a.c0 + 1, a.c1 + n));
  if (end === 'c0') next.c0 = Math.max(span.c0, Math.min(a.c1 - 1, a.c0 - n));
  if (end === 't') next.t = Math.min(span.t, Math.max(a.b + 1, a.t + n));
  if (end === 'b') next.b = Math.max(0, Math.min(a.t - 1, a.b - n));
  return next;
}
