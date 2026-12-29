---
sidebar_position: 5
---
# Make it yours

## Layout

Drag a panel by its title to the left, right or bottom of the window, or use the panel's menu. Drag the edge between panels to resize. The layout is yours alone until you choose **Save for everyone** in **Settings**, **Layout**.

## Style

**Settings**, **Appearance** edits `.informer/theme.css`. It loads after the built-in styles, so any rule wins. Most changes only need a variable:

```css
:root {
  --accent: light-dark(#0f766e, #4fd1c3); /* text and lines: light mode, dark mode */
  --accent-fill: #0f766e; /* buttons */
  --font: Georgia, serif;
  --radius: 4px;
}
```

## Logo

Upload one in **Appearance**, or point the variable at any file in this workspace:

```css
:root {
  --logo: url("/raw/main/.informer/logo.svg");
  --logo-width: 96px;
}
```

The style file and the logo are versioned like any document. An agent can propose a new theme on a branch, and it takes effect when you merge it.

## The published site

The published site and its preview follow the style above until you give them a look of their own. **Settings**, **Preview** shows a sample page while you choose. It writes two files, which you or an agent can also edit by hand.

`.informer/preview.json` holds the options. Leave out what should stay as it is:

```json title=".informer/preview.json"
{
  "name": "Acme docs",
  "logo": ".informer/preview-logo.svg",
  "logoWidth": 96,
  "scheme": "ocean",
  "colors": { "bar": ["#0f3d4a", "#071a20"] },
  "bar": "full",
  "barHeight": 56,
  "links": [{ "text": "Blog", "url": "https://example.com/blog" }],
  "documents": { "side": "left", "width": 260 },
  "hide": ["copy"]
}
```

| Option | Values |
| --- | --- |
| `name`, `showName` | Text, and `true` or `false` |
| `logo`, `logoDark`, `icon` | Path of an image in this workspace |
| `logoWidth`, `logoHeight` | Pixels |
| `scheme` | `workspace`, `ocean`, `forest`, `ember`, `iris`, `ink`, `contrast` |
| `colors` | `accent`, `background`, `surface`, `text`, `bar`, `panel`, each as `["#light", "#dark"]` with six digits |
| `mode` | `system`, `light`, `dark`. Hide `mode` too, and visitors cannot change it. |
| `style` | `cards`, `boxes`, `flat` |
| `corners` | `square`, `small`, `normal`, `round` |
| `font`, `docFont` | `geist`, `system`, `serif`, `mono` |
| `textWidth`, `density` | `normal` or `wide`, `compact` or `relaxed` |
| `documents`, `outline` | `side`: `left`, `right`, `hidden`. `width`: 160 to 460 pixels. |
| `bar`, `barHeight` | `page`, `full`, `hidden`, and 36 to 120 pixels |
| `links` | Up to 12, each with `text` and `url` |
| `banner`, `footer` | Text above everything and below every document |
| `hide` | Any of `search`, `mode`, `copy`, `edit`, `updated`, `pager` |

`.informer/preview.css` loads last and can change anything else:

```css title=".informer/preview.css"
:root { --bar: #14213d; --panel: transparent; --gap: 12px; --frame-radius: 0; }
.bar-links a { font-weight: 500; }
.panel-outline { border: 1px solid var(--border); }
```

The parts are `.banner`, `.bar`, `.bar-full`, `.bar-links`, `.dock-left`, `.dock-right`, `.panel-docs`, `.panel-outline`, `.doc` and `.site-footer`. For a font of your own, add its `.woff2` file to the workspace and load it with `@font-face` from `/raw/main/` and its path.
