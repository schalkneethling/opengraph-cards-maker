# Papercraft for OpenGraph Cards Maker

A [visualizer](https://github.com/schalkneethling/opengraph-cards-maker/blob/main/docs/visualizers.md)
that draws a card as a small paper model. You build the model in code, and the Chromium
that renders your other cards photographs it. Use it when a picture can explain the idea
of a page better than its title and description can.

![Papercraft scene titled Shared First, in which one strip of paper runs through three framed boxes.](https://raw.githubusercontent.com/schalkneethling/opengraph-cards-maker/main/.github/assets/shared-first.png)

This package is experimental, like the visualizers it builds on.

## Set Up

```bash
pnpm add -D @schalkneethling/opengraph-cards-maker playwright @schalkneethling/opengraph-cards-papercraft
```

Point a card at a scene file with `visual.scene`:

```js
import { generateOpenGraphCards } from "@schalkneethling/opengraph-cards-maker";
import papercraft from "@schalkneethling/opengraph-cards-papercraft";

await generateOpenGraphCards({
  outputDir: "public/og",
  visualizer: papercraft(),
  cards: [
    { id: "shared-first", title: "Shared First", visual: { scene: "scenes/shared-first.js" } },
    { id: "about", title: "About", description: "This card has no scene." },
  ],
});
```

Or in a JSON config:

```json
{
  "visualizer": "@schalkneethling/opengraph-cards-papercraft",
  "cards": [
    {
      "id": "shared-first",
      "title": "Shared First",
      "visual": { "scene": "./scenes/shared-first.js" }
    }
  ]
}
```

In frontmatter, set `visual.scene`. Relative paths start at the folder of a JSON config, or
at `baseDir` when you call the generator from code. That is the current folder by default.

A scene draws its own title, so the other card fields do not change the picture.

## Options

- `samples`: Lighting passes for each scene. Defaults to `64`.
- `cacheDir`: Where rendered scenes are kept between builds, or `false` for no cache.
  Defaults to `node_modules/.cache/opengraph-cards-papercraft`.
- `fallback`: The visualizer that draws cards without a scene. Defaults to `plain()`.

Pass your theme and other settings for the plain look to the fallback, because
papercraft does not see them:

```js
import { plain } from "@schalkneethling/opengraph-cards-maker";

papercraft({ fallback: plain({ theme: { accent: "#0a7d5a" } }) });
```

## Write a Scene

```js
export const alt = "The word Hello cut from cream paper, above a slip that reads a, b.";

export default function hello({ kit }) {
  kit.backdrop(kit.palette.blue);
  kit.headline([{ text: "Hello", layer: kit.palette.red }]);
  kit.label([{ text: "a", bold: true }, { text: "b" }], { x: 0, y: -1 });
}
```

One unit is 100 pixels on a 1200 pixel wide card. The origin is the center of the
card, `y` points up, and `z` points at the camera. The whole card is therefore about
12 units wide and 6.3 units high.

`alt` is returned with the result of `generateOpenGraphCards()`. Use it for
`og:image:alt`, because the picture carries meaning that the title does not.

| Helper                                        | What it makes                                                                                  |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `backdrop(color)`                             | The desk surface.                                                                              |
| `headline(words, options)`                    | Paper letters on a colored backing layer, sized to fit. Each word is `{ text, color, layer }`. |
| `label(lines, position)`                      | A caption slip sized to its text. Each line is `{ text, bold }`.                               |
| `print(lines, options)`                       | Text printed on a surface of your own.                                                         |
| `cut(shape, { thickness, grow })`             | Flat paper with any outline.                                                                   |
| `rectangle`, `circle`, `polygon`              | Outlines for `cut()`.                                                                          |
| `sheet(width, height, { lift })`              | A sheet that can curl.                                                                         |
| `ribbon(points, width)`                       | A strip that follows `[x, z]` points, for rolls, arches, and folds.                            |
| `frame(width, height, { profile })`           | A folded frame with mitered corners.                                                           |
| `add(geometry, color, { x, y, z, rotation })` | Puts a geometry on the desk as paper.                                                          |
| `palette`, `random()`                         | The house colors, and a repeatable source of small variations.                                 |

`kit.THREE` and `kit.scene` are available when the helpers are not enough.
[`examples/shared-first.js`](examples/shared-first.js) is a complete
scene.

## Render Time and Cache

Each scene is the average of 64 lighting passes. That took about 45 seconds on a
four-core machine without a GPU. Set `samples` to a lower number, such as `12`, for
faster drafts.

Rendered scenes are kept in `node_modules/.cache/opengraph-cards-papercraft` and are
rendered again only when the scene, its size, the number of passes, or the renderer
changes. The preview command and the build share them. To avoid rendering in CI, set `cacheDir` to a folder that you commit.
Set it to `false` to turn the cache off.

Different graphics hardware can produce very small differences in the picture.
Committing the cache also avoids that.

## Security

A scene is JavaScript that runs in Chromium during your build, so only use scene
files that you trust. Scenes must be local files. Requests for other files or the
network are refused, and so are WebSocket connections. This is a guard against
mistakes, not a sandbox for untrusted code.

## Work with an Agent

The package includes an agent skill in `skills/og-scene-director`. It reads a post,
proposes three metaphors, and builds the one you choose. Copy or link the folder
into your agent's skills directory. The package itself never calls an AI service.
