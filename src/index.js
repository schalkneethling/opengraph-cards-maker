import fs from "node:fs/promises";
import path from "node:path";
import { launchChromium } from "./browser.js";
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
  let browserPromise;
  let pagePromise;
  const browser = () => (browserPromise ??= launchChromium(options.launchOptions));
  const getPage = () =>
    (pagePromise ??= browser().then((instance) =>
      instance.newPage({ viewport: size, deviceScaleFactor }),
    ));
  const results = [];

  try {
    for (const card of cards) {
      const { html, image, alt } = await renderVisual(visualizer, {
        card,
        size,
        deviceScaleFactor,
        baseDir: options.baseDir ?? process.cwd(),
        browser,
      });
      const filename = card.filename ?? `${card.id ?? slugify(card.title)}.png`;
      const outputPath = path.resolve(card.outputPath ?? path.join(outputDir, filename));
      const png = image ?? (await photograph(await getPage(), html, size));

      await fs.mkdir(path.dirname(outputPath), { recursive: true });
      await fs.writeFile(outputPath, png);
      results.push({ id: card.id, outputPath, ...(alt === undefined ? {} : { alt }) });
    }
  } finally {
    await (await browserPromise)?.close();
  }

  return results;
}

async function photograph(page, html, size) {
  await page.setContent(html, { waitUntil: "load" });

  return page.screenshot({ clip: { x: 0, y: 0, width: size.width, height: size.height } });
}
