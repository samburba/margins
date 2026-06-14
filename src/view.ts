// view.ts — note cards plus the focus/hover behaviour shared by BOTH modes.
// A card is read-only in view mode and editable in edit mode (textarea + controls
// wired straight to the store). Hovering a note or its span brightens the pair and
// dims the rest; clicking scrolls the counterpart into view.

import { inlineMarkdown } from './render.js';
import { noteDomId } from './anchor.js';
import { STYLES } from './core.js';
import type { Annotation, AnnotationStyle, CloseReadingInstance } from './types.js';

// Build the card element for one annotation. Editable iff inst.mode === 'edit'.
export function buildNoteCard(inst: CloseReadingInstance, ann: Annotation): HTMLElement {
  const doc = inst.root.ownerDocument ?? document;
  const card = doc.createElement('div');
  card.className = 'cr-note';
  card.dataset.ann = ann.id;
  card.id = noteDomId(inst.uid, ann.id);
  card.style.setProperty('--cr-color', ann.color);
  // Accessibility: focusable note region paired with its mark via the shared id.
  card.setAttribute('role', 'note');
  card.setAttribute('tabindex', '0');

  if (inst.mode === 'edit') {
    const bar = doc.createElement('div');
    bar.className = 'cr-note-bar';

    // Colour swatches.
    const swatches = doc.createElement('div');
    swatches.className = 'cr-swatches';
    (inst.palette || []).forEach((color) => {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'cr-swatch';
      b.style.background = color;
      b.title = color;
      b.addEventListener('click', () => {
        inst.store.update(ann.id, { color });
        card.style.setProperty('--cr-color', color);
        inst.root
          .querySelectorAll<HTMLElement>(`mark[data-ann="${ann.id}"]`)
          .forEach((m) => m.style.setProperty('--cr-color', color));
        inst.redraw();
      });
      swatches.appendChild(b);
    });
    bar.appendChild(swatches);

    // Style picker.
    const sel = doc.createElement('select');
    sel.className = 'cr-style-select';
    STYLES.forEach((s) => {
      const o = doc.createElement('option');
      o.value = s;
      o.textContent = s;
      if (s === ann.style) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', () => {
      const style = sel.value as AnnotationStyle;
      inst.store.update(ann.id, { style });
      inst.root.querySelectorAll<HTMLElement>(`mark[data-ann="${ann.id}"]`).forEach((m) => {
        m.className = `cr-mark cr-${style}`;
      });
    });
    bar.appendChild(sel);

    const del = doc.createElement('button');
    del.type = 'button';
    del.className = 'cr-note-del';
    del.title = 'Delete annotation';
    del.textContent = '×';
    del.addEventListener('click', () => inst.removeAnnotation(ann.id));
    bar.appendChild(del);

    card.appendChild(bar);

    const ta = doc.createElement('textarea');
    ta.className = 'cr-note-input';
    ta.value = ann.note;
    ta.placeholder = 'Write your note… (*em*, **strong**, `code`)';
    ta.rows = 2;
    const autosize = () => {
      ta.style.height = 'auto';
      ta.style.height = `${ta.scrollHeight}px`;
    };
    ta.addEventListener('input', () => {
      inst.store.update(ann.id, { note: ta.value });
      autosize();
      inst.relayout();
      inst.redraw();
    });
    card.appendChild(ta);
    // Defer initial autosize until the card is in the DOM (scrollHeight needs layout).
    requestAnimationFrame(autosize);
  } else {
    const body = doc.createElement('div');
    body.className = 'cr-note-body';
    body.innerHTML = inlineMarkdown(ann.note);
    card.appendChild(body);
  }

  return card;
}

// Spotlight one annotation (or clear with null) across marks, cards, and lines.
export function focusAnnotation(inst: CloseReadingInstance, id: string | null): void {
  inst.focusedId = id;
  inst.root.classList.toggle('cr-has-focus', id != null);
  inst.root.querySelectorAll<HTMLElement>('[data-ann]').forEach((el) => {
    el.classList.toggle('cr-focus', id != null && el.dataset.ann === id);
  });
}

// Scroll an annotation's counterpart into view: from a mark -> its note, and back.
// Returns the counterpart element (for optional follow-up focus).
function activatePair(inst: CloseReadingInstance, el: HTMLElement): HTMLElement | null {
  const id = el.dataset.ann;
  if (!id) return null;
  const isMark = el.tagName === 'MARK';
  const target: HTMLElement | null = isMark
    ? inst.noteCards.get(id) ?? null
    : inst.root.querySelector<HTMLElement>(`mark[data-ann="${id}"]`);
  const panel = isMark ? inst.els.notes : inst.els.text;
  if (!target) return null;
  const pr = panel.getBoundingClientRect();
  const tr = target.getBoundingClientRect();
  panel.scrollTop += tr.top - pr.top - pr.height / 2 + tr.height / 2;
  focusAnnotation(inst, id);
  inst.redraw();
  return target;
}

// Delegated hover + keyboard wiring. Attached once; survives re-renders.
export function setupInteractions(inst: CloseReadingInstance): void {
  const root = inst.root;

  // Pointer hover.
  root.addEventListener('mouseover', (e) => {
    const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-ann]');
    if (el) focusAnnotation(inst, el.dataset.ann ?? null);
  });
  root.addEventListener('mouseleave', () => focusAnnotation(inst, null));

  // Keyboard focus spotlights the pair too (Tab onto a mark or note).
  root.addEventListener('focusin', (e) => {
    const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-ann]');
    if (el) focusAnnotation(inst, el.dataset.ann ?? null);
  });
  root.addEventListener('focusout', (e) => {
    if (!root.contains(e.relatedTarget as Node | null)) focusAnnotation(inst, null);
  });

  const activate = (e: Event) => {
    const t = e.target as HTMLElement | null;
    const el = t?.closest<HTMLElement>('[data-ann]');
    if (!el || t?.closest('button, select, textarea, input')) return;
    if (e.type === 'keydown') {
      const ke = e as KeyboardEvent;
      if (ke.key !== 'Enter' && ke.key !== ' ') return;
      e.preventDefault();
      // From a mark, move focus into the revealed note (and vice versa).
      const target = activatePair(inst, el);
      if (target && typeof target.focus === 'function') target.focus();
    } else {
      activatePair(inst, el);
    }
  };
  root.addEventListener('click', activate);
  root.addEventListener('keydown', activate);
}
