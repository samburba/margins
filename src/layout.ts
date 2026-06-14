// layout.ts — position note cards down the right panel so each sits near the
// vertical position of the span it discusses, then nudge them down to avoid overlap.

export interface LayoutEntry {
  id: string;
  cardEl: HTMLElement;
  markEl: HTMLElement | null;
}

const GAP = 12; // px between stacked cards

// Vertical position of a mark within the (scroll-independent) content of the text
// body. getBoundingClientRect on both the mark and the body already account for the
// current scroll, so their difference is a stable content-space offset.
function anchorContentY(markEl: HTMLElement | null, bodyEl: HTMLElement): number {
  if (!markEl) return 0;
  const m = markEl.getBoundingClientRect();
  const b = bodyEl.getBoundingClientRect();
  return m.top - b.top + m.height / 2;
}

// Place each card. `entries` is [{ id, cardEl, markEl }] in document order.
export function layoutNotes(entries: LayoutEntry[], bodyEl: HTMLElement, innerEl: HTMLElement): void {
  let prevBottom = -Infinity;
  let maxBottom = 0;
  for (const { cardEl, markEl } of entries) {
    const desired = Math.max(0, anchorContentY(markEl, bodyEl) - cardEl.offsetHeight / 2);
    const top = Math.max(desired, prevBottom + GAP);
    cardEl.style.top = `${top}px`;
    prevBottom = top + cardEl.offsetHeight;
    maxBottom = Math.max(maxBottom, prevBottom);
  }
  // Grow the scroll container so the lowest card is reachable.
  innerEl.style.minHeight = `${maxBottom + GAP}px`;
}
