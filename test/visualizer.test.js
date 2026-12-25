import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import { generateOpenGraphCards, plain } from "../src/index.js";

// The smallest valid PNG header is enough, because the core never decodes images.
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

let dir;

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "og-cards-visualizer-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

function generate(visualizer, options = {}) {
  return generateOpenGraphCards({
    outputDir: path.join(dir, "out"),
    cards: [{ id: "post", title: "Post", visual: { mood: "calm" } }],
    // Rendering an image must never need a browser.
    launchOptions: { executablePath: "/no/browser/here" },
    visualizer,
    ...options,
  });
}

describe("visualizer contract", () => {
  it("writes the image that a visualizer returns, with its alternative text", async () => {
    const [result] = await generate({
      name: "image",
      render: async () => ({ image: png, alt: "A calm sea" }),
    });

    expect(result).toEqual({
      id: "post",
      outputPath: path.join(dir, "out", "post.png"),
      alt: "A calm sea",
    });
    expect((await readFile(result.outputPath)).equals(png)).toBe(true);
  });

  it("passes the whole card and the render settings to the visualizer", async () => {
    let received;
    await generate(
      {
        name: "spy",
        render(context) {
          received = context;
          return { image: png };
        },
      },
      { width: 800, height: 400, deviceScaleFactor: 2, baseDir: dir },
    );

    expect(received).toMatchObject({
      card: { id: "post", title: "Post", visual: { mood: "calm" } },
      size: { width: 800, height: 400 },
      deviceScaleFactor: 2,
      baseDir: dir,
    });
    expect(received.browser).toBeTypeOf("function");
  });

  it.each([
    ["a function that was not called", plain],
    ["a missing name", { render: () => ({ image: png }) }],
    ["a missing render function", { name: "empty" }],
  ])("rejects %s before it renders anything", async (_, visualizer) => {
    await expect(generate(visualizer)).rejects.toThrow(/visualizer must be an object/i);
  });

  it.each([
    ["nothing", undefined],
    ["neither html nor image", { alt: "x" }],
    ["both html and image", { html: "<p>", image: png }],
    ["empty html", { html: "" }],
  ])("explains a result with %s", async (_, output) => {
    await expect(generate({ name: "broken", render: () => output })).rejects.toThrow(
      'Visualizer "broken" must return either html or image for card "post".',
    );
  });

  it("rejects image data that is not a PNG", async () => {
    await expect(
      generate({ name: "jpeg", render: () => ({ image: Buffer.from([0xff, 0xd8, 0xff]) }) }),
    ).rejects.toThrow('Visualizer "jpeg" must return PNG bytes for card "post".');
  });
});

describe("visualizers in a config file", () => {
  const source = `export default ({ mood = "none" } = {}) => ({ name: "local-" + mood, render() {} });`;

  async function read(visualizer) {
    const configPath = path.join(dir, "cards.config.json");
    await writeFile(configPath, JSON.stringify({ visualizer, cards: [{ id: "a", title: "A" }] }));
    return (await readConfig(configPath)).config;
  }

  it("loads a local file relative to the config", async () => {
    await writeFile(path.join(dir, "mine.mjs"), source);
    const config = await read("./mine.mjs");

    expect(config.visualizer.name).toBe("local-none");
    expect(config.baseDir).toBe(dir);
  });

  it("passes options from a [name, options] pair", async () => {
    await writeFile(path.join(dir, "mine.mjs"), source);

    expect((await read(["./mine.mjs", { mood: "calm" }])).visualizer.name).toBe("local-calm");
  });

  it("loads an installed package from the project of the config", async () => {
    const packageDir = path.join(dir, "node_modules", "my-visualizer");
    await mkdir(packageDir, { recursive: true });
    await writeFile(
      path.join(packageDir, "package.json"),
      JSON.stringify({ name: "my-visualizer", type: "module", exports: "./index.js" }),
    );
    await writeFile(path.join(packageDir, "index.js"), source);

    expect((await read("my-visualizer")).visualizer.name).toBe("local-none");
  });

  it("leaves the visualizer out when the config does not set one", async () => {
    expect((await read(undefined)).visualizer).toBeUndefined();
  });

  it("names the visualizer that could not be loaded", async () => {
    await expect(read("not-installed")).rejects.toThrow(
      'Could not load visualizer "not-installed"',
    );
    await expect(read("./missing.js")).rejects.toThrow('Could not load visualizer "./missing.js"');
    await expect(read({ name: "x" })).rejects.toThrow("must be a string or [string, options]");
  });

  it("requires a default export that is a function", async () => {
    await writeFile(path.join(dir, "mine.mjs"), "export const nope = 1;");

    await expect(read("./mine.mjs")).rejects.toThrow("needs a default export that is a function");
  });
});
