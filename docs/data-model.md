# Data Model

`generateOpenGraphCards()` accepts global options and a `cards` array.

```js
await generateOpenGraphCards({
  outputDir: path.resolve("public/og"),
  cleanOutputDir: true,
  width: 1200,
  height: 630,
  cards: [
    {
      id: "my-post",
      title: "Building Open Graph cards at build time",
      description: "A practical note on generating social cards for static sites.",
    },
  ],
});
```

## Global Options

- `outputDir`: Directory where cards are written when a card does not define `outputPath`.
- `cleanOutputDir`: Replace everything in `outputDir` with the new cards. The old files are
  removed only after every card is ready, so they stay in place if a card fails.
- `width`: Image width. Defaults to `1200`.
- `height`: Image height. Defaults to `630`.
- `brandSrc`: Optional default logo path, HTTPS URL, or data URL.
- `accentBar`: Show the bar along the top of the default template. Defaults to `true`.
- `font`: Optional [font](#font) for the default template. Defaults to Inter.
- `fontSizes`: Optional default font-size overrides for the default template.
- `safeZone`: Optional [safe zone](#safe-zone) for the default template.
- `theme`: Optional colors for the default template.
- `templates`: Optional map of template render functions.
- `createCard`: Optional function for adapting input objects before rendering.
- `visualizer`: Optional [visualizer](visualizers.md) that decides what the cards look like.
  Defaults to the plain one.
- `verticalAlign`: Optional [vertical alignment](#vertical-alignment) for the default template.
- `allowHttpImages`: Allow `http://` image URLs. Defaults to `false`.

## Card Fields

### Required

- `id`: Stable ID used as the filename, for example `my-post.png`.
- `title`: Main card title.
- `description`: Short supporting copy.

### Optional

- `accentBar`: Optional card-level setting for the bar along the top. Use `false` to remove it, for
  example when a background uses the top edge. The `accent` color of a status label stays.
- `badge`: Small callout shown on the right side of the summary row.
- `brand.src`: Optional logo path, HTTPS URL, or data URL.
- `background.src`: Optional background image path, HTTPS URL, or data URL.
- `contentAlign`: Optional content alignment for cards with a background image.
  Accepts `"full-width"`, `"align-start"`, or `"align-end"`. Defaults to
  `"full-width"`.
- `eyebrow`: Text shown above the title when no logo is used.
- `filename`: Optional filename override.
- `fontSizes`: Optional card-level font-size overrides for the default template.
- `meta`: Optional list of small metadata chips.
- `outputPath`: Optional absolute or config-relative output path.
- `safeZone`: Optional card-level [safe zone](#safe-zone).
- `status`: Optional status box.
- `support`: Optional list of compact support cells.
- `template`: Optional key for `templates`.
- `theme`: Optional card-level color overrides.
- `verticalAlign`: Optional card-level [vertical alignment](#vertical-alignment).
- `visual`: Optional settings for the [visualizer](visualizers.md) in use.

## Images

Local images for `brand.src`, `brandSrc`, `background.src`, `status.icon`, and the `icon` of a
support item can be AVIF, JPEG, PNG, SVG, or WebP files. The generator recognizes them by their
file extension.

## Theme

```json
{
  "background": "#ffffff",
  "foreground": "#111827",
  "muted": "#4b5563",
  "accent": "#2563eb",
  "accentBackground": "#eff6ff",
  "border": "#d1d5db"
}
```

Themes are intentionally visual, not semantic. Projects can map their own
statuses or categories to these colors before passing cards to the generator.

## Font

The default template draws its text with a copy of Inter that ships with the package, so a card
looks the same on your computer and in CI. It covers Latin, Vietnamese, Greek, and Cyrillic. Text
in other scripts falls back to a font of the machine that builds the card.

To use your own font, name it and list its files:

```json
{
  "font": {
    "family": "Acme Sans",
    "files": [{ "src": "./fonts/acme-sans.woff2", "weight": "100 900" }]
  }
}
```

- `src`: The path of a WOFF2, WOFF, TTF, or OTF file. Paths resolve like image paths.
- `weight`: One weight, or the range of a variable font. Defaults to `400`.
- `style`: `"normal"` or `"italic"`. Defaults to `"normal"`.

The template uses weights from 400 to 760. For a font without a variable version, add at least a
regular and a bold file.

## Font Sizes

Use `fontSizes` when the default typography is too large or too small for a
specific content mix. Global values apply to every card; card-level values
override the global defaults for that card.

```json
{
  "fontSizes": {
    "title": 56,
    "description": "1.5rem",
    "statusDetail": "0.875rem"
  }
}
```

Supported keys are:

- `eyebrow`
- `title`
- `description`
- `statusLabel`
- `statusDetail`
- `badge`
- `meta`
- `supportName`
- `supportDetail`

The title size is the largest size that the title may have. The default template makes a title
smaller, down to 32 pixels, when it needs more than three lines or when the rest of the card needs
the space. If that is not enough, the description gives up its second line. A card can still hold
too much, so check cards with a very long title or many parts in the preview.

Numeric values are rendered as pixels. CSS length strings using `px`, `rem`,
`em`, or `%` are also accepted.

## Vertical Alignment

Use `verticalAlign` for all cards or for one card, to choose where the content goes in the free
height of the card:

- `"space-between"` puts the title at the top and the description at the bottom. This is the
  default. A card with only a title centers it.
- `"start"`, `"center"`, and `"end"` keep the title and the description together at the top, in
  the middle, or at the bottom.

A status, badge, or support row always stays at the bottom of the card, below the content.

## Safe Zone

The default template keeps `4rem` free above and below the content, and `4.75rem` on both sides.
Set `safeZone` for all cards or for one card, for example to clear the frame of a background:

```json
{
  "safeZone": { "block": 96, "inline": "7rem" }
}
```

Numbers are pixels. `px` and `rem` lengths are also accepted. Some platforms draw a button or a
label over a corner of the card, so keep logos and other important details of a background away
from the corners.

## Background Content Alignment

When `background.src` is set, use `contentAlign` to keep text away from busy
parts of the image. Choose the side that has intentional negative space:

```json
{
  "background": {
    "src": "./background.png"
  },
  "contentAlign": "align-end"
}
```

- `"full-width"` keeps the default full-width layout.
- `"align-start"` constrains content to the left 60% of the card.
- `"align-end"` constrains content to the right 60% of the card.

Use `"align-start"` only when the left 60% of the image is clear enough for
text. Use `"align-end"` when the right 60% is clear. In both cases, keep
important image detail out of the selected 60% plus the card safe area.
Constrained background cards work best as a single content block. Add `badge`,
`status`, or `support` only when the title and description are short enough to
leave clear vertical space.

## Status

```json
{
  "label": "Published",
  "detail": "May 2026",
  "icon": "./icon.svg"
}
```

## Support

```json
{
  "name": "API",
  "detail": "Stable",
  "supported": true,
  "icon": "./api.svg"
}
```

Support items are generic. They can represent platforms, plans, product
features, package formats, or any compact comparison data.

## Content Helpers

For static sites that store metadata in frontmatter, use
`createCardsFromContentFiles()` to turn files into card objects:

```js
import path from "node:path";
import {
  createCardsFromContentFiles,
  generateOpenGraphCards,
} from "@schalkneethling/opengraph-cards-maker";

const cards = await createCardsFromContentFiles({
  contentDir: "src/content/posts",
  extensions: [".md", ".mdx"],
  eyebrow: "example.com",
  getMeta: ({ frontmatter }) => [
    { label: "Published", value: String(frontmatter.pubDate) },
    { label: "Topic", value: frontmatter.tags?.[0] },
  ],
});

await generateOpenGraphCards({
  outputDir: path.resolve("public/og/posts"),
  cleanOutputDir: true,
  cards,
});
```

The helper:

- Recursively reads files matching `extensions`.
- Uses the file path relative to `contentDir` as the card ID.
- Parses YAML frontmatter.
- Requires each generated card to have `title` and `description`, unless
  `ogCardText` provides a single card copy override.
- Maps frontmatter `background.src` to the generated card's background image.
- Copies frontmatter `visual`, the settings for the [visualizer](visualizers.md) in use.
- Adds skipped file details to `cards.skipped`.

Set `ogCardText` in frontmatter when the generated card should use copy that is
different from the page `title` and `description`:

```md
---
title: My page title
description: My page meta description
ogCardText: Custom card copy for sharing this page.
---
```

When `ogCardText` is a non-empty string, the helper uses it as the card's
visible text and ignores the frontmatter `title` and `description` for card
copy. Empty or non-string values fall back to the default `title` and
`description` behavior.

Set `background.src` in frontmatter when one page or post should use a specific
prepared background image:

```md
---
title: My page title
description: My page meta description
background:
  src: src/assets/open-graph/my-page.png
---
```

Relative image paths are resolved from the current working directory when you
call `generateOpenGraphCards()`, matching JavaScript API card data. JSON/CLI
configs resolve relative image paths from the config file's directory.

Customize the adapter for any frontmatter-bearing format:

```js
const cards = await createCardsFromContentFiles({
  contentDir: "src/content",
  extensions: [".md", ".mdx", ".svx"],
  createCard: ({ file, frontmatter }) => ({
    id: frontmatter.slug ?? path.basename(file, path.extname(file)),
    title: frontmatter.title,
    description: frontmatter.summary,
    badge: frontmatter.section,
  }),
});
```

`createCardsFromMarkdownFiles()` remains available as an alias for projects that
prefer the older helper name.
