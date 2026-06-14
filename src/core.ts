// core.ts — the shared data contract: schema, validation, id generation, and a
// tiny observable Store. The same normalized shape flows between edit and view
// modes and in/out of exported JSON.

import { resolveAnchor } from './anchor.js';
import type {
  Annotation,
  AnnotationInput,
  AnnotationStyle,
  CloseReadingData,
  CloseReadingInput,
  StoreEvent,
} from './types.js';

export const STYLES: readonly AnnotationStyle[] = ['highlight', 'underline', 'strike'];
export const DEFAULT_COLOR = '#ffd54f';
export const PALETTE = ['#ffd54f', '#80d8ff', '#a5d6a7', '#ff8a80', '#ce93d8', '#ffcc80'];

let idCounter = 0;
export function genId(prefix = 'a'): string {
  idCounter += 1;
  // Date.now keeps ids roughly sortable; counter guarantees uniqueness in a batch.
  return `${prefix}${Date.now().toString(36)}${idCounter.toString(36)}`;
}

const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

// Annotation before its offsets have been resolved (start/end may be null).
type PendingAnnotation = Omit<Annotation, 'start' | 'end'> & {
  start: number | null;
  end: number | null;
};

function normalizeAnnotation(raw: AnnotationInput | null | undefined): PendingAnnotation | null {
  if (!raw || typeof raw !== 'object') return null;
  const start = Number.isFinite(raw.start) ? Math.max(0, Math.floor(raw.start as number)) : null;
  const end = Number.isFinite(raw.end) ? Math.floor(raw.end as number) : null;
  // Offsets may be absent if a quote is present (it will be resolved on load).
  const hasQuote = typeof raw.quote === 'string' && raw.quote.length > 0;
  if ((start == null || end == null || end <= start) && !hasQuote) return null;
  const style: AnnotationStyle = STYLES.includes(raw.style as AnnotationStyle)
    ? (raw.style as AnnotationStyle)
    : 'highlight';
  const ann: PendingAnnotation = {
    id: typeof raw.id === 'string' && raw.id ? raw.id : genId(),
    start,
    end,
    style,
    color: typeof raw.color === 'string' ? raw.color : DEFAULT_COLOR,
    note: typeof raw.note === 'string' ? raw.note : '',
  };
  // Optional self-healing context — only stored when present.
  const quote = str(raw.quote);
  const prefix = str(raw.prefix);
  const suffix = str(raw.suffix);
  if (quote !== undefined) ann.quote = quote;
  if (prefix !== undefined) ann.prefix = prefix;
  if (suffix !== undefined) ann.suffix = suffix;
  return ann;
}

// Coerce arbitrary loaded JSON into the canonical shape: validate, re-anchor against
// the current text (self-healing), drop what can't be placed, and sort by position.
export function normalizeData(raw: CloseReadingInput | unknown): CloseReadingData {
  const data = (raw && typeof raw === 'object' ? raw : {}) as CloseReadingInput;
  const text = typeof data.text === 'string' ? data.text : '';
  const title = typeof data.title === 'string' ? data.title : '';
  const list = Array.isArray(data.annotations) ? data.annotations : [];
  const annotations: Annotation[] = [];
  for (const item of list) {
    const pending = normalizeAnnotation(item);
    if (!pending) continue;
    const resolved = resolveAnchor(text, pending);
    if (!resolved) continue;
    annotations.push({ ...pending, start: resolved.start, end: resolved.end });
  }
  annotations.sort((a, b) => a.start - b.start);
  return { title, text, annotations };
}

type Listener = (payload: unknown) => void;

export class Store {
  data: CloseReadingData;
  private _listeners: Map<StoreEvent, Set<Listener>>;

  constructor(data: CloseReadingInput | unknown) {
    this.data = normalizeData(data);
    this._listeners = new Map();
  }

  on(evt: StoreEvent, cb: Listener): () => void {
    if (!this._listeners.has(evt)) this._listeners.set(evt, new Set());
    this._listeners.get(evt)!.add(cb);
    return () => this._listeners.get(evt)?.delete(cb);
  }

  emit(evt: StoreEvent, payload: unknown): void {
    this._listeners.get(evt)?.forEach((cb) => cb(payload));
  }

  get annotations(): Annotation[] {
    return this.data.annotations;
  }

  byId(id: string): Annotation | undefined {
    return this.data.annotations.find((a) => a.id === id);
  }

  add(raw: AnnotationInput): Annotation | null {
    const pending = normalizeAnnotation({ ...raw, id: raw.id || genId() });
    if (!pending) return null;
    const resolved = resolveAnchor(this.data.text, pending);
    if (!resolved) return null;
    const ann: Annotation = { ...pending, start: resolved.start, end: resolved.end };
    this.data.annotations.push(ann);
    this.data.annotations.sort((a, b) => a.start - b.start);
    this.emit('add', ann);
    this.emit('change', this.data);
    return ann;
  }

  update(id: string, patch: Partial<Annotation>): Annotation | null {
    const ann = this.byId(id);
    if (!ann) return null;
    Object.assign(ann, patch);
    this.emit('update', ann);
    this.emit('change', this.data);
    return ann;
  }

  remove(id: string): void {
    const before = this.data.annotations.length;
    this.data.annotations = this.data.annotations.filter((a) => a.id !== id);
    if (this.data.annotations.length !== before) {
      this.emit('remove', id);
      this.emit('change', this.data);
    }
  }

  toJSON(): CloseReadingData {
    return JSON.parse(JSON.stringify(this.data));
  }
}
