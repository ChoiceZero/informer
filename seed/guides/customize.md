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
