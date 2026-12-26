# Visualizers

A visualizer decides what a card looks like. The rest of the package collects the
cards, runs the visualizer, and writes the files. Cards use the plain visualizer
unless you choose another one.

Visualizers are experimental, and the contract may change in a minor release.

## Use a Visualizer

Two visualizers are ready to install:
[Poster](https://github.com/schalkneethling/opengraph-cards-maker/tree/main/packages/poster)
and [Papercraft](https://github.com/schalkneethling/opengraph-cards-maker/tree/main/packages/papercraft).
In JavaScript, pass the visualizer:

```js
import { generateOpenGraphCards } from "@schalkneethling/opengraph-cards-maker";
import poster from "@schalkneethling/opengraph-cards-poster";

await generateOpenGraphCards({
  outputDir: "public/og",
  visualizer: poster({ accent: "#0a7d5a" }),
  cards,
});
```

In a JSON config, name an installed package, or a local file such as
`./visualizers/headline.js`. Add options with a pair:

```json
{
  "visualizer": ["@schalkneethling/opengraph-cards-poster", { "accent": "#0a7d5a" }]
}
```

Local paths start at the folder of the config file, and packages are looked up from
there too. The preview command uses the same setting. Reload the preview page to see
edits to the visualizer file. For edits to files that it imports, restart the command.

A visualizer is code that runs during your build, so only use ones that you trust.
Only the options and the config file can choose one. Frontmatter cannot.

## Write a Visualizer

A visualizer module exports a function that takes options and returns an object with a
`name` and a `render()` function:

```js
import { escapeHTML } from "@schalkneethling/opengraph-cards-maker";

export default function headline({ color = "rebeccapurple" } = {}) {
  return {
    name: "headline",
    render({ card, size }) {
      return {
        html: `<!doctype html><h1 style="color: ${color}">${escapeHTML(card.title)}</h1>`,
        alt: `The title ${card.title} in large type.`,
      };
    },
  };
}
```

Escape card text before you put it in HTML. The package exports `escapeHTML()` for that.

`render()` can be asynchronous. It runs once for each card, in order, and receives:

| Name                | What it is                                                                  |
| ------------------- | --------------------------------------------------------------------------- |
| `card`              | The card as it was passed in, including fields that the core does not know. |
| `size`              | The `width` and `height` of the card in CSS pixels.                         |
| `deviceScaleFactor` | How many image pixels to make for each CSS pixel.                           |
| `baseDir`           | The folder that relative paths in the card start from.                      |
| `browser()`         | Opens the shared Chromium. Close the pages that you open, not the browser.  |

Return exactly one of these:

- `html`: A complete document. The core opens it in Chromium and photographs it.
- `image`: Finished PNG bytes, which are written as they are, so the file name must end in
  `.png`. Chromium is never opened
  unless you call `browser()`.

You can also return `alt`. It is part of the result of `generateOpenGraphCards()`, for use
in `og:image:alt`.

Put settings that only make sense for one visualizer in the `visual` field of a card. The
core passes it along without reading it. `createCardsFromContentFiles()` copies `visual` from
frontmatter.

[`examples/visualizers/poster.js`](../examples/visualizers/poster.js) is a complete example.
The poster package grew out of it, and measures the title in Chromium before it returns HTML.
Papercraft returns images and keeps them between builds.

## Publish a Visualizer

Any package with a default export like the one above works. If its `package.json` uses
export conditions, include `default`, because an `import` condition alone cannot be found
from a JSON config. If it also has a `require` condition, a JSON config loads that entry,
so the entry must export the same function.

## The Plain Visualizer

`theme`, `fontSizes`, `templates`, `createCard`, and the brand options belong to the plain
visualizer. You can keep passing them to `generateOpenGraphCards()`, or pass them to
`plain()` directly. Other visualizers do not use them.

The plain visualizer does not use `baseDir`. When you call it from code, it resolves
relative image paths from the current folder.

## Visualizers That Call a Model

The core does not save generated artwork yet, so a visualizer that calls a paid model
calls it for every card in every build, and each time the preview page loads. Save the
results yourself for now.
