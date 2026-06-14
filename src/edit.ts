// edit.ts — authoring: the toolbar, turning a text selection into an annotation,
// and exporting. Per-card editing lives with the card itself (view.ts); this module
// owns the global edit chrome and the selection→annotation flow.

import { getCharOffset } from './anchor.js';
import { STYLES, DEFAULT_COLOR } from './core.js';
import type { AnnotationStyle, CloseReadingData, CloseReadingInstance } from './types.js';

export function buildToolbar(inst: CloseReadingInstance): HTMLElement {
  const doc = inst.root.ownerDocument ?? document;
  const palette = inst.palette || [DEFAULT_COLOR];
  const bar = doc.createElement('div');
  bar.className = 'cr-toolbar';

  // Defaults applied to the next selection.
  const pending = (inst.pending = { style: 'highlight' as AnnotationStyle, color: palette[0] });

  const styleGroup = doc.createElement('div');
  styleGroup.className = 'cr-tool-group';
  STYLES.forEach((s) => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'cr-tool-style' + (s === pending.style ? ' cr-active' : '');
    b.dataset.style = s;
    b.textContent = s;
    b.addEventListener('click', () => {
      pending.style = s;
      styleGroup
        .querySelectorAll('.cr-tool-style')
        .forEach((el) => el.classList.toggle('cr-active', el === b));
    });
    styleGroup.appendChild(b);
  });
  bar.appendChild(styleGroup);

  const swatches = doc.createElement('div');
  swatches.className = 'cr-tool-group cr-swatches';
  palette.forEach((color, i) => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'cr-swatch' + (i === 0 ? ' cr-active' : '');
    b.style.background = color;
    b.title = color;
    b.addEventListener('click', () => {
      pending.color = color;
      swatches
        .querySelectorAll('.cr-swatch')
        .forEach((el) => el.classList.toggle('cr-active', el === b));
    });
    swatches.appendChild(b);
  });
  bar.appendChild(swatches);

  const hint = doc.createElement('span');
  hint.className = 'cr-hint';
  hint.textContent = 'Select text on the left to annotate';
  bar.appendChild(hint);

  const spacer = doc.createElement('span');
  spacer.className = 'cr-spacer';
  bar.appendChild(spacer);

  const jsonBtn = doc.createElement('button');
  jsonBtn.type = 'button';
  jsonBtn.className = 'cr-export';
  jsonBtn.textContent = 'Export JSON';
  jsonBtn.addEventListener('click', () => exportFile(inst, 'json'));
  bar.appendChild(jsonBtn);

  const htmlBtn = doc.createElement('button');
  htmlBtn.type = 'button';
  htmlBtn.className = 'cr-export';
  htmlBtn.textContent = 'Export HTML';
  htmlBtn.addEventListener('click', () => exportFile(inst, 'html'));
  bar.appendChild(htmlBtn);

  return bar;
}

// Capture a selection inside the text body and create an annotation from it.
export function setupSelection(inst: CloseReadingInstance): void {
  const body = inst.els.body;
  body.addEventListener('mouseup', () => {
    const sel = (body.ownerDocument ?? document).getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!body.contains(range.commonAncestorContainer)) return;

    let start = getCharOffset(body, range.startContainer, range.startOffset);
    let end = getCharOffset(body, range.endContainer, range.endOffset);
    if (start === end) return;
    if (start > end) [start, end] = [end, start];

    sel.removeAllRanges();

    // Capture self-healing context so the annotation survives later edits to the source.
    const text = inst.store.data.text;
    const CTX = 24;
    const pending = inst.pending ?? { style: 'highlight' as AnnotationStyle, color: DEFAULT_COLOR };
    inst.addAnnotation({
      start,
      end,
      style: pending.style,
      color: pending.color,
      quote: text.slice(start, end),
      prefix: text.slice(Math.max(0, start - CTX), start),
      suffix: text.slice(end, end + CTX),
    });
  });
}

function download(doc: Document, filename: string, text: string, type: string): void {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = doc.createElement('a');
  a.href = url;
  a.download = filename;
  doc.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function exportFile(inst: CloseReadingInstance, format: 'json' | 'html'): void {
  const doc = inst.root.ownerDocument ?? document;
  const data: CloseReadingData = inst.store.toJSON();
  if (format === 'json') {
    download(doc, 'margins.json', JSON.stringify(data, null, 2), 'application/json');
    return;
  }
  // Standalone view-mode page. Ships the data inline; expects the two library
  // files (margins.css / .js) to sit alongside it.
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeAttr(data.title || 'Close reading')}</title>
<link rel="stylesheet" href="margins.css">
</head>
<body>
<div data-margins data-mode="view"></div>
<script id="cr-data" type="application/json">${JSON.stringify(data)}<\/script>
<script src="margins.js"><\/script>
<script>
  CloseReading.mount(document.querySelector('[data-margins]'), {
    mode: 'view',
    data: JSON.parse(document.getElementById('cr-data').textContent)
  });
<\/script>
</body>
</html>`;
  download(doc, 'margins.html', html, 'text/html');
}

function escapeAttr(s: string): string {
  return String(s).replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
