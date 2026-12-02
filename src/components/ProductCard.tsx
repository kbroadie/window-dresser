import { useDraggable } from '@dnd-kit/core';
import type { ReactNode } from 'react';
import { usd } from '../model/budget';
import type { Option } from '../model/types';

export const sizeText = (o: Option) =>
  [o.sizeIn && `${o.sizeIn.w} x ${o.sizeIn.h}`, o.depthIn && `${o.depthIn} deep`].filter(Boolean).join(', ') + (o.sizeIn || o.depthIn ? ' in.' : '');

export const priceText = (o: Option) =>
  o.isNone ? 'No cost' : o.sample && !o.price ? 'No price' : o.needsDetails && !o.price ? 'Needs a price' : `${usd(o.price)}${o.unit === 'each' || o.unit === 'allowance' ? '' : ` / ${o.unit}`}`;

/** Wraps anything that can be dragged out of the catalog. Clicking still works as normal. */
export function Draggable({ option, where, className, children }: { option: Option; where: string; className?: string; children: ReactNode }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: `${where}:${option.id}`, data: { optionId: option.id } });
  return <div ref={setNodeRef} {...listeners} className={`${className ?? ''}${isDragging ? ' dragging' : ''}`}>{children}</div>;
}
