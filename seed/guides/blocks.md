---
description: Callouts, tabs, steps, cards, code, diagrams and math. Use Insert in the editor, or type them.
sidebar_position: 2
---
# Content blocks

The syntax follows GitHub, Docusaurus, VitePress and GitBook, so documents from those tools mostly work as they are.

## Callouts

> [!TIP]
> Start a quote with `[!NOTE]`, `[!TIP]`, `[!WARNING]` or `[!DANGER]`.

:::warning[Check the version first]
Three colons work too, with a title in brackets.
:::

## Tabs

{% tabs %}
{% tab title="npm" %}
```sh
npm install
```
{% endtab %}
{% tab title="Docker" %}
```sh
docker compose up -d --build
```
{% endtab %}
{% endtabs %}

## Steps

{% stepper %}
{% step %}
### Write

Save to a branch.
{% endstep %}
{% step %}
### Review

Someone reads the change and merges it.
{% endstep %}
{% endstepper %}

## Code

Add a title and mark lines after the language: `js title="limits.js" {2}`.

```js title="limits.js" {2}
const requests = 100
const perMinute = 60
```

## Diagrams

```mermaid
flowchart LR
  Agent --> Branch --> Review --> main
```

## Math

Inline $e^{i\pi} + 1 = 0$, or on its own line:

$$
\sum_{n=1}^{\infty} \frac{1}{n^2} = \frac{\pi^2}{6}
$$

## Expandable sections and cards

:::details[Why are these plain text?]
Differences stay readable in reviews, and agents can write them.
:::

:::cards
- [Write and review](writing.md) Branches, reviews and merging
- [Publish](publish.md) Give your documents a public address
:::

## Page metadata

Put it between `---` lines at the very top.

| Name | Use |
| --- | --- |
| `title` | Replaces the first heading as the name of the page |
| `description` | Shown under the title, to search engines and to agents |
| `sidebar_position` | A number. Lower comes first |
| `draft: true` | Hides the page from the published site |
