// anchor.ts — convert between character offsets into the raw source text and
// positions in the rendered DOM. This is the load-bearing core: every annotation
// is stored as a [start, end) offset into the source `text`, and these helpers map
// that to/from the actual text nodes on screen.
//
// Design note: the text panel renders the source *verbatim* in a single text node
// (white-space: pre-wrap), so offsets map 1:1 to characters. Markdown is only ever
// applied to notes, never to the source — that keeps offsets trustworthy.

import type { Annotation, AnnotationInput, RangeSegment, Span } from './types.js';

// Collect the text nodes inside `container`, in document order.
export function textNodesOf(container: Node): Text[] {
  const doc = container.ownerDocument ?? document;
  const walker = doc.createTreeWalker(container, NodeFilter.SHOW_TEXT, null);
  const nodes: Text[] = [];
  let n: Node | null;
  while ((n = walker.nextNode())) nodes.push(n as Text);
  return nodes;
}

// Convert a DOM point (node, offset) — e.g. from a Selection — to a character
// offset within `container`'s text content.
export function getCharOffset(container: Node, node: Node, offset: number): number {
  // If the point is anchored to an element, translate it to a text position by
  // summing the lengths of the text nodes that precede child `offset`.
  if (node.nodeType !== Node.TEXT_NODE) {
    let before = 0;
    for (let i = 0; i < offset && i < node.childNodes.length; i++) {
      before += node.childNodes[i].textContent?.length ?? 0;
    }
    const ref: Node = node.childNodes[offset] ?? node;
    const nodes = textNodesOf(container);
    let total = 0;
    for (const t of nodes) {
      if (ref.contains ? ref.contains(t) : t === ref) return total + before;
      total += t.data.length;
    }
    return total + before;
  }

  const nodes = textNodesOf(container);
  let total = 0;
  for (const t of nodes) {
    if (t === node) return total + offset;
    total += t.data.length;
  }
  return total;
}

// Pure arithmetic (no DOM): given the ordered lengths of the text chunks and a
// [start, end) range, return the sub-ranges {nodeIndex, from, to} that fall inside
// the range. Exported so it can be unit-tested without a browser.
export function planRangeSegments(lengths: number[], start: number, end: number): RangeSegment[] {
  const segments: RangeSegment[] = [];
  let pos = 0;
  for (let i = 0; i < lengths.length; i++) {
    const len = lengths[i];
    const nodeStart = pos;
    const nodeEnd = pos + len;
    const s = Math.max(start, nodeStart);
    const e = Math.min(end, nodeEnd);
    if (s < e) {
      segments.push({ nodeIndex: i, from: s - nodeStart, to: e - nodeStart });
    }
    pos = nodeEnd;
  }
  return segments;
}

// Deterministic DOM id for an annotation's note card, namespaced per instance so
// multiple widgets on one page don't collide. Used to wire mark -> note for a11y.
export function noteDomId(uid: string, annId: string): string {
  return `cr-${uid}-note-${annId}`;
}

// Split a text node so that [from, to) becomes its own text node, then wrap that
// node in a <mark>. Returns the created <mark>.
function wrapTextPortion(
  textNode: Text,
  from: number,
  to: number,
  ann: Annotation,
  uid: string
): HTMLElement {
  let node: Text = textNode;
  if (from > 0) node = node.splitText(from); // node now begins at `from`
  if (to - from < node.data.length) node.splitText(to - from); // trim tail
  const doc = node.ownerDocument ?? document;
  const mark = doc.createElement('mark');
  mark.className = `cr-mark cr-${ann.style || 'highlight'}`;
  mark.dataset.ann = ann.id;
  if (ann.color) mark.style.setProperty('--cr-color', ann.color);
  // Accessibility: the span is an activatable control that points at its note.
  mark.setAttribute('role', 'button');
  mark.setAttribute('tabindex', '0');
  mark.setAttribute('aria-describedby', noteDomId(uid, ann.id));
  mark.setAttribute('aria-label', `Annotated text, ${ann.style || 'highlight'}`);
  node.parentNode!.insertBefore(mark, node);
  mark.appendChild(node);
  return mark;
}

// Wrap every annotation's span in <mark> elements within `container`.
// Wrapping never changes the container's textContent (only its structure), so we
// can process annotations one at a time, recomputing text nodes each pass — offsets
// stay valid throughout. Returns a Map of annotation id -> array of mark elements.
export function wrapRanges(
  container: Node,
  annotations: Annotation[],
  uid = '0'
): Map<string, HTMLElement[]> {
  const marksById = new Map<string, HTMLElement[]>();
  for (const ann of annotations) {
    const nodes = textNodesOf(container);
    const lengths = nodes.map((t) => t.data.length);
    const segments = planRangeSegments(lengths, ann.start, ann.end);
    const marks: HTMLElement[] = [];
    // Wrap right-to-left within each node set so earlier splits don't shift later
    // segments. Segments live in distinct nodes, but reversing is harmless & safe.
    for (let i = segments.length - 1; i >= 0; i--) {
      const seg = segments[i];
      const mark = wrapTextPortion(nodes[seg.nodeIndex], seg.from, seg.to, ann, uid);
      marks.unshift(mark);
    }
    if (marks.length) marksById.set(ann.id, marks);
  }
  return marksById;
}

// Self-healing anchor resolution. An annotation may carry the exact `quote` it
// covered plus a little `prefix`/`suffix` context. Given the current source text,
// return corrected { start, end }:
//   - no quote stored  -> trust (and clamp) the raw offsets
//   - offsets still hit the quote -> keep them (fast path)
//   - otherwise re-find the quote, disambiguating by context when it repeats
//   - unfindable -> null (caller drops the orphaned annotation)
export function resolveAnchor(text: string, ann: AnnotationInput): Span | null {
  const { start, end, quote } = ann;

  if (quote == null || quote === '') {
    if (!Number.isInteger(start) || !Number.isInteger(end)) return null;
    const s = Math.max(0, start as number);
    const e = Math.min(text.length, end as number);
    return e > s ? { start: s, end: e } : null;
  }

  if (Number.isInteger(start) && text.slice(start as number, (start as number) + quote.length) === quote) {
    return { start: start as number, end: (start as number) + quote.length };
  }

  const occurrences: number[] = [];
  let i = text.indexOf(quote);
  while (i !== -1) {
    occurrences.push(i);
    i = text.indexOf(quote, i + 1);
  }
  if (occurrences.length === 0) return null;
  if (occurrences.length === 1) {
    return { start: occurrences[0], end: occurrences[0] + quote.length };
  }

  // Multiple matches: score each by how well its surroundings match the stored
  // context, with proximity to the original offset as a tiebreak.
  const prefix = ann.prefix || '';
  const suffix = ann.suffix || '';
  let best = occurrences[0];
  let bestScore = -Infinity;
  for (const pos of occurrences) {
    const before = text.slice(Math.max(0, pos - prefix.length), pos);
    const after = text.slice(pos + quote.length, pos + quote.length + suffix.length);
    let score = 0;
    if (prefix) score += before.endsWith(prefix) ? 2 : before.endsWith(prefix.slice(-4)) ? 1 : 0;
    if (suffix) score += after.startsWith(suffix) ? 2 : after.startsWith(suffix.slice(0, 4)) ? 1 : 0;
    if (Number.isInteger(start)) score -= Math.abs(pos - (start as number)) / (text.length + 1) / 1000;
    if (score > bestScore) {
      bestScore = score;
      best = pos;
    }
  }
  return { start: best, end: best + quote.length };
}
