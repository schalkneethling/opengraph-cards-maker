import fs from "node:fs/promises";
import path from "node:path";
import { createSharedBrowser } from "./browser.js";
import { slugify } from "./slugify.js";
import { defaultCardSize } from "./size.js";
import { assertVisualizer, renderVisual } from "./visualizer.js";
import { plain } from "./visualizers/plain.js";

export {
  createMissingChromiumError,
  isMissingChromiumError,
  playwrightChromiumCiInstallCommand,
  playwrightChromiumInstallCommand,
} from "./browser.js";
export {
  createCardsFromContentFiles,
  createCardsFromMarkdownFiles,
  getContentFiles,
  parseFrontmatter,
} from "./content.js";
export { defaultCardSize } from "./size.js";
export { slugify } from "./slugify.js";
export {
  createArticleCard,
  createCard,
  defaultTheme,
  escapeHTML,
  fileToDataUrl,
  fontSizeCssVariables,
  plain,
  renderCardDocument,
  resolveCardImages,
} from "./visualizers/plain.js";

export async function generateOpenGraphCards(options) {
  const size = {
    width: options.width ?? defaultCardSize.width,
    height: options.height ?? defaultCardSize.height,
  };
  const deviceScaleFactor = options.deviceScaleFactor ?? 1;
  const outputDir = path.resolve(options.outputDir ?? "public/og");
  const cards = options.cards ?? options.items ?? [];
  const visualizer = options.visualizer ?? plain(options);

  if (!Array.isArray(cards) || !cards.length) {
    throw new Error("generateOpenGraphCards requires a non-empty cards array.");
  }

  assertVisualizer(visualizer);

  if (options.cleanOutputDir) {
    await fs.rm(outputDir, { recursive: true, force: true });
  }

  // The browser and the page open on first use. A visualizer that returns finished
  // images needs neither.
  const browser = createSharedBrowser(options.launchOptions);
  let pagePromise;
  const getPage = () =>
    (pagePromise ??= browser
      .open()
      .then((instance) => instance.newPage({ viewport: size, deviceScaleFactor })));
  const results = [];

  try {
    for (const card of cards) {
      // Read these first, so that a visualizer that changes the card cannot move the file.
      const { id } = card;
      const filename = card.filename ?? `${id ?? slugify(card.title)}.png`;
      const outputPath = path.resolve(card.outputPath ?? path.join(outputDir, filename));
      const { html, image, alt } = await renderVisual(visualizer, {
        card,
        size,
        deviceScaleFactor,
        baseDir: options.baseDir ?? process.cwd(),
        browser: browser.open,
      });

      if (image) {
        await writeImage(image, outputPath, visualizer);
      } else {
        await photograph(await getPage(), html, size, outputPath);
      }

      results.push({ id, outputPath, ...(alt === undefined ? {} : { alt }) });
    }
  } finally {
    await browser.close();
  }

  return results;
}

async function writeImage(image, outputPath, visualizer) {
  if (path.extname(outputPath).toLowerCase() !== ".png") {
    throw new Error(
      `Visualizer "${visualizer.name}" returned a PNG, so "${path.basename(outputPath)}" must end in .png.`,
    );
  }

  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, image);
}

async function photograph(page, html, size, outputPath) {
  // setContent() keeps the scripts of the previous card alive. A new page load does not.
  await page.goto("about:blank");
  await page.setContent(html, { waitUntil: "load" });
  // Playwright creates the folder, and picks PNG or JPEG from the file extension.
  await page.screenshot({
    path: outputPath,
    clip: { x: 0, y: 0, width: size.width, height: size.height },
  });
}
