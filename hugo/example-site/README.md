# Example Hugo site

A complete, runnable Hugo site showing the `margins` shortcode in a post.

```bash
cd hugo/example-site
hugo server
# open http://localhost:1313/  ->  follow the "Close reading: Dickinson's Hope" post
```

What's wired up:

- `layouts/shortcodes/margins.html` — the shortcode (copy of `hugo/`'s).
- `static/margins/` — the built `margins.js` / `.css` (copies of `dist/`).
- `content/posts/hope/` — a page bundle: `index.md` + its `hope.json` reading.

To pull this into your real site, copy those three things into the matching locations
and re-export the library (`npm run build`) whenever you change it. See `../README.md`
for the shortcode reference.
