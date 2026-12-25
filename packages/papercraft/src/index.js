// A visualizer for opengraph-cards-maker that photographs small paper models.
import path from "node:path";
import { plain } from "@schalkneethling/opengraph-cards-maker";
import { renderSceneFile } from "./scene.js";

const defaultSamples = 64;
const defaultCacheDir = "node_modules/.cache/opengraph-cards-papercraft";

function resolveCacheDir(cacheDir, baseDir) {
  if (cacheDir === false) {
    return null;
  }

  // The default belongs to the project that runs the build, wherever its config file is.
  return cacheDir ? path.resolve(baseDir, cacheDir) : path.resolve(defaultCacheDir);
}

export default function papercraft({
  samples = defaultSamples,
  cacheDir,
  fallback = plain(),
} = {}) {
  if (!Number.isInteger(samples) || samples < 1) {
    throw new Error(`Papercraft samples must be a whole number above zero: ${samples}`);
  }

  return {
    name: "papercraft",
    async render(context) {
      const { card, size, deviceScaleFactor, baseDir, browser } = context;
      const scene = card.visual?.scene;

      if (scene === undefined) {
        return fallback.render(context);
      }

      return renderSceneFile({
        scene,
        size,
        deviceScaleFactor,
        samples,
        baseDir,
        cacheDir: resolveCacheDir(cacheDir, baseDir),
        browser,
      });
    },
  };
}
