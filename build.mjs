// build.mjs — bundle the ESM source into the drop-in artifacts in dist/:
//   margins.js      IIFE, global `CloseReading` (for <script> tags / CDN)
//   margins.esm.js  ESM (for bundlers / `import`)
//   margins.css     minified styles
// esbuild is the only (dev-only) dependency. Run: node build.mjs
import * as esbuild from 'esbuild';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)));
const note = `margins v${pkg.version} — MIT License — ${pkg.homepage}`;
const banner = { js: `/*! ${note} */` };

const common = { entryPoints: ['src/index.ts'], bundle: true, minify: true, banner };

// IIFE global. esbuild assigns the module namespace to the global; the footer flattens
// the default export so `CloseReading.mount` / `.autoInit` are available directly.
await esbuild.build({
  ...common,
  format: 'iife',
  globalName: 'CloseReading',
  footer: { js: 'CloseReading=Object.assign(CloseReading.default,CloseReading);' },
  outfile: 'dist/margins.js',
});

// ESM for bundlers.
await esbuild.build({
  ...common,
  format: 'esm',
  outfile: 'dist/margins.esm.js',
});

// Styles.
await esbuild.build({
  entryPoints: ['src/styles.css'],
  bundle: true,
  minify: true,
  banner: { css: `/*! ${note} */` },
  outfile: 'dist/margins.css',
});

console.log(`Built margins v${pkg.version}: dist/margins.js, .esm.js, .css`);
