import fs from "node:fs/promises";
import os from "node:os";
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

  // The old images are removed only after every card is ready, so that a card that fails
  // leaves them in place. Until then, the new images wait in a temporary folder.
  const stagingDir = options.cleanOutputDir
    ? await fs.mkdtemp(path.join(os.tmpdir(), "og-cards-"))
    : undefined;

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
      const { html, image, alt } = await renderVisual(
        visualizer,
        {
          card,
          size,
          deviceScaleFactor,
          baseDir: options.baseDir ?? process.cwd(),
          browser: browser.open,
        },
        outputPath,
      );

      const writePath = stagingDir
        ? getStagedPath(stagingDir, results.length, outputPath)
        : outputPath;

      if (image) {
        await writeImage(image, writePath);
      } else {
        await photograph(await getPage(), html, size, writePath);
      }

      results.push({ id, outputPath, ...(alt === undefined ? {} : { alt }) });
    }

    if (stagingDir) {
      await fs.rm(outputDir, { recursive: true, force: true });

      for (const [index, { outputPath }] of results.entries()) {
        await fs.mkdir(path.dirname(outputPath), { recursive: true });
        await fs.copyFile(getStagedPath(stagingDir, index, outputPath), outputPath);
      }
    }
  } finally {
    await Promise.all([
      browser.close(),
      stagingDir && fs.rm(stagingDir, { recursive: true, force: true }),
    ]);
  }

  return results;
}

// The number keeps names unique. The extension stays, because Playwright picks PNG or JPEG
// from it.
function getStagedPath(stagingDir, index, outputPath) {
  return path.join(stagingDir, `${index}${path.extname(outputPath)}`);
}

async function writeImage(image, outputPath) {
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, image);
}

async function photograph(page, html, size, outputPath) {
  // setContent() keeps the scripts of the previous card alive. A new page load does not.
  await page.goto("about:blank");
  await page.setContent(html, { waitUntil: "load" });
  // A document can also wait for its fonts, for example to fit a title. Its own callbacks came
  // first, so they are done when this one runs.
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  // Playwright creates the folder, and picks PNG or JPEG from the file extension.
  await page.screenshot({
    path: outputPath,
    clip: { x: 0, y: 0, width: size.width, height: size.height },
  });
}
