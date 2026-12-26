import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const kitDir = fileURLToPath(new URL("./kit/", import.meta.url));
// Scenes run on a made-up origin. Every request is answered from disk or refused.
const sceneOrigin = "https://papercraft.localhost";
const threeDir = path.dirname(require.resolve("three"));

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

export function assertLocalScene(scene) {
  if (typeof scene !== "string" || !scene.trim() || /^[a-z][a-z\d+.-]+:/i.test(scene)) {
    throw new Error(`Scene must be a local file: ${JSON.stringify(scene)}`);
  }
}

// Maps a request to a file. Anything that is not on the list returns null, so a
// scene cannot read other files.
export function resolveSceneRequest(pathname) {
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

  return path.join(directory === "kit" ? kitDir : threeDir, file);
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
  const threePackage = await fs.readFile(path.join(threeDir, "..", "package.json"), "utf8");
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
    const [image, meta] = await Promise.all([
      fs.readFile(path.join(cacheDir, `${key}.png`)),
      fs.readFile(path.join(cacheDir, `${key}.json`), "utf8"),
    ]);

    const alt = JSON.parse(meta)?.alt;

    return image.length > 0 && typeof alt === "string" ? { image, alt } : null;
  } catch (error) {
    // A missing or damaged entry is rendered again.
    if (error.code === "ENOENT" || error instanceof SyntaxError) {
      return null;
    }

    throw error;
  }
}

// Renames a finished file into place, so that a failed write cannot leave a partial entry.
async function writeWholeFile(file, contents) {
  const temporaryFile = `${file}.${randomUUID()}.tmp`;

  try {
    await fs.writeFile(temporaryFile, contents);
    await fs.rename(temporaryFile, file);
  } finally {
    await fs.rm(temporaryFile, { force: true });
  }
}

async function writeCache(cacheDir, key, { image, alt }) {
  await fs.mkdir(cacheDir, { recursive: true });
  await writeWholeFile(path.join(cacheDir, `${key}.png`), image);
  await writeWholeFile(path.join(cacheDir, `${key}.json`), JSON.stringify({ alt }));
}

async function answerRequest(route, source) {
  const url = new URL(route.request().url());

  if (url.origin !== sceneOrigin) {
    await route.abort();
    return;
  }

  if (url.pathname === "/") {
    await route.fulfill({ contentType: contentTypes[".html"], body: pageHtml });
    return;
  }

  // The source that the cache key describes, not the file, which may have changed since.
  if (url.pathname === "/scene.js") {
    await route.fulfill({ contentType: contentTypes[".js"], body: source });
    return;
  }

  const file = resolveSceneRequest(url.pathname);

  if (!file) {
    await route.fulfill({ status: 404, body: "Not found" });
    return;
  }

  await route.fulfill({
    contentType: contentTypes[path.extname(file)],
    body: await fs.readFile(file),
  });
}

async function renderInBrowser(browser, { scenePath, source }, options) {
  const page = await browser.newPage();

  try {
    await page.route("**/*", (route) => answerRequest(route, source));
    await page.routeWebSocket(/.*/, (socket) => socket.close());
    await page.goto(`${sceneOrigin}/`);
    const { image, alt } = await page.evaluate(
      (settings) => globalThis.renderCardScene(settings),
      options,
    );

    return { image: Buffer.from(image.slice(image.indexOf(",") + 1), "base64"), alt };
  } catch (error) {
    throw new Error(`Could not render scene ${scenePath}: ${error.message}`, { cause: error });
  } finally {
    await page.close();
  }
}

// Renders a scene file to PNG, or returns the stored picture when nothing that
// affects it has changed. `browser` is only called when a render is needed.
export async function renderSceneFile({
  scene,
  size,
  deviceScaleFactor,
  samples,
  baseDir,
  cacheDir,
  browser,
}) {
  assertLocalScene(scene);

  const scenePath = path.resolve(baseDir, scene);
  const source = await fs.readFile(scenePath, "utf8");
  const settings = { size, deviceScaleFactor, samples };
  const key = cacheDir ? await getSceneCacheKey({ source, ...settings }) : null;
  const cached = key ? await readCache(cacheDir, key) : null;

  if (cached) {
    return cached;
  }

  const rendered = await renderInBrowser(await browser(), { scenePath, source }, settings);

  if (key) {
    await writeCache(cacheDir, key, rendered);
  }

  return rendered;
}
