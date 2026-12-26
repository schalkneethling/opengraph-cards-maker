import { escapeHTML } from "@schalkneethling/opengraph-cards-maker";
import { getFontFaces } from "./fonts.js";

// The design is drawn for this size. Everything in rem grows and shrinks with the card.
const designSize = { width: 1200, height: 630 };
const designRootSize = 16;

export function getRootSize({ width, height }) {
  return designRootSize * Math.min(width / designSize.width, height / designSize.height);
}

// Letters in these scripts leave room above and below. Others, such as Arabic and Japanese,
// fill the line, and tight spacing would make them touch.
const tightTitle =
  /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Common}\p{Script=Inherited}]+$/u;

function createFooter({ description, site }) {
  if (!description && !site) {
    return "";
  }

  return `<footer>
      ${description ? `<p class="description" dir="auto">${escapeHTML(description)}</p>` : ""}
      ${site ? `<p class="site" dir="auto">${escapeHTML(site)}</p>` : ""}
    </footer>`;
}

export function createPosterDocument({ text, size, settings, titleSize }) {
  const title = escapeHTML(text.title);

  return `<!doctype html>
<html lang="${escapeHTML(settings.lang)}">
  <head>
    <meta charset="utf-8">
    <title>${title}</title>
    <style>
      ${getFontFaces()}

      @property --accent {
        syntax: "<color>";
        inherits: true;
        initial-value: transparent;
      }

      @property --ink {
        syntax: "<color>";
        inherits: true;
        initial-value: black;
      }

      @property --paper {
        syntax: "<color>";
        inherits: true;
        initial-value: white;
      }

      @property --title-size {
        syntax: "<length>";
        inherits: true;
        initial-value: 1px;
      }

      :root {
        --accent: ${settings.accent};
        --ink: ${settings.ink};
        --paper: ${settings.paper};
        --font-family: ${settings.fontFamily};
        --title-size: ${titleSize}px;

        font-size: ${getRootSize(size)}px;
      }

      * {
        box-sizing: border-box;
        margin: 0;
      }

      body {
        background-color: var(--paper);
        block-size: ${size.height}px;
        color: var(--ink);
        display: grid;
        font: 500 1.375rem / 1.35 var(--font-family);
        grid-template-rows: minmax(0, 1fr) auto;
        inline-size: ${size.width}px;
        overflow: hidden;
        padding: 2.5rem 3rem;
        position: relative;
      }

      /* Halftone dots that fade in towards the end of the card. */
      body::before {
        background: radial-gradient(circle, var(--accent) 0.3125rem, transparent 0.35rem) 0 0 /
          0.875rem 0.875rem;
        content: "";
        inset-block: 0;
        inset-inline: 50% 0;
        mask: linear-gradient(115deg, transparent 32%, black 80%);
        position: absolute;
      }

      .title-area,
      footer {
        min-inline-size: 0;
        position: relative;
      }

      h1 {
        font-size: var(--title-size);
        font-weight: 900;
        line-height: 1.25;
        text-wrap: balance;
      }

      h1.tight {
        letter-spacing: -0.045em;
        line-height: 0.96;
        /* Room for the parts of letters that hang below the last line, as in g and y. */
        padding-block-end: 0.12em;
      }

      footer {
        align-items: end;
        border-block-start: 0.3125rem solid;
        display: flex;
        gap: 3rem;
        justify-content: space-between;
        padding-block-start: 1rem;
      }

      .description {
        display: -webkit-box;
        max-inline-size: 48%;
        overflow: hidden;
        overflow-wrap: anywhere;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 3;
      }

      .site {
        background-color: var(--ink);
        color: var(--paper);
        margin-inline-start: auto;
        max-inline-size: 45%;
        overflow: hidden;
        padding: 0.5rem 0.875rem;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    </style>
  </head>
  <body>
    <div class="title-area"><h1${tightTitle.test(text.title) ? ' class="tight"' : ""} dir="auto">${title}</h1></div>
    ${createFooter(text)}
  </body>
</html>`;
}
