// index.ts — public entry point. Builds the widget skeleton, wires the modules
// together, exposes the API (mount / toJSON / export / on / destroy), and auto-inits
// any [data-margins] elements on the page.

import { Store, PALETTE } from './core.js';
import { applyMarks } from './render.js';
import { layoutNotes } from './layout.js';
import { Connectors } from './connectors.js';
import { buildNoteCard, setupInteractions } from './view.js';
import { buildToolbar, setupSelection } from './edit.js';
import type {
  Annotation,
  AnnotationInput,
  AnnotationStyle,
  CloseReadingData,
  CloseReadingInput,
  CloseReadingInstance,
  Els,
  Mode,
  MountOptions,
  StoreEvent,
} from './types.js';

export type {
  Annotation,
  AnnotationInput,
  AnnotationStyle,
  CloseReadingData,
  CloseReadingInput,
  MountOptions,
} from './types.js';

const SVGNS = 'http://www.w3.org/2000/svg';
let instSeq = 0;

export class Instance implements CloseReadingInstance {
  root: HTMLElement;
  mode: Mode;
  opts: MountOptions;
  uid: string;
  noteCards: Map<string, HTMLElement>;
  focusedId: string | null;

  store!: Store;
  els!: Els;
  connectors!: Connectors;
  palette!: string[];
  markMap?: Map<string, HTMLElement[]>;
  pending?: { style: AnnotationStyle; color: string };
  storageKey?: string | null;
  ready?: Promise<unknown>;

  private _teardown: Array<() => void>;

  constructor(el: HTMLElement, mode: string | undefined, opts: MountOptions = {}) {
    this.root = el;
    this.mode = mode === 'edit' ? 'edit' : 'view';
    this.opts = opts;
    this.uid = (++instSeq).toString(36);
    this.noteCards = new Map();
    this.focusedId = null;
    this._teardown = [];
  }

  init(data: CloseReadingInput | unknown): this {
    const doc = this.root.ownerDocument ?? document;

    // Autosave: in edit mode, a stored snapshot for this key takes precedence so a
    // refresh doesn't lose work. (Pass storageKey to opt in.)
    this.storageKey = this.opts.storageKey || null;
    if (this.storageKey && this.mode === 'edit') {
      const saved = readStorage(this.storageKey);
      if (saved) data = saved;
    }

    this.store = new Store(data);

    // Debounced persistence on every change.
    if (this.storageKey && this.mode === 'edit') {
      const key = this.storageKey;
      let timer = 0;
      const off = this.store.on('change', () => {
        clearTimeout(timer);
        timer = setTimeout(() => writeStorage(key, this.store.toJSON()), 400);
      });
      this._teardown.push(() => {
        clearTimeout(timer);
        off();
      });
    }

    // --- skeleton ---
    this.root.classList.add('cr-root', `cr-mode-${this.mode}`);
    this.root.innerHTML = '';
    this.applyTheme();

    let toolbar: HTMLElement | undefined;
    if (this.mode === 'edit') {
      toolbar = buildToolbar(this);
      this.root.appendChild(toolbar);
    }

    const panels = doc.createElement('div');
    panels.className = 'cr-panels';

    const text = doc.createElement('div');
    text.className = 'cr-panel cr-text';
    if (this.store.data.title) {
      const h = doc.createElement('h2');
      h.className = 'cr-title';
      h.textContent = this.store.data.title;
      text.appendChild(h);
    }
    const body = doc.createElement('div');
    body.className = 'cr-text-body';
    text.appendChild(body);

    const notes = doc.createElement('div');
    notes.className = 'cr-panel cr-notes';
    const notesInner = doc.createElement('div');
    notesInner.className = 'cr-notes-inner';
    notes.appendChild(notesInner);

    panels.appendChild(text);
    panels.appendChild(notes);
    this.root.appendChild(panels);

    const svg = doc.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'cr-connectors');
    this.root.appendChild(svg);

    this.els = { panels, text, notes, body, notesInner, svg };
    if (toolbar) this.els.toolbar = toolbar;

    // --- modules ---
    this.connectors = new Connectors(this);
    this.refreshMarks();
    this.buildAllCards();
    setupInteractions(this);

    if (this.mode === 'edit') setupSelection(this);

    // --- reactive redraws ---
    const onScroll = () => this.connectors.schedule();
    text.addEventListener('scroll', onScroll);
    notes.addEventListener('scroll', onScroll);
    this._teardown.push(() => text.removeEventListener('scroll', onScroll));
    this._teardown.push(() => notes.removeEventListener('scroll', onScroll));

    const ro = new ResizeObserver(() => {
      this.relayout();
      this.connectors.schedule();
    });
    ro.observe(this.root);
    this._teardown.push(() => ro.disconnect());

    // Initial layout/draw once the DOM has been measured.
    requestAnimationFrame(() => {
      this.relayout();
      this.connectors.draw();
    });

    return this;
  }

  // Apply theme, palette, fonts, and arbitrary CSS-var overrides from options
  // (and, for declarative usage, from data- attributes on the host element).
  applyTheme(): void {
    const o = this.opts || {};
    const ds = this.root.dataset;

    // Palette drives the toolbar + per-note swatches and the default colour.
    const palette = o.palette || parseList(ds.palette);
    this.palette = Array.isArray(palette) && palette.length ? palette : PALETTE;

    // Theme: 'auto' (default, follows OS) | 'light' | 'dark'.
    const theme = o.theme || ds.theme;
    this.root.classList.remove('cr-theme-light', 'cr-theme-dark');
    if (theme === 'light') this.root.classList.add('cr-theme-light');
    else if (theme === 'dark') this.root.classList.add('cr-theme-dark');

    const fonts = o.fonts || {};
    const serif = fonts.serif || ds.fontSerif;
    const ui = fonts.ui || ds.fontUi;
    if (serif) this.root.style.setProperty('--cr-font', serif);
    if (ui) this.root.style.setProperty('--cr-ui-font', ui);

    // Escape hatch: { vars: { '--cr-text-size': '1.2rem', 'gap': '3rem' } }
    if (o.vars) {
      for (const [k, v] of Object.entries(o.vars)) {
        this.root.style.setProperty(k.startsWith('--') ? k : `--cr-${k}`, v);
      }
    }
  }

  // Rebuild the <mark> elements from the current annotations.
  refreshMarks(): void {
    this.markMap = applyMarks(this.els.body, this.store.data.text, this.store.annotations, this.uid);
  }

  // Ensure exactly one card exists per annotation, in document order.
  buildAllCards(): void {
    const inner = this.els.notesInner;
    const wanted = new Set(this.store.annotations.map((a) => a.id));
    for (const [id, card] of this.noteCards) {
      if (!wanted.has(id)) {
        card.remove();
        this.noteCards.delete(id);
      }
    }
    for (const ann of this.store.annotations) {
      if (!this.noteCards.has(ann.id)) {
        const card = buildNoteCard(this, ann);
        inner.appendChild(card);
        this.noteCards.set(ann.id, card);
      }
    }
  }

  relayout(): void {
    const entries = this.store.annotations.map((ann) => ({
      id: ann.id,
      cardEl: this.noteCards.get(ann.id)!,
      markEl: this.els.body.querySelector<HTMLElement>(`mark[data-ann="${ann.id}"]`),
    }));
    layoutNotes(entries, this.els.body, this.els.notesInner);
  }

  redraw(): void {
    this.connectors.schedule();
  }

  addAnnotation(raw: AnnotationInput): Annotation | null {
    const ann = this.store.add(raw);
    if (!ann) return null;
    this.refreshMarks();
    this.buildAllCards();
    this.relayout();
    this.redraw();
    if (this.mode === 'edit') {
      const ta = this.noteCards.get(ann.id)?.querySelector<HTMLElement>('.cr-note-input');
      if (ta) ta.focus();
    }
    return ann;
  }

  removeAnnotation(id: string): void {
    this.store.remove(id);
    this.refreshMarks();
    this.buildAllCards();
    this.relayout();
    this.redraw();
  }

  // --- public API ---
  toJSON(): CloseReadingData {
    return this.store.toJSON();
  }

  export(format: 'json' | 'html' = 'json'): string | null {
    return format === 'json' ? JSON.stringify(this.store.toJSON(), null, 2) : null;
  }

  on(evt: StoreEvent, cb: (payload: unknown) => void): () => void {
    return this.store.on(evt, cb);
  }

  // Drop the autosaved snapshot for this instance's storage key.
  clearStorage(): void {
    if (this.storageKey) removeStorage(this.storageKey);
  }

  destroy(): void {
    this._teardown.forEach((fn) => fn());
    this._teardown = [];
    this.root.innerHTML = '';
    this.root.classList.remove('cr-root', 'cr-mode-edit', 'cr-mode-view');
  }
}

function parseList(s: string | undefined): string[] | null {
  return typeof s === 'string' && s.trim() ? s.split(',').map((x) => x.trim()) : null;
}

// localStorage helpers, all failure-tolerant (private mode, quota, disabled storage).
function readStorage(key: string): unknown {
  try {
    const raw = localStorage.getItem(`cr:${key}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function writeStorage(key: string, data: unknown): void {
  try {
    localStorage.setItem(`cr:${key}`, JSON.stringify(data));
  } catch {
    /* ignore */
  }
}
function removeStorage(key: string): void {
  try {
    localStorage.removeItem(`cr:${key}`);
  } catch {
    /* ignore */
  }
}

export function mount(el: HTMLElement, opts: MountOptions = {}): Instance {
  const inst = new Instance(el, opts.mode, opts);
  if (opts.data) {
    inst.init(opts.data);
  } else if (opts.src) {
    inst.ready = fetch(opts.src)
      .then((r) => r.json())
      .then((d) => inst.init(d))
      .catch((err: unknown) => {
        el.textContent = `Failed to load annotations: ${(err as Error).message}`;
      });
  } else {
    inst.init({ text: el.textContent || '', annotations: [] });
  }
  return inst;
}

const mounted = new WeakSet<Element>();

// Auto-initialize declarative usage. Data comes from either a `data-src` URL or an
// inline <script type="application/json"> child (handy for Hugo / static embeds):
//   <div data-margins data-mode="view">
//     <script type="application/json">{ "text": "...", "annotations": [...] }</script>
//   </div>
export function autoInit(root: Document | HTMLElement = document): void {
  root.querySelectorAll<HTMLElement>('[data-margins]').forEach((el) => {
    if (mounted.has(el)) return;
    mounted.add(el);
    const opts: MountOptions = {
      mode: el.dataset.mode as Mode | undefined,
      storageKey: el.dataset.storageKey,
    };
    const inlineEl = el.querySelector('script[type="application/json"]');
    if (inlineEl) {
      try {
        opts.data = JSON.parse(inlineEl.textContent ?? '');
      } catch (err: unknown) {
        el.textContent = `Invalid inline annotation data: ${(err as Error).message}`;
        return;
      }
    } else {
      opts.src = el.dataset.src;
    }
    mount(el, opts);
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => autoInit());
  } else {
    autoInit();
  }
}

export default { mount, autoInit };
