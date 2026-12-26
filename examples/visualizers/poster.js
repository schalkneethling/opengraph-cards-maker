// An example visualizer: a typographic poster made with HTML and CSS. It is kept small, to
// show the contract. To use a poster on a site, install @schalkneethling/opengraph-cards-poster.

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"]/g, (character) => `&#${character.codePointAt(0)};`);
}

// Large type that still fits: bounded by the longest word and by the number of words.
function getTitleSize(words, size) {
  const longestWord = Math.max(...words.map((word) => word.length));
  const widthPerCharacter = 0.62;
  const lineHeight = 0.86;

  return Math.min(
    size.height * 0.45,
    (size.width * 0.9) / (longestWord * widthPerCharacter),
    (size.height * 0.7) / (words.length * lineHeight),
  );
}

export default function poster({
  accent = "#ff4b1f",
  ink = "#11110f",
  paper = "#efe9dc",
  fontFamily = "system-ui, sans-serif",
} = {}) {
  return {
    name: "poster",
    render({ card, size }) {
      const title = String(card.cardText ?? card.title);
      const description = card.cardText ? "" : card.description;
      const words = title.split(/\s+/);

      return {
        alt: `Poster with the title ${title}.`,
        html: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <style>
      * {
        box-sizing: border-box;
        margin: 0;
      }

      body {
        block-size: ${size.height}px;
        inline-size: ${size.width}px;
        background-color: ${paper};
        color: ${ink};
        display: grid;
        font: 500 22px / 1.35 ${fontFamily};
        grid-template-rows: 1fr auto;
        overflow: hidden;
        padding: 40px 48px;
        position: relative;
      }

      body::before {
        background: radial-gradient(circle, ${accent} 5px, transparent 5.6px) 0 0 / 14px 14px;
        content: "";
        inset-block: 0;
        inset-inline: 50% 0;
        mask: linear-gradient(115deg, transparent 32%, black 80%);
        position: absolute;
      }

      h1,
      footer {
        position: relative;
      }

      h1 {
        font: 900 ${getTitleSize(words, size)}px / 0.86 ${fontFamily};
        letter-spacing: -0.045em;
      }

      h1 span {
        display: block;
      }

      footer {
        align-items: end;
        border-block-start: 5px solid;
        display: flex;
        gap: 48px;
        justify-content: space-between;
        padding-block-start: 16px;
      }

      footer p:first-child {
        max-inline-size: 48%;
      }

      .site {
        background-color: ${ink};
        color: ${paper};
        flex: none;
        padding: 8px 14px;
      }
    </style>
  </head>
  <body>
    <h1>${words.map((word) => `<span>${escapeHTML(word)}</span>`).join(" ")}</h1>
    <footer>
      <p>${escapeHTML(description)}</p>
      ${card.eyebrow ? `<p class="site">${escapeHTML(card.eyebrow)}</p>` : ""}
    </footer>
  </body>
</html>`,
      };
    },
  };
}
