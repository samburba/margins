# margins

A small, dependency-free library for writing **about** writing — close readings of
songs, poems, and prose. Two panels: the text you're analyzing on the left, your notes
on the right, with **highlights / underlines** on the text and **curved connecting
lines** tying each note to the span it discusses.

Two modes over one shared JSON format:

- **edit** — select text, mark it, write a note; connectors draw themselves; export.
- **view** — render exported annotations read-only on any site.

No runtime dependencies. Drop in one CSS file and one JS file.

```
┌───────────────────────────────┬───────────────────────────────┐
│  THE TEXT                     │   MY NOTES                     │
│  ...the ▓thing with feathers▓ ●──────●  Hope is the bird, not  │
│  that ‾perches in the soul‾ ●─────╮  │  like one — metaphor,    │
│                                    ╰──●  not simile.            │
└───────────────────────────────┴───────────────────────────────┘
```

## Install

**CDN / drop-in** (no build step):

```html
<link rel="stylesheet" href="https://unpkg.com/margins/dist/margins.css" />
<script src="https://unpkg.com/margins/dist/margins.js"></script>
```

**npm** (bundlers):

```bash
npm install margins
```

```js
import { mount } from 'margins';
import 'margins/style.css';
```

Ships ESM + IIFE builds, minified CSS, and TypeScript declarations.

## Quick start (drop-in)

```html
<link rel="stylesheet" href="margins.css" />
<script src="margins.js"></script>

<!-- Declarative: auto-initializes on load -->
<div data-margins data-mode="view" data-src="my-reading.json"></div>
```

Or mount it yourself:

```js
const inst = CloseReading.mount(document.querySelector('#app'), {
  mode: 'edit',          // 'edit' | 'view'
  data: { title, text, annotations },   // or: src: 'my-reading.json'
  storageKey: 'my-post', // optional: autosave edits to localStorage, restore on reload
});

inst.toJSON();           // current state as a plain object
inst.export('json');     // pretty-printed JSON string
inst.on('change', cb);   // observe edits
inst.clearStorage();     // drop the autosaved snapshot for this storageKey
inst.destroy();
```

**Autosave** — pass `storageKey` in edit mode and every change is debounced to
`localStorage`; on reload the saved snapshot is restored automatically. Storage failures
(private mode, quota) are swallowed silently.

**Accessibility** — marks and notes are keyboard-focusable (`Tab`), spotlight their
partner on focus, and pair via ARIA (`role`, `aria-describedby`). `Enter` / `Space` on a
mark scrolls to its note and moves focus there, and vice versa.

In edit mode the toolbar also offers **Export JSON** (your annotations) and
**Export HTML** (a standalone read-only page that loads `margins.css` /
`margins.js` from alongside it).

## Theming & customization

Everything is namespaced under `.cr-root` and driven by CSS custom properties, so you
can restyle it without touching the source. Three ways, in increasing convenience:

**1. Mount options**

```js
CloseReading.mount(el, {
  mode: 'view',
  theme: 'dark',                              // 'auto' (default, follows OS) | 'light' | 'dark'
  palette: ['#111', '#c0392b', '#2980b9'],    // swatches + default mark colour
  fonts: { serif: '"Iowan Old Style", serif', ui: '"Inter", sans-serif' },
  vars: { '--cr-text-size': '1.2rem', 'measure': '42rem' }, // any token; '--cr-' auto-prefixed
});
```

**2. Declarative attributes** (for auto-init)

```html
<div data-margins data-mode="view" data-src="x.json"
     data-theme="dark" data-palette="#111,#c0392b,#2980b9"
     data-font-serif="Georgia, serif"></div>
```

**3. Plain CSS** — override any token globally or per-instance:

```css
.cr-root { --cr-text-size: 1.15rem; --cr-measure: 40rem; --cr-accent: #b7791f; }
```

**Dark mode** follows `prefers-color-scheme` by default; force it with the `theme`
option, `data-theme`, or the `.cr-theme-dark` / `.cr-theme-light` classes.

Common tokens (see `src/styles.css` for the full set):

| Token | What it controls |
| --- | --- |
| `--cr-font`, `--cr-ui-font`, `--cr-mono-font` | Reading / UI / code fonts |
| `--cr-text-size`, `--cr-text-leading`, `--cr-measure` | Reading type size, line-height, column width |
| `--cr-note-size`, `--cr-note-leading` | Note type |
| `--cr-text-bg`, `--cr-notes-bg`, `--cr-card-bg`, `--cr-frame-bg` | Surfaces |
| `--cr-ink`, `--cr-ink-soft`, `--cr-mark-ink`, `--cr-accent` | Text, muted text, highlighted-text, accent |
| `--cr-border`, `--cr-radius`, `--cr-gap`, `--cr-pad`, `--cr-line-w` | Borders, shape, spacing, connector width |
| `--cr-panel-h` | Panel height |

Highlighted text always uses `--cr-mark-ink` (dark) so it stays legible on pastel
highlights in any theme. The text column is capped at `--cr-measure` for a comfortable
reading line length.

## Data format

```jsonc
{
  "title": "…",
  "text": "the raw source, verbatim — newlines preserved",
  "annotations": [
    {
      "id": "a1",
      "start": 14,            // character offset into `text`
      "end": 33,              // exclusive
      "style": "highlight",   // "highlight" | "underline" | "strike"
      "color": "#ffd54f",
      "note": "markdown: *em*, **strong**, `code`",

      "quote": "the thing",        // optional self-healing context (auto-captured)
      "prefix": "\"Hope\" is ",     // ~24 chars before the span
      "suffix": " with feathers"    // ~24 chars after
    }
  ]
}
```

Offsets index into the **raw** `text`, which is rendered verbatim (`white-space:
pre-wrap`) so they map 1:1 to characters. Markdown is applied only to notes — never to
the source — which keeps offsets trustworthy. Invalid or out-of-range spans are dropped
on load.

**Self-healing anchors** — the editor also records each span's `quote` plus a little
surrounding context. On load, if the offsets no longer line up with the quote (because
you rewrote the source), the annotation is re-located by searching for the quote,
disambiguating repeats by context. Annotations whose quote has vanished are dropped
rather than mis-placed. This is what makes it safe to edit a post after annotating it.

## Use in Hugo

A ready-made shortcode lets you embed readings in blog posts — inline JSON or a
referenced file, with one-time asset loading per page:

```text
{{< margins mode="view" >}}
{ "title": "…", "text": "…", "annotations": [ … ] }
{{< /margins >}}

{{< margins src="hope.json" theme="dark" height="80vh" />}}
```

See [`hugo/README.md`](hugo/README.md) for install and authoring steps; the shortcode is
in `hugo/layouts/shortcodes/margins.html` and a copy-paste example post is in
`hugo/example-post.md`.

## Develop

```bash
npm install        # dev-only: typescript, esbuild, @playwright/test
npm run build      # tsc -> lib/ (ESM + .d.ts), esbuild -> dist/ (IIFE + ESM + CSS)
npm test           # unit tests (type-checks first)
npm run test:e2e   # Playwright browser tests (needs: npx playwright install chromium)
```

Source is strict TypeScript under `src/`. `tsc` emits `lib/` (the npm import target,
with declarations) and `build.mjs` bundles the `dist/` drop-in artifacts. Open
`demo/index.html` (editor) and `demo/published.html` (viewer) over a local static
server (`npx serve` or `python3 -m http.server`). See `CONTRIBUTING.md` for the module
map and `RELEASING.md` for publishing.

## Notes & limits (v1)

- The text panel renders plain text (great for lyrics, poems, prose). Rich/arbitrary
  HTML source is out of scope so offset anchoring stays robust.
- Overlapping annotations render (boundaries are split); deeply nested overlaps are
  allowed but kept visually simple.
- Below 720px the panels stack and connecting lines are hidden in favor of tap-to-reveal
  pairing (tap a highlight to jump to its note, and vice versa).

## License

MIT
