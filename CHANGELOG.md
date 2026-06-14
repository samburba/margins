# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/) and the project adheres to
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- **Migrated the source to TypeScript** (strict). The build now compiles `src/*.ts`
  to `lib/` (ESM + `.d.ts`) for npm consumers and bundles `dist/` (IIFE + ESM) for the
  CDN drop-in. Generated declarations replace the hand-written ones.

### Added

- **End-to-end tests** (Playwright): connector geometry recompute, hover spotlight,
  dark-theme surfaces, and the live select-to-annotate flow, run in CI.
- **GitHub Pages** workflow deploying a landing page + live demos.
- `RELEASING.md` with the publish checklist.

## [0.2.0] - 2026-06-14

### Added

- **Theming system**: semantic CSS custom-property tokens, `theme` (auto/light/dark)
  with `prefers-color-scheme` default, `palette` / `fonts` / `vars` mount options, and
  matching `data-` attributes.
- **Readability**: capped reading measure, looser leading, theme-aware highlight ink,
  focus-visible rings, subtle scrollbars, reduced-motion support.
- **Self-healing anchors**: annotations store `quote` + `prefix`/`suffix`; on load they
  re-anchor against the current text and orphans are dropped.
- **Accessibility**: keyboard-focusable marks/notes, ARIA pairing, Enter/Space activation.
- **Autosave**: `storageKey` option persists edits to localStorage and restores them.
- **Hugo integration**: shortcode (inline JSON or file/page-bundle), inline-data
  auto-init, example post, and a runnable example site.
- Distribution: ESM + IIFE + minified CSS builds, TypeScript declarations, npm metadata.

## [0.1.0]

### Added

- Initial two-panel margins widget: verbatim text, highlight/underline/strike
  marks, note cards with collision-avoidance layout, and SVG connectors that track
  independent panel scrolling. Edit and view modes over a shared JSON format. Vanilla,
  zero-runtime-dependency drop-in.
