export type Rect = { x: number; y: number; w: number; h: number };
export type Annotation = { id: string; page: number; type: 'highlight' | 'underline'; text: string; note: string; rects: Rect[] };
type Bounds = { left: number; top: number; width: number; height: number };
export function normalizeRect(rect: Bounds, bounds: Bounds): Rect {
 return { x: (rect.left-bounds.left)/bounds.width, y: (rect.top-bounds.top)/bounds.height, w: rect.width/bounds.width, h: rect.height/bounds.height };
}
export function validAnnotation(value: unknown): value is Annotation {
 if (!value || typeof value !== 'object') return false;
 const a=value as Annotation;
 return typeof a.id==='string' && /^[a-zA-Z0-9-]{1,80}$/.test(a.id) && Number.isInteger(a.page) && a.page>0 && a.page<=100000 && ['highlight','underline'].includes(a.type) && typeof a.text==='string' && a.text.length<=20000 && typeof a.note==='string' && a.note.length<=10000 && Array.isArray(a.rects) && a.rects.length>0 && a.rects.length<=500 && a.rects.every(r=>r && [r.x,r.y,r.w,r.h].every(Number.isFinite) && r.x>=0 && r.y>=0 && r.w>0 && r.h>0 && r.x+r.w<=1.001 && r.y+r.h<=1.001);
}
