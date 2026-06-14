# Contributing

Thanks for your interest in margins.

## Development

```bash
npm install        # dev-only: typescript, esbuild, @playwright/test
npm run typecheck  # tsc --noEmit
npm test           # unit tests (pretest compiles src -> lib first)
npm run build      # tsc -> lib/ (ESM + .d.ts), esbuild -> dist/ (IIFE + ESM + CSS)
npm run test:e2e   # Playwright browser tests (needs: npx playwright install chromium)
```

Open `demo/index.html` (editor) and `demo/published.html` (viewer) over a local static
server (`npx serve` or `python3 -m http.server`) to exercise the visual behavior.

## Architecture

Source is small, modular TypeScript under `src/`:

| File | Responsibility |
| --- | --- |
| `types.ts` | shared types + the internal instance shape |
| `anchor.ts` | offset ⇄ DOM mapping; `resolveAnchor` self-healing |
| `core.ts` | schema, validation, observable `Store` |
| `render.ts` | verbatim text + mark application; note Markdown |
| `layout.ts` | note-card placement with collision avoidance |
| `connectors.ts` | SVG Bézier connectors; dual-panel scroll tracking |
| `view.ts` | note cards, hover/keyboard focus, pairing |
| `edit.ts` | toolbar, selection → annotation, export |
| `index.ts` | bootstrap, public API, theming, autosave, auto-init |

Import specifiers use `.js` extensions (e.g. `./core.js`) so the compiled `lib/` runs
as native Node ESM; TypeScript and esbuild both resolve them to the `.ts` sources.

## Guidelines

- Keep the runtime dependency-free. typescript / esbuild / playwright are dev-only.
- Preserve offset fidelity: the source text panel must render verbatim. Markdown applies
  to notes only.
- Add or update tests in `test/` for any change to the anchoring or data layer.
- Match the existing two-space, single-quote, semicolon style.
- Update `CHANGELOG.md` under `[Unreleased]`.
