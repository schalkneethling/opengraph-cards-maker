import type { Visualizer } from "@schalkneethling/opengraph-cards-maker";

export interface PosterOptions {
  /** The color of the dots. Any CSS color. Defaults to `#ff4b1f`. */
  accent?: string;
  /** The color of the text and the rule. Any CSS color. Defaults to `#11110f`. */
  ink?: string;
  /** The background color. Any CSS color. Defaults to `#efe9dc`. */
  paper?: string;
  /**
   * A CSS `font-family` list. Defaults to Inter, which is included. Other fonts must be
   * installed where the cards are made.
   */
  fontFamily?: string;
  /** The language of the cards, as a BCP 47 tag. Defaults to `en`. */
  lang?: string;
}

export default function poster(options?: PosterOptions): Visualizer;
