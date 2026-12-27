# Poster for OpenGraph Cards Maker

A [visualizer](https://github.com/schalkneethling/opengraph-cards-maker/blob/main/docs/visualizers.md)
that sets the title of a card as a typographic poster. The title is drawn as large as the
card allows, over a field of halftone dots. It needs nothing from your cards that the plain
visualizer does not already use.

![Poster card with the title Shared First in very large black type on cream, and a pattern of orange dots on the right.](https://raw.githubusercontent.com/schalkneethling/opengraph-cards-maker/main/.github/assets/shared-first-poster.png)

This package is experimental, like the visualizers it builds on.

## Set Up

```bash
pnpm add -D @schalkneethling/opengraph-cards-maker playwright @schalkneethling/opengraph-cards-poster
```

Pass the poster as the visualizer:

```js
import { generateOpenGraphCards } from "@schalkneethling/opengraph-cards-maker";
import poster from "@schalkneethling/opengraph-cards-poster";

await generateOpenGraphCards({
  outputDir: "public/og",
  visualizer: poster({ accent: "#0a7d5a" }),
  cards: [
    {
      id: "shared-first",
      eyebrow: "example.com",
      title: "Shared First",
      description: "Write the styles every width shares once.",
    },
  ],
});
```

Or in a JSON config:

```json
{
  "visualizer": ["@schalkneethling/opengraph-cards-poster", { "accent": "#0a7d5a" }],
  "cards": [{ "id": "shared-first", "title": "Shared First" }]
}
```

## What It Draws

The poster shows `title`, `description`, and `eyebrow`, or `siteName` when there is no
`eyebrow`. As in the plain visualizer, `cardText` replaces the title and the description.
A card without a title is an error. Other fields, such as `meta` and `background`, are not
drawn.

The title is measured in Chromium, which finds the largest size that fits. Keep titles
short for the strongest poster. A title that would only fit at a size too small to read is an
error. Set a shorter `cardText` for that card, or `ogCardText` in frontmatter. A description
longer than three lines ends in an ellipsis.

## Options

| Option       | Default                          | What it sets                                         |
| ------------ | -------------------------------- | ---------------------------------------------------- |
| `accent`     | `#ff4b1f`                        | The color of the dots.                               |
| `ink`        | `#11110f`                        | The color of the text and the rule.                  |
| `paper`      | `#efe9dc`                        | The background color.                                |
| `fontFamily` | `"Inter", system-ui, sans-serif` | A CSS `font-family` list.                            |
| `lang`       | `en`                             | The language of the cards, as a BCP 47 language tag. |

Colors can be any CSS color, and one that Chromium does not understand is an error. The text
sits partly on the dots, so choose an `ink` that has enough contrast with both `paper` and
`accent`.

Inter is included, so the poster looks the same on your computer and in CI. It covers Latin,
Greek, Cyrillic, and Vietnamese. Other scripts, and other fonts that you name in
`fontFamily`, use the fonts that are installed where the cards are made.
