import path from "node:path";
import { describe, expect, it } from "vitest";
import papercraft from "../src/index.js";
import {
  assertLocalScene,
  getRendererFingerprintFiles,
  getSceneCacheKey,
  resolveSceneRequest,
} from "../src/scene.js";

const context = {
  card: { id: "a", title: "Plain words" },
  size: { width: 1200, height: 630 },
  deviceScaleFactor: 1,
  baseDir: "/site",
  browser: () => {
    throw new Error("This test must not open a browser.");
  },
};

describe("papercraft", () => {
  it("draws cards without a scene with the plain visualizer", async () => {
    const { html } = await papercraft().render(context);

    expect(html).toContain("Plain words");
  });

  it("hands cards without a scene to another visualizer when given one", async () => {
    const fallback = { name: "other", render: ({ card }) => ({ html: `other ${card.id}` }) };

    expect(await papercraft({ fallback }).render(context)).toEqual({ html: "other a" });
  });

  it("looks for the scene from the base folder of the cards", async () => {
    const card = { ...context.card, visual: { scene: "scenes/a.js" } };

    await expect(papercraft().render({ ...context, card })).rejects.toThrow(
      path.resolve("/site/scenes/a.js"),
    );
  });

  it.each([0, 1.5, "8"])("rejects %j lighting passes before any card is drawn", (samples) => {
    expect(() => papercraft({ samples })).toThrow("samples must be a whole number above zero");
  });

  it.each([
    "https://example.com/a.js",
    "http://example.com/a.js",
    "data:text/javascript,1",
    "",
    { src: "a.js" },
  ])("rejects the scene %j, because scenes are executable code", (scene) => {
    expect(() => assertLocalScene(scene)).toThrow("Scene must be a local file");
  });
});

describe("scene requests", () => {
  it("serves the scene, the kit, and nothing outside them", () => {
    const scenePath = path.resolve("/site/scenes/a.js");

    expect(resolveSceneRequest("/scene.js", scenePath)).toBe(scenePath);
    expect(resolveSceneRequest("/kit/kit.js", scenePath)).toMatch(/src[\\/]kit[\\/]kit\.js$/);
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

  it("covers the fonts, because a font update changes the picture", () => {
    const files = getRendererFingerprintFiles();

    expect(files.filter((file) => /\.woff2?$/.test(file))).toHaveLength(3);
    expect(files.some((file) => file.endsWith("opentype.module.js"))).toBe(true);
  });
});
