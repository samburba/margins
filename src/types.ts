// Shared types for margins.

export type AnnotationStyle = 'highlight' | 'underline' | 'strike';

/** A fully-normalized annotation as held in the store. */
export interface Annotation {
  id: string;
  start: number;
  end: number;
  style: AnnotationStyle;
  color: string;
  note: string;
  quote?: string;
  prefix?: string;
  suffix?: string;
}

/** Loosely-typed annotation as it may arrive from JSON or `addAnnotation`. */
export interface AnnotationInput {
  id?: string;
  start?: number | null;
  end?: number | null;
  style?: string;
  color?: string;
  note?: string;
  quote?: string;
  prefix?: string;
  suffix?: string;
}

export interface CloseReadingData {
  title: string;
  text: string;
  annotations: Annotation[];
}

export interface CloseReadingInput {
  title?: string;
  text?: string;
  annotations?: AnnotationInput[];
}

export type Mode = 'view' | 'edit';
export type Theme = 'auto' | 'light' | 'dark';

export interface MountOptions {
  mode?: Mode;
  /** Inline data. Mutually exclusive with `src`. */
  data?: CloseReadingInput;
  /** URL to fetch the data JSON from. */
  src?: string;
  theme?: Theme;
  palette?: string[];
  fonts?: { serif?: string; ui?: string };
  vars?: Record<string, string>;
  storageKey?: string;
}

export interface Span {
  start: number;
  end: number;
}

export interface RangeSegment {
  nodeIndex: number;
  from: number;
  to: number;
}

export type StoreEvent = 'add' | 'update' | 'remove' | 'change';

// --- internal wiring shapes shared across modules ---

import type { Store } from './core.js';

export interface Els {
  toolbar?: HTMLElement;
  panels: HTMLElement;
  text: HTMLElement;
  notes: HTMLElement;
  body: HTMLElement;
  notesInner: HTMLElement;
  svg: SVGSVGElement;
}

export interface ConnectorsLike {
  schedule(): void;
  draw(): void;
}

/** The surface of the widget instance that view/edit/connectors modules rely on. */
export interface CloseReadingInstance {
  root: HTMLElement;
  mode: Mode;
  uid: string;
  opts: MountOptions;
  store: Store;
  els: Els;
  noteCards: Map<string, HTMLElement>;
  palette: string[];
  pending?: { style: AnnotationStyle; color: string };
  focusedId: string | null;
  connectors: ConnectorsLike;
  storageKey?: string | null;
  redraw(): void;
  relayout(): void;
  addAnnotation(raw: AnnotationInput): Annotation | null;
  removeAnnotation(id: string): void;
}
