import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { normalizeConfig } from "../src/config.js";
import { createArticleCard, createCardsFromContentFiles } from "../src/index.js";
import { settleAll } from "../src/preview.js";
import {
  getRendererFingerprintFiles,
  getSceneCacheKey,
  resolveSceneRequest,
  withSceneLaunchOptions,
} from "../src/scene.js";

const tempDirs = [];

async function makeTempDir() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "og-cards-scene-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("scene card data", () => {
  it("keeps the scene when adapting card input", () => {
    expect(createArticleCard({ title: "A", scene: { src: "a.js" } }).scene).toEqual({
      src: "a.js",
    });
  });

  it("resolves scene paths relative to the config file", () => {
    const config = normalizeConfig(
      { cards: [{ id: "a", scene: { src: "./scenes/a.js" } }] },
      "/site/config",
    );

    expect(config.cards[0].scene.src).toBe(path.resolve("/site/config/scenes/a.js"));
  });

  it("rejects remote scene modules, because scenes are executable code", () => {
    for (const src of [
      "https://example.com/a.js",
      "http://example.com/a.js",
      "data:text/javascript,1",
    ]) {
      expect(() => normalizeConfig({ cards: [{ id: "a", scene: { src } }] }, "/site")).toThrow(
        "Scene must be a local file",
      );
    }
  });

  it("reads scene.src from frontmatter", async () => {
    const contentDir = await makeTempDir();
    await writeFile(
      path.join(contentDir, "post.md"),
      "---\ntitle: Post\ndescription: Words\nscene:\n  src: scenes/post.js\n---\n",
    );

    const cards = await createCardsFromContentFiles({ contentDir });

    expect(cards[0].scene).toEqual({ src: "scenes/post.js" });
  });
});

describe("scene requests", () => {
  it("serves the scene, the kit, and nothing outside them", () => {
    const scenePath = path.resolve("/site/scenes/a.js");

    expect(resolveSceneRequest("/scene.js", scenePath)).toBe(scenePath);
    expect(resolveSceneRequest("/kit/kit.js", scenePath)).toMatch(/src[\\/]scene[\\/]kit\.js$/);
    expect(resolveSceneRequest("/three/three.module.js", scenePath)).toMatch(/three\.module\.js$/);
    expect(resolveSceneRequest("/kit/../index.js", scenePath)).toBeNull();
    expect(resolveSceneRequest("/kit/%2e%2e/index.js", scenePath)).toBeNull();
    expect(resolveSceneRequest("/helper.js", scenePath)).toBeNull();
  });
});

describe("scene cache keys", () => {
  const base = {
    source: "a",
    size: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
    samples: 8,
  };

  it("is stable for the same input and changes with anything that changes the picture", async () => {
    const key = await getSceneCacheKey(base);

    expect(await getSceneCacheKey({ ...base })).toBe(key);
    expect(await getSceneCacheKey({ ...base, source: "b" })).not.toBe(key);
    expect(await getSceneCacheKey({ ...base, samples: 9 })).not.toBe(key);
    expect(await getSceneCacheKey({ ...base, deviceScaleFactor: 2 })).not.toBe(key);
    expect(await getSceneCacheKey({ ...base, size: { width: 1200, height: 600 } })).not.toBe(key);
  });
});

describe("renderer fingerprint", () => {
  it("covers the fonts, because a font update changes the picture", () => {
    const files = getRendererFingerprintFiles();

    expect(files.filter((file) => /\.woff2?$/.test(file))).toHaveLength(3);
    expect(files.some((file) => file.endsWith("opentype.module.js"))).toBe(true);
  });
});

describe("settleAll", () => {
  it("rejects only after every job has finished", async () => {
    let isSlowJobDone = false;
    const slowJob = new Promise((resolve) => setTimeout(resolve, 20)).then(() => {
      isSlowJobDone = true;
    });

    await expect(settleAll([Promise.reject(new Error("missing scene")), slowJob])).rejects.toThrow(
      "missing scene",
    );
    expect(isSlowJobDone).toBe(true);
  });

  it("returns values in order", async () => {
    expect(await settleAll([Promise.resolve(1), 2])).toEqual([1, 2]);
  });
});

describe("scene launch options", () => {
  it("allows software WebGL and keeps the caller's own arguments", () => {
    expect(withSceneLaunchOptions({ headless: true, args: ["--no-sandbox"] })).toEqual({
      headless: true,
      args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
    });
  });
});
