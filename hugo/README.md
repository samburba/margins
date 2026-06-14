# Using margins in Hugo

Embed interactive close readings in any Hugo post with a shortcode.

## Install (once)

1. Build the library (`npm run build` in the repo root), then copy the two artifacts
   into your site's `static/` directory:

   ```
   your-hugo-site/
     static/margins/
       margins.js
       margins.css
   ```

2. Copy the shortcode into your site's layouts:

   ```
   your-hugo-site/layouts/shortcodes/margins.html
   ```

That's it — the shortcode injects the CSS/JS itself (once per page).

## Authoring a reading

Open `demo/index.html` from the library, write your reading in the editor, and click
**Export JSON**. Then embed it one of two ways.

### Inline (simplest — paste the JSON into the post)

Use the **angle-bracket** shortcode form so Hugo doesn't parse the JSON as Markdown:

```text
{{< margins mode="view" >}}
{ "title": "…", "text": "…", "annotations": [ … ] }
{{< /margins >}}
```

### From a file (page bundle)

Put the exported JSON next to your post and reference it by name:

```text
content/posts/my-reading/
  index.md
  hope.json
```

```text
{{< margins src="hope.json" >}}
```

Or reference a file under `static/` with an absolute path:

```text
{{< margins src="/readings/hope.json" theme="dark" height="80vh" >}}
```

## Parameters

| Param | Default | Notes |
| --- | --- | --- |
| `mode` | `view` | `view` (read-only) or `edit` (authoring) |
| `src` | — | Page-bundle resource name, or `/`-absolute path. Omit when using inline JSON |
| `theme` | auto | `light` or `dark`; default follows the reader's OS |
| `height` | `70vh` | Any CSS length; sets `--cr-panel-h` |

Everything else (fonts, colours, measure) is themeable via the CSS tokens documented in
the main README — set them in your site CSS on `.cr-root`.

## Note

The connecting lines need width to breathe, so the two-panel view is best in a wide or
full-width post layout. On narrow screens the panels stack and lines are replaced by
tap-to-reveal pairing automatically.
