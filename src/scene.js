import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const kitDir = fileURLToPath(new URL("./scene/", import.meta.url));
// Scenes run on a made-up origin. Every request is answered from disk or refused.
const sceneOrigin = "https://og-cards.localhost";
const softwareWebGLArgument = "--enable-unsafe-swiftshader";

export const defaultSceneSamples = 64;
export const defaultSceneCacheDir = "node_modules/.cache/opengraph-cards-maker";

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

const fontFiles = {
  "/fonts/display.woff":
    "@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff",
  "/fonts/mono-500.woff2": "@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2",
  "/fonts/mono-800.woff2": "@fontsource/jetbrains-mono/files/jetbrains-mono-latin-800-normal.woff2",
};

const pageHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Scene</title>
    <script type="importmap">
      { "imports": { "three": "/three/three.module.js", "opentype.js": "/opentype.js" } }
    </script>
    <script type="module">
      import { run } from "/kit/page.js";
      globalThis.renderCardScene = run;
    </script>
  </head>
</html>`;

function resolveThreeDir() {
  try {
    return path.dirname(require.resolve("three"));
  } catch (error) {
    throw new Error("Scene cards need three. Install it with: pnpm add -D three", {
      cause: error,
    });
  }
}

export function assertLocalScene(src) {
  if (typeof src !== "string" || !src.trim() || /^[a-z][a-z\d+.-]+:/i.test(src)) {
    throw new Error(`Scene must be a local file: ${src}`);
  }
}

// Maps a request to a file. Anything that is not on the list returns null, so a
// scene cannot read other files.
export function resolveSceneRequest(pathname, scenePath) {
  if (pathname === "/scene.js") {
    return scenePath;
  }

  if (pathname === "/opentype.js") {
    return path.join(path.dirname(require.resolve("opentype.js")), "opentype.module.js");
  }

  if (fontFiles[pathname]) {
    return require.resolve(fontFiles[pathname]);
  }

  const [, directory, file] = pathname.match(/^\/(kit|three)\/([\w-]+(?:\.[\w-]+)*\.js)$/) ?? [];

  if (!directory) {
    return null;
  }

  return path.join(directory === "kit" ? kitDir : resolveThreeDir(), file);
}

export function withSceneLaunchOptions(launchOptions = {}) {
  return {
    ...launchOptions,
    args: [...(launchOptions.args ?? []), softwareWebGLArgument],
  };
}

// Every file that shapes the picture, apart from Three.js, which counts by version.
export function getRendererFingerprintFiles() {
  return [
    ...["kit.js", "page.js", "renderer.js"].map((file) => path.join(kitDir, file)),
    resolveSceneRequest("/opentype.js"),
    ...Object.values(fontFiles).map((file) => require.resolve(file)),
  ];
}

async function getRendererFingerprint() {
  const hash = createHash("sha256");
  const threePackage = await fs.readFile(
    path.join(resolveThreeDir(), "..", "package.json"),
    "utf8",
  );
  hash.update(JSON.parse(threePackage).version);

  for (const file of getRendererFingerprintFiles()) {
    hash.update(await fs.readFile(file));
  }

  return hash.digest("hex");
}

export async function getSceneCacheKey({ source, size, deviceScaleFactor, samples }) {
  const fingerprint = await getRendererFingerprint();

  return createHash("sha256")
    .update(
      JSON.stringify([source, size.width, size.height, deviceScaleFactor, samples, fingerprint]),
    )
    .digest("hex")
    .slice(0, 32);
}

async function readCache(cacheDir, key) {
  try {
    const [png, meta] = await Promise.all([
      fs.readFile(path.join(cacheDir, `${key}.png`)),
      fs.readFile(path.join(cacheDir, `${key}.json`), "utf8"),
    ]);

    return { png, alt: JSON.parse(meta).alt };
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }

    throw error;
  }
}

async function writeCache(cacheDir, key, { png, alt }) {
  await fs.mkdir(cacheDir, { recursive: true });
  await fs.writeFile(path.join(cacheDir, `${key}.png`), png);
  await fs.writeFile(path.join(cacheDir, `${key}.json`), JSON.stringify({ alt }));
}

async function answerRequest(route, scenePath) {
  const url = new URL(route.request().url());

  if (url.origin !== sceneOrigin) {
    await route.abort();
    return;
  }

  if (url.pathname === "/") {
    await route.fulfill({ contentType: contentTypes[".html"], body: pageHtml });
    return;
  }

  const file = resolveSceneRequest(url.pathname, scenePath);

  if (!file) {
    await route.fulfill({ status: 404, body: "Not found" });
    return;
  }

  await route.fulfill({
    contentType: contentTypes[path.extname(file)],
    body: await fs.readFile(file),
  });
}

async function renderInBrowser(browser, scenePath, options) {
  const page = await browser.newPage();

  try {
    await page.route("**/*", (route) => answerRequest(route, scenePath));
    await page.routeWebSocket(/.*/, (socket) => socket.close());
    await page.goto(`${sceneOrigin}/`);
    const { image, alt } = await page.evaluate(
      (settings) => globalThis.renderCardScene(settings),
      options,
    );

    return { png: Buffer.from(image.slice(image.indexOf(",") + 1), "base64"), alt };
  } catch (error) {
    throw new Error(`Could not render scene ${scenePath}: ${error.message}`, { cause: error });
  } finally {
    await page.close();
  }
}

// Renders a scene file to PNG, or returns the stored picture when nothing that
// affects it has changed. `getBrowser` is only called when a render is needed.
export async function renderSceneFile({
  src,
  size,
  deviceScaleFactor = 1,
  samples = defaultSceneSamples,
  cacheDir = defaultSceneCacheDir,
  getBrowser,
}) {
  assertLocalScene(src);

  if (!Number.isInteger(samples) || samples < 1) {
    throw new Error(`sceneSamples must be a whole number above zero: ${samples}`);
  }

  const scenePath = path.resolve(src);
  const source = await fs.readFile(scenePath, "utf8");
  const settings = { size, deviceScaleFactor, samples };
  const key = cacheDir ? await getSceneCacheKey({ source, ...settings }) : null;
  const cached = key ? await readCache(cacheDir, key) : null;

  if (cached) {
    return cached;
  }

  const rendered = await renderInBrowser(await getBrowser(), scenePath, settings);

  if (key) {
    await writeCache(cacheDir, key, rendered);
  }

  return rendered;
}
