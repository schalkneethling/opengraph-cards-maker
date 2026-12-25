import type { Visualizer } from "@schalkneethling/opengraph-cards-maker";

/** What papercraft reads from the `visual` field of a card. */
export interface PapercraftVisual {
  /** Path to a local JavaScript module. Scenes are code, so remote files are refused. */
  scene?: string;
}

export interface PapercraftOptions {
  /** Lighting passes for each scene. More passes give smoother shadows. Defaults to 64. */
  samples?: number;
  /** Where rendered scenes are kept between builds. Set to `false` to turn it off. */
  cacheDir?: string | false;
  /** Draws the cards that have no scene. Defaults to `plain()`. */
  fallback?: Visualizer;
}

export default function papercraft(options?: PapercraftOptions): Visualizer;
