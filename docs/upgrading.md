# Upgrading

## From 0.4 to 0.5

**Install Playwright yourself.** It is now a peer dependency, so the generator uses the same copy
as the rest of your project. Run `pnpm add -D playwright`, or give it the version of
`@playwright/test` if you have that. A script that installs Chromium through the generator's own
copy of Playwright is no longer needed. `pnpm exec playwright install chromium` is enough.

**Look at your cards again.** Cards that use the default template change:

- The text is set in a copy of Inter that ships with the package. Use [`font`](data-model.md#font)
  to choose another.
- The title and description use the whole height of the card. Set
  [`verticalAlign`](data-model.md#vertical-alignment) to `"start"` to keep them together at the top,
  as before.
- The title, the description, and the text above the title are larger. `fontSizes` can set the old
  sizes: `{ "eyebrow": "1rem", "title": "3.815rem", "description": "1.563rem" }`.
- A long title gets smaller to fit, so `fontSizes.title` is now the largest size and not a fixed
  one.

Custom templates and visualizers keep their look.

**Update the visualizers too.** Version 0.5 of the poster and papercraft packages needs version 0.5
of this one.
