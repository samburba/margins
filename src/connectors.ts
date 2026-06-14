// connectors.ts — the curved lines tying each note to its span. A single SVG
// overlay spans the whole widget; one cubic Bézier per annotation, redrawn (rAF-
// throttled) whenever either panel scrolls, the window resizes, or focus changes.
//
// Both panels scroll independently, so endpoints are recomputed from live
// getBoundingClientRect() every frame and a line is hidden when either end scrolls
// out of its panel's visible area.

import type { CloseReadingInstance } from './types.js';

const SVGNS = 'http://www.w3.org/2000/svg';

export class Connectors {
  private inst: CloseReadingInstance;
  private svg: SVGSVGElement;
  private paths: Map<string, SVGPathElement>;
  private _frame: number;

  constructor(inst: CloseReadingInstance) {
    this.inst = inst;
    this.svg = inst.els.svg;
    this.paths = new Map();
    this._frame = 0;
    this.schedule = this.schedule.bind(this);
  }

  // Coalesce many scroll/resize events into one draw per animation frame.
  schedule(): void {
    if (this._frame) return;
    this._frame = requestAnimationFrame(() => {
      this._frame = 0;
      this.draw();
    });
  }

  private _pathFor(id: string, color: string): SVGPathElement {
    let p = this.paths.get(id);
    if (!p) {
      p = document.createElementNS(SVGNS, 'path');
      p.setAttribute('class', 'cr-line');
      p.dataset.ann = id;
      this.svg.appendChild(p);
      this.paths.set(id, p);
    }
    if (color) p.style.setProperty('--cr-color', color);
    return p;
  }

  draw(): void {
    const { inst } = this;
    const svgRect = this.svg.getBoundingClientRect();
    const textRect = inst.els.text.getBoundingClientRect();
    const notesRect = inst.els.notes.getBoundingClientRect();

    const live = new Set<string>();
    for (const ann of inst.store.annotations) {
      const marks = inst.root.querySelectorAll<HTMLElement>(`mark[data-ann="${ann.id}"]`);
      const card = inst.noteCards.get(ann.id);
      if (!marks.length || !card) continue;
      live.add(ann.id);

      const mark = marks[marks.length - 1]; // anchor on the span's trailing edge
      const m = mark.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      const path = this._pathFor(ann.id, ann.color);

      // Hide the line when either endpoint is scrolled out of its panel.
      const markVisible = m.bottom > textRect.top && m.top < textRect.bottom;
      const cardVisible = c.bottom > notesRect.top && c.top < notesRect.bottom;
      if (!markVisible || !cardVisible) {
        path.style.display = 'none';
        continue;
      }
      path.style.display = '';

      // Endpoints, clamped to each panel's visible band, in SVG-local coords.
      const x1 = m.right - svgRect.left;
      const y1 = clamp(m.top + m.height / 2, textRect.top, textRect.bottom) - svgRect.top;
      const x2 = c.left - svgRect.left;
      const y2 = clamp(c.top + c.height / 2, notesRect.top, notesRect.bottom) - svgRect.top;

      const dx = Math.max(40, (x2 - x1) * 0.45);
      path.setAttribute('d', `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`);
    }

    // Drop paths for annotations that no longer exist.
    for (const [id, p] of this.paths) {
      if (!live.has(id)) {
        p.remove();
        this.paths.delete(id);
      }
    }
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(Math.max(v, lo), hi);
}
