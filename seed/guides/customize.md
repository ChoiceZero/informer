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

## Sidebar

**Settings**, **Sidebar** changes its colors, sizes, entries and links. The sidebar next to the form shows each change at once. It writes `sidebar` in `.informer/workspace.json`:

```json title=".informer/workspace.json"
{
  "sidebar": {
    "colors": { "background": ["#16213a", "#0a0e14"], "selected": ["#2b3d66", "#1b2740"] },
    "rowHeight": 36,
    "active": "line",
    "folders": "closed",
    "items": ["search", "documents", "links", "settings"],
    "links": [{ "text": "Roadmap", "url": "https://example.com/roadmap" }]
  }
}
```

| Option | Values |
| --- | --- |
| `colors` | `background`, `text`, `strong`, `icon`, `hover`, `selected`, `selectedText`, `line`, each as `["#light", "#dark"]` |
| `rowHeight`, `textSize`, `gap`, `corners`, `indent`, `padding` | Pixels |
| `font` | `geist`, `system`, `serif`, `mono` |
| `active` | How the current entry looks: `fill`, `line`, `text` |
| `folders` | `open` or `closed` to start with |
| `icons`, `lines` | `true` or `false` |
| `items` | `search`, `reviews`, `tree`, `preview`, `settings`, `links`, `documents`, in the order you want. Settings and documents cannot be left out. |
| `title`, `links` | The title above the documents, and up to 12 links |

The published site takes over colors, sizes, icons and folders. It does not show the title or the links, as they may be internal. To change the sidebar of the site alone, put the same `sidebar` options into `.informer/preview.json`.

A document sets its own entry in its metadata. In the `index.md` of a folder, both apply to the folder:

```md
---
sidebar_label: Short name
icon: book
---
```

Icons: `book`, `branch`, `chart`, `check`, `copy`, `doc`, `edit`, `eye`, `help`, `info`, `link`, `mode`, `plus`, `review`, `search`, `settings`, `swatch`.

In CSS, a rule for `.panel-docs` can set any variable for the sidebar alone:

```css
.panel-docs { --panel: #16213a; --text-2: #c5cee0; --row: 36px; --indent: 8px; --tree-line: 0px; }
```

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

### Your own page

When options and CSS are not enough, write the HTML yourself. `.informer/preview.html` is used for every page and `.informer/preview-home.html` for the start page only. **Settings**, **Preview** has both, and a button that fills in the built-in page to start from.

```html title=".informer/preview-home.html"
<header class="bar bar-full">{{logo}} {{links}} {{search}} {{mode}}</header>
<main class="landing">
  <h1>{{name}}</h1>
  <p>{{description}}</p>
  <a class="btn primary" href="/docs/guides/writing">Get started</a>
  {{documents}}
</main>
{{footer}}
```

| Part | Stands for |
| --- | --- |
| `{{content}}` | The document. Needed in `preview.html`. |
| `{{documents}}`, `{{outline}}`, `{{versions}}` | The list of documents, the headings of this one, the menu of versions |
| `{{logo}}`, `{{links}}`, `{{search}}`, `{{banner}}`, `{{footer}}` | What the options above say |
| `{{menu}}`, `{{mode}}`, `{{copy}}`, `{{edit}}` | Buttons: documents on a phone, light and dark, copy as Markdown, edit |
| `{{updated}}`, `{{pager}}`, `{{notice}}` | Date, next and previous, notes about old versions and previews |
| `{{phone-search}}`, `{{phone-links}}` | The search and the links again, only on narrow screens |
| `{{name}}`, `{{title}}`, `{{description}}`, `{{version}}`, `{{home}}` | Plain text. Inside a tag, as in `href="{{home}}"`, only `{{home}}` and `{{name}}` work. |

- The menu button opens the element with the classes `dock has-docs`. Keep them on what holds the list of documents.
- A part without a value, or switched off in the options, leaves nothing behind.
- Scripts, `style` attributes, inline styles and embedded pages are taken out. Put styles into `.informer/preview.css`.
- Every page tells CSS which one it is: `[data-page="guides/writing.md"] .panel-outline { display: none; }`, and `[data-home]` for the start page.
- The page fills the window and its parts scroll. For a page that scrolls as a whole, use `body, #app { height: auto; }`.
