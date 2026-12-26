import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readConfig } from "../src/config.js";
import poster from "../examples/visualizers/poster.js";
import { generateOpenGraphCards, plain } from "../src/index.js";
import { startPreviewServer } from "../src/preview.js";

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

  it("accepts an image from a visualizer that recovers from a missing browser", async () => {
    const results = await generate({
      name: "fallback",
      async render({ browser }) {
        await browser().catch(() => {});
        return { image: png };
      },
    });

    expect(results).toHaveLength(1);
  });

  it("chooses the output file before the visualizer sees the card", async () => {
    const [result] = await generate({
      name: "renames",
      render({ card }) {
        card.id = "other";
        card.outputPath = path.join(dir, "elsewhere.png");
        return { image: png };
      },
    });

    expect(result).toEqual({ id: "post", outputPath: path.join(dir, "out", "post.png") });
  });

  it("does not write PNG bytes to a file with another extension", async () => {
    const cards = [{ id: "post", title: "Post", filename: "post.jpg" }];

    await expect(
      generate({ name: "image", render: () => ({ image: png }) }, { cards }),
    ).rejects.toThrow('Visualizer "image" returned a PNG, so "post.jpg" must end in .png.');
  });
});

describe("cleanOutputDir", () => {
  const cards = [
    { id: "first", title: "First" },
    { id: "second", title: "Second" },
  ];

  beforeEach(async () => {
    await mkdir(path.join(dir, "out"));
    await writeFile(path.join(dir, "out", "old.png"), "old");
  });

  it("replaces the old images with the new ones", async () => {
    const results = await generate(
      { name: "image", render: () => ({ image: png }) },
      { cards, cleanOutputDir: true },
    );

    expect((await readdir(path.join(dir, "out"))).sort()).toEqual(["first.png", "second.png"]);
    expect(results.map(({ outputPath }) => path.basename(outputPath))).toEqual([
      "first.png",
      "second.png",
    ]);
    expect((await readFile(results[1].outputPath)).equals(png)).toBe(true);
  });

  it("keeps the old images, and adds no new ones, when a card fails", async () => {
    const visualizer = {
      name: "picky",
      render({ card }) {
        if (card.id === "second") {
          throw new Error("The title is too long.");
        }

        return { image: png };
      },
    };

    await expect(generate(visualizer, { cards, cleanOutputDir: true })).rejects.toThrow(
      "The title is too long.",
    );
    expect(await readdir(path.join(dir, "out"))).toEqual(["old.png"]);
  });

  it("also writes the cards that have a path of their own", async () => {
    const outputPath = path.join(dir, "elsewhere", "card.png");
    await generate(
      { name: "image", render: () => ({ image: png }) },
      { cards: [{ id: "own", outputPath }], cleanOutputDir: true },
    );

    expect((await readFile(outputPath)).equals(png)).toBe(true);
  });
});

describe("poster example", () => {
  it("prefers the card text, as the plain visualizer does", () => {
    const size = { width: 1200, height: 630 };
    const { html, alt } = poster().render({ card: { cardText: "Only text" }, size });

    expect(html).toContain("<span>Only</span> <span>text</span>");
    expect(alt).toBe("Poster with the title Only text.");
  });

  it("accepts a title that YAML reads as a number", () => {
    const size = { width: 1200, height: 630 };

    expect(poster().render({ card: { title: 1984 }, size }).html).toContain("<span>1984</span>");
  });
});

describe("preview", () => {
  async function previewImage(card) {
    await writeFile(
      path.join(dir, "image.mjs"),
      `export default () => ({
        name: "image",
        render: () => ({ html: "", image: Buffer.from("${png.toString("base64")}", "base64") }),
      });`,
    );
    const configPath = path.join(dir, "cards.config.json");
    await writeFile(configPath, JSON.stringify({ visualizer: "./image.mjs", cards: [card] }));
    const server = await startPreviewServer(configPath, { port: 0 });

    try {
      const { port } = server.httpServer.address();
      return await (await fetch(`http://127.0.0.1:${port}/__og-cards/preview-data`)).json();
    } finally {
      await server.close();
    }
  }

  it("shows the image even when the visualizer also returns empty html", async () => {
    const data = await previewImage({ id: "a", title: "A" });

    expect(data.cards[0].html).toContain("data:image/png;base64,");
  });

  it("rejects the same file names as generation does", async () => {
    const data = await previewImage({ id: "a", title: "A", outputPath: "out/a.jpg" });

    expect(data.error).toBe('Visualizer "image" returned a PNG, so "a.jpg" must end in .png.');
  });

  it("renders with the scale factor of the config and survives a handled browser failure", async () => {
    await writeFile(
      path.join(dir, "scale.mjs"),
      `export default () => ({
        name: "scale",
        async render({ deviceScaleFactor, browser }) {
          await browser().catch(() => {});
          return { html: "scale " + deviceScaleFactor };
        },
      });`,
    );
    const configPath = path.join(dir, "cards.config.json");
    await writeFile(
      configPath,
      JSON.stringify({
        visualizer: "./scale.mjs",
        deviceScaleFactor: 2,
        launchOptions: { executablePath: "/no/browser/here" },
        cards: [{ id: "a", title: "A" }],
      }),
    );
    const server = await startPreviewServer(configPath, { port: 0 });

    try {
      const { port } = server.httpServer.address();
      const response = await fetch(`http://127.0.0.1:${port}/__og-cards/preview-data`);

      expect((await response.json()).cards?.[0].html).toBe("scale 2");
    } finally {
      await server.close();
    }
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

  it("loads a package that has separate import and require entries", async () => {
    const packageDir = path.join(dir, "node_modules", "dual");
    await mkdir(packageDir, { recursive: true });
    await writeFile(
      path.join(packageDir, "package.json"),
      JSON.stringify({
        name: "dual",
        exports: { import: "./index.mjs", require: "./index.cjs", default: "./index.mjs" },
      }),
    );
    await writeFile(path.join(packageDir, "index.mjs"), source);
    await writeFile(
      path.join(packageDir, "index.cjs"),
      `exports.default = () => ({ name: "from-require", render() {} });`,
    );

    expect((await read("dual")).visualizer.name).toBe("from-require");
  });

  // This runs in its own process, because Vitest replaces the module cache under test.
  it.each([
    ["an ES module", "export default", "mine.mjs", "mine.mjs"],
    ["a CommonJS file", "module.exports =", "mine.cjs", "mine.cjs"],
    ["a symlinked CommonJS file", "module.exports =", "mine.cjs", "link.cjs"],
  ])("picks up edits to %s", async (_, start, file, entry) => {
    if (entry !== file) {
      await symlink(path.join(dir, file), path.join(dir, entry));
    }

    const script = `
      import { utimesSync, writeFileSync } from "node:fs";
      import { loadVisualizer } from ${JSON.stringify(new URL("../src/visualizer.js", import.meta.url).href)};

      for (const [time, name] of ["before", "after"].entries()) {
        writeFileSync("${file}", \`${start} () => ({ name: "\${name}", render() {} });\`);
        utimesSync("${file}", time, time);
        console.log((await loadVisualizer("./${entry}", process.cwd())).name);
      }`;
    const output = execFileSync(process.execPath, ["--input-type=module", "--eval", script], {
      cwd: dir,
      encoding: "utf8",
    });

    expect(output.trim().split("\n")).toEqual(["before", "after"]);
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
