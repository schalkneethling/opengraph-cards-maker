# Open Graph Cards Maker

Generate unique custom Open Graph cards for each page of your website.

This package generates static `1200x630` PNG cards at build time with
[Playwright](https://playwright.dev/). It is framework-agnostic: pass card data
from 11ty, Astro, or any other static site generator, and write the images to
your public output directory.

Start with the framework guide for your site, then use the data model reference
when you need to customize card fields, output paths, or themes.

> No guide for your framework? Either open an issue or contribute a guide.

## Install

```bash
pnpm add -D @schalkneethling/opengraph-cards-maker playwright
```

[Playwright](https://playwright.dev/) is a peer dependency, so the generator uses the same copy
as the rest of your project. If you already use `@playwright/test`, install the same version of
`playwright`, for example `playwright@1.65.1`. Each Playwright version works only with its own
build of Chromium.

If you come from an earlier version, read [Upgrading](docs/upgrading.md).

Playwright also needs a browser available in your environment:

```bash
pnpm exec playwright install chromium
```

The package renders HTML/CSS to PNG with Playwright, so Chromium must be
installed explicitly anywhere cards are generated, including CI and hosting
builds. Keep that setup as an explicit CI step instead of relying on hidden
install hooks during `generateOpenGraphCards()`.

For a quick reminder in any project:

```bash
og-cards install-browsers
og-cards install-browsers --ci
```

## JavaScript API

```js
import { generateOpenGraphCards } from "@schalkneethling/opengraph-cards-maker";

await generateOpenGraphCards({
  outputDir: "public/og",
  fontSizes: {
    title: 56,
    description: "1.5rem",
  },
  cards: [
    {
      id: "hello-world",
      eyebrow: "example.com",
      title: "Hello world",
      description: "A short summary that appears on the generated card.",
      fontSizes: {
        statusDetail: "0.875rem",
      },
      badge: "Blog",
      status: {
        label: "Published",
        detail: "May 2026",
      },
    },
  ],
});
```

This writes `public/og/hello-world.png`.

Use `fontSizes` globally or on individual cards when the default typography
does not fit the generated layout. Numeric values like `56` are rendered as
pixels; CSS length strings such as `"1.25rem"`, `"42px"`, `"1em"`, and `"90%"`
are also accepted.

In constrained CI environments, pass Playwright launch options through
`launchOptions`:

```js
await generateOpenGraphCards({
  outputDir: "public/og",
  launchOptions: {
    args: ["--no-sandbox"],
  },
  cards,
});
```

You can also build cards directly from files with YAML frontmatter:

```js
import path from "node:path";
import {
  createCardsFromContentFiles,
  generateOpenGraphCards,
} from "@schalkneethling/opengraph-cards-maker";

const outputDir = path.resolve("public/og/posts");

const cards = await createCardsFromContentFiles({
  contentDir: "src/content/posts",
  extensions: [".md", ".mdx"],
  eyebrow: "example.com",
  getMeta: ({ frontmatter }) => [{ label: "Published", value: String(frontmatter.pubDate) }],
});

await generateOpenGraphCards({
  outputDir,
  cleanOutputDir: true,
  cards,
});
```

To use card copy that differs from a page's `title` and `description`, set
`ogCardText` in frontmatter:

```md
---
title: My page title
description: My page meta description
ogCardText: Custom card copy for sharing this page.
---
```

When `ogCardText` is a non-empty string, the generated card renders that text
and ignores the frontmatter `title` and `description` for visible card copy.

Per-page frontmatter can also override card fields such as the background image.
See the [data model reference](docs/data-model.md#from-content-files) for the
supported frontmatter fields and path behavior.

For cards based on a prepared background image, pass `background.src`:

```js
await generateOpenGraphCards({
  outputDir: "public/og/posts",
  cards: [
    {
      id: "my-post",
      eyebrow: "example.com",
      title: "Building Open Graph cards at build time",
      description: "A practical note on generating social cards for static sites.",
      background: {
        src: "src/assets/open-graph/post-card-template.png",
      },
      meta: [
        { label: "Published", value: "2026-05-18" },
        { label: "Topic", value: "tooling" },
      ],
    },
  ],
});
```

## CLI

```bash
og-cards ./cards.config.json
```

The config file uses the same option shape as the JavaScript API:

```json
{
  "outputDir": "./public/og",
  "cleanOutputDir": true,
  "cards": [
    {
      "id": "hello-world",
      "eyebrow": "example.com",
      "title": "Hello world",
      "description": "A short summary that appears on the generated card."
    }
  ]
}
```

See `examples/cli/cards.config.json` for a broader sample gallery that covers
themes, metadata, status blocks, support rows, custom output filenames and
paths, plus bundled background and icon assets. Background examples also show
`contentAlign`, which constrains content to the left or right 60% of the card so
images can reserve a clean safe area for text on the least busy side.

Preview a config in the browser without writing PNG files:

```bash
og-cards preview ./cards.config.json
```

The preview command starts a local Vite server, renders cards with the same
template path used for generation, and shows a selector for multi-card configs.
Edit the config in your editor and refresh the browser to inspect changes.

## Visualizers

A visualizer decides what a card looks like. The package ships with a plain one,
which is the default, and you can plug in your own:

```js
import poster from "@schalkneethling/opengraph-cards-poster";

await generateOpenGraphCards({ cards, visualizer: poster({ accent: "#0a7d5a" }) });
```

A visualizer can build HTML, call a model, or return a finished image. See
[Visualizers](docs/visualizers.md). This feature is experimental.

Two are ready to install. [Poster](packages/poster/README.md) sets the title as large as the
card allows:

![Poster card with the title Shared First in very large black type on cream, and a pattern of orange dots on the right.](https://raw.githubusercontent.com/schalkneethling/opengraph-cards-maker/main/.github/assets/shared-first-poster.png)

[Papercraft](packages/papercraft/README.md) draws a card as a small paper model that explains
the idea of the page:

![Papercraft scene titled Shared First, in which one strip of paper runs through three framed boxes.](https://raw.githubusercontent.com/schalkneethling/opengraph-cards-maker/main/.github/assets/shared-first.png)

Each is a separate package, so you install only what your own cards use.

## Custom Templates

The default template is intentionally generic for the beta. For project-specific
layouts, pass a `templates` map or a `createCard` adapter in JavaScript.

## Framework Guides

- [Astro](docs/astro.md)
- [11ty](docs/11ty.md)

## CI and Hosting

Install Chromium as part of your build setup before running the generator.
Do not rely on package lifecycle scripts to download browsers during install.
A small project script keeps local, CI, and hosting setup consistent:

```json
{
  "scripts": {
    "setup:playwright": "playwright install chromium",
    "setup:playwright:ci": "playwright install --with-deps chromium",
    "build": "pnpm run generate:og && astro build",
    "generate:og": "node scripts/generate-og-cards.mjs"
  }
}
```

### GitHub Actions

Cache Playwright's browser directory, install dependencies with scripts
disabled, then install Chromium explicitly. Pin actions to a commit SHA if your
project requires stronger supply-chain controls.

```yaml
name: Build

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  build:
    timeout-minutes: 15
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Set up pnpm
        uses: pnpm/action-setup@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: pnpm

      - name: Install dependencies
        run: pnpm install --frozen-lockfile --ignore-scripts

      - name: Cache Playwright browsers
        uses: actions/cache@v4
        with:
          path: ~/.cache/ms-playwright
          key: playwright-${{ runner.os }}-${{ hashFiles('pnpm-lock.yaml') }}

      - name: Install Playwright Chromium
        run: pnpm run setup:playwright:ci

      - name: Build
        run: pnpm run build
```

### Netlify

Set `PLAYWRIGHT_BROWSERS_PATH=0` so Netlify stores the browser with the project
dependencies it caches, then run the explicit setup script before the build:

```toml
[build]
command = "pnpm run setup:playwright && pnpm run build"
publish = "dist"

[build.environment]
PLAYWRIGHT_BROWSERS_PATH = "0"
```

### Vercel and Other CI

Use the same pattern: run the setup script before your framework build command.
Set `PLAYWRIGHT_BROWSERS_PATH=0` when browser downloads should live with
project dependencies:

```bash
pnpm run setup:playwright && pnpm run build
```

## General Documentation

- [Data model](docs/data-model.md)
- [Upgrading](docs/upgrading.md)
- [Visualizers](docs/visualizers.md)
- [Troubleshooting](docs/troubleshooting.md)

## Publishing

Releases are published from GitHub Actions with npm trusted publishing, so no npm token
is stored in GitHub. Enable 2FA on npm and GitHub, and remove any legacy npm tokens from
GitHub Actions secrets.

npm accepts a trusted publisher only for a package that already exists.
[Fledgling](https://github.com/dmno-dev/fledgling) handles this for a new package: it
publishes an empty `0.0.0` placeholder, then adds this repository as the trusted
publisher. It reads the workflow and the environment from the `fledgling` block in
`package.json`, and needs npm 11.15.0 or newer. Review the plan first, then apply it:

```bash
npm login
pnpm exec fledgling add <package-name> --dry-run
pnpm exec fledgling add <package-name> --yes
npm trust list <package-name>
```

Do this no more than two days before the release, because a new trusted publisher expires
if it has not published by then. The first real version must be a stable one, so that it
replaces the placeholder as `latest`.

After that first release, remove the placeholder:

```bash
npm unpublish <package-name>@0.0.0
```

The placeholder does not say which Node.js versions it supports. npm can therefore choose
it over the real version when someone's Node.js is outside the supported range.
Deprecating it does not prevent this. npm allows this removal without further conditions
only within 72 hours of publishing.

One release publishes `opengraph-cards-maker`, `opengraph-cards-papercraft`, and
`opengraph-cards-poster`. Give all three `package.json` files the version of the release.
If one package fails to publish, run the failed job again. It skips a version that is
already on npm.

Validate the packages locally before drafting a release:

```bash
pnpm run package:check
```

Create a GitHub release from a version tag to trigger the publish workflow.
