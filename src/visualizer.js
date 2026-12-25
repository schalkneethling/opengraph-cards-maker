// The contract between the core and a visualizer. The core passes a card in, and the
// visualizer alone decides what the picture looks like.
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function assertVisualizer(visualizer) {
  const isValid =
    typeof visualizer === "object" &&
    typeof visualizer?.name === "string" &&
    visualizer.name !== "" &&
    typeof visualizer.render === "function";

  if (!isValid) {
    throw new Error(
      "A visualizer must be an object with a name and a render function. If yours is a factory, call it first, as in visualizer: poster().",
    );
  }
}

export async function renderVisual(visualizer, context, outputPath) {
  const output = (await visualizer.render(context)) ?? {};
  const cardName = context.card.id ?? context.card.title;
  const hasHtml = typeof output.html === "string" && output.html !== "";
  const hasImage = output.image !== undefined;

  if (hasHtml === hasImage) {
    throw new Error(
      `Visualizer "${visualizer.name}" must return either html or image for card "${cardName}".`,
    );
  }

  if (hasImage) {
    const isPng =
      output.image instanceof Uint8Array &&
      pngSignature.equals(output.image.subarray(0, pngSignature.length));

    if (!isPng) {
      throw new Error(
        `Visualizer "${visualizer.name}" must return PNG bytes for card "${cardName}".`,
      );
    }

    if (path.extname(outputPath).toLowerCase() !== ".png") {
      throw new Error(
        `Visualizer "${visualizer.name}" returned a PNG, so "${path.basename(outputPath)}" must end in .png.`,
      );
    }
  }

  return output;
}

async function importVisualizer(specifier, baseDir) {
  // Packages are looked up from the project that owns the config, not from here.
  const require = createRequire(path.join(baseDir, "config.js"));
  const isFile = specifier.startsWith(".") || path.isAbsolute(specifier);
  const file = isFile ? path.resolve(baseDir, specifier) : require.resolve(specifier);
  const url = pathToFileURL(file);

  // Node.js keeps modules in memory. A new address after each edit lets the preview
  // pick up changes. CommonJS files have a second cache that ignores the address
  // and uses the real path.
  delete require.cache[await fs.realpath(file)];
  url.searchParams.set("changed", String((await fs.stat(file)).mtimeMs));

  return import(url.href);
}

// Loads the visualizer that a JSON config names, as "name" or ["name", options].
export async function loadVisualizer(setting, baseDir) {
  const [specifier, options] = Array.isArray(setting) ? setting : [setting];

  if (typeof specifier !== "string" || !specifier) {
    throw new Error("The visualizer setting must be a string or [string, options].");
  }

  let visualizerModule;

  try {
    visualizerModule = await importVisualizer(specifier, baseDir);
  } catch (error) {
    throw new Error(`Could not load visualizer "${specifier}": ${error.message}`, {
      cause: error,
    });
  }

  // A CommonJS file that sets exports.default arrives with its default one level deeper.
  const factory = visualizerModule.default?.default ?? visualizerModule.default;

  if (typeof factory !== "function") {
    throw new Error(`Visualizer "${specifier}" needs a default export that is a function.`);
  }

  const visualizer = await factory(options);
  assertVisualizer(visualizer);
  return visualizer;
}
