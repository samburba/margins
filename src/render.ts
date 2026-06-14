// render.ts — paint the source text into the left panel and (re)apply annotation
// marks. The source is rendered verbatim in a single text node so character offsets
// map 1:1; see anchor.ts for why.

import { wrapRanges } from './anchor.js';
import type { Annotation } from './types.js';

function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"]/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
      })[c] as string
  );
}

// A deliberately tiny inline-Markdown subset, used ONLY for note text (never the
// source). Supports **strong**, *em*, `code`, and line breaks.
export function inlineMarkdown(src: string): string {
  const lines = String(src)
    .split('\n')
    .map((line) => {
      let h = escapeHtml(line);
      h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      h = h.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      h = h.replace(/`([^`]+)`/g, '<code>$1</code>');
      return h;
    });
  return lines.join('<br>');
}

// Render the raw source into `bodyEl` as a single text node, then wrap annotations.
// Returns the Map of annotation id -> mark elements.
export function applyMarks(
  bodyEl: HTMLElement,
  text: string,
  annotations: Annotation[],
  uid: string
): Map<string, HTMLElement[]> {
  bodyEl.textContent = '';
  bodyEl.appendChild((bodyEl.ownerDocument ?? document).createTextNode(text));
  return wrapRanges(bodyEl, annotations, uid);
}
