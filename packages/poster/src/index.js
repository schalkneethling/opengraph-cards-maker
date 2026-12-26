// A visualizer for opengraph-cards-maker that sets the title as a typographic poster.
import { createPosterDocument } from "./document.js";
import { measurePoster } from "./measure.js";

const defaultOptions = {
  accent: "#ff4b1f",
  ink: "#11110f",
  paper: "#efe9dc",
  fontFamily: '"Inter", system-ui, sans-serif',
  lang: "en",
};

// The same rules as the plain visualizer, so a site can switch without changing its cards.
function getPosterText(card) {
  const title = String(card.cardText || (card.title ?? "")).trim();

  if (!title) {
    throw new Error(`Card "${card.id}" needs a title for its poster.`);
  }

  return {
    title,
    description: card.cardText ? "" : String(card.description ?? "").trim(),
    site: String(card.eyebrow ?? card.siteName ?? "").trim(),
  };
}

export default function poster(options = {}) {
  const settings = { ...defaultOptions, ...options };

  return {
    name: "poster",
    async render({ card, size, deviceScaleFactor, browser }) {
      const text = getPosterText(card);
      const titleSize = await measurePoster({
        text,
        size,
        settings,
        deviceScaleFactor,
        browser: await browser(),
      });

      if (titleSize === null) {
        throw new Error(
          `The title of card "${card.id}" is too long for a poster. Set a shorter cardText.`,
        );
      }

      return {
        alt: `Poster with the title ${text.title}.`,
        html: createPosterDocument({ text, size, settings, titleSize }),
      };
    },
  };
}
