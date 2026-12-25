import { readFileSync } from "node:fs";
import path from "node:path";
import { createServer } from "vite";
import { readConfig } from "./config.js";
import { createSharedBrowser } from "./browser.js";
import { defaultCardSize, escapeHTML, plain, slugify } from "./index.js";
import { assertVisualizer, renderVisual } from "./visualizer.js";

const previewTemplate = readFileSync(new URL("./templates/preview.html", import.meta.url), "utf8");

function send(res, statusCode, contentType, body) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", contentType);
  res.end(body);
}

function getOutputFilename(input) {
  return input.filename ?? `${input.id ?? slugify(input.title)}.png`;
}

function getImageDocument(image, alt, size) {
  const source = `data:image/png;base64,${Buffer.from(image).toString("base64")}`;

  return `<!doctype html><html lang="en"><body style="margin: 0"><img src="${source}" alt="${escapeHTML(alt)}" width="${size.width}" height="${size.height}" style="display: block"></body></html>`;
}

async function getPreviewCards(configPath) {
  const { config, absolutePath } = await readConfig(configPath);
  const size = {
    width: config.width ?? defaultCardSize.width,
    height: config.height ?? defaultCardSize.height,
  };
  const outputDir = path.resolve(config.outputDir ?? "public/og");
  const cards = config.cards ?? config.items ?? [];

  if (!Array.isArray(cards) || !cards.length) {
    throw new Error("Preview requires a non-empty cards array.");
  }

  const visualizer = config.visualizer ?? plain(config);
  assertVisualizer(visualizer);

  const browser = createSharedBrowser(config.launchOptions);
  const renderedCards = [];

  try {
    for (const [index, card] of cards.entries()) {
      const id = card.id ?? slugify(card.title);
      const { title } = card;
      const filename = getOutputFilename(card);
      const outputPath = path.resolve(card.outputPath ?? path.join(outputDir, filename));
      const { html, image, alt } = await renderVisual(
        visualizer,
        {
          card,
          size,
          deviceScaleFactor: config.deviceScaleFactor ?? 1,
          baseDir: config.baseDir,
          browser: browser.open,
        },
        outputPath,
      );

      renderedCards.push({
        index,
        id,
        title,
        filename,
        outputPath,
        html: image ? getImageDocument(image, alt, size) : html,
      });
    }
  } finally {
    await browser.close();
  }

  return {
    configPath: absolutePath,
    size,
    cards: renderedCards,
  };
}

function createPreviewPlugin(configPath) {
  let viteServer;

  return {
    name: "og-cards-preview",
    configureServer(server) {
      viteServer = server;

      server.watcher.add(path.resolve(configPath));
      server.watcher.on("change", (changedPath) => {
        if (changedPath === path.resolve(configPath)) {
          server.ws.send({ type: "full-reload" });
        }
      });

      server.middlewares.use(async (req, res, next) => {
        if (req.url === "/__og-cards/preview-data") {
          try {
            const data = await getPreviewCards(configPath);
            send(res, 200, "application/json; charset=utf-8", JSON.stringify(data));
          } catch (error) {
            send(
              res,
              500,
              "application/json; charset=utf-8",
              JSON.stringify({ error: error.message }),
            );
          }
          return;
        }

        if (req.url === "/" || req.url === "/index.html") {
          const html = await viteServer.transformIndexHtml(req.url, previewTemplate);
          send(res, 200, "text/html; charset=utf-8", html);
          return;
        }

        next();
      });
    },
  };
}

export async function startPreviewServer(configPath, options = {}) {
  const { absolutePath } = await readConfig(configPath);
  const server = await createServer({
    appType: "custom",
    configFile: false,
    root: process.cwd(),
    plugins: [createPreviewPlugin(absolutePath)],
    server: {
      host: options.host ?? "127.0.0.1",
      port: options.port ?? 5173,
      strictPort: false,
    },
  });

  try {
    await server.listen();
  } catch (error) {
    await server.close();
    throw error;
  }
  server.printUrls();
  console.log(`Previewing Open Graph cards from ${absolutePath}`);

  return server;
}
