import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import poster from "../../examples/visualizers/poster.js";
import { generateOpenGraphCards, plain } from "../../src/index.js";

let dir;
const launchOptions = process.env.OG_CARDS_CHROMIUM
  ? { executablePath: process.env.OG_CARDS_CHROMIUM }
  : undefined;
const cards = [
  { id: "one", eyebrow: "example.com", title: "Shared First", description: "Bounded queries." },
];

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "og-cards-browser-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function generate(name, options = {}) {
  const [result] = await generateOpenGraphCards({
    outputDir: path.join(dir, name),
    launchOptions,
    cards,
    ...options,
  });

  return { result, png: await readFile(result.outputPath) };
}

describe("visualizers that return HTML", () => {
  it("uses the plain visualizer when none is given", async () => {
    const theme = { accent: "#ff0000" };
    const byDefault = await generate("default", { theme });
    const explicit = await generate("explicit", { visualizer: plain({ theme }) });

    expect(byDefault.png.equals(explicit.png)).toBe(true);
    expect(byDefault.result).not.toHaveProperty("alt");
  });

  it("photographs the HTML of another visualizer at the card size", async () => {
    const plainCard = await generate("plain");
    const posterCard = await generate("poster", { visualizer: poster() });

    expect([posterCard.png.readUInt32BE(16), posterCard.png.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(posterCard.png.equals(plainCard.png)).toBe(false);
    expect(posterCard.result.alt).toBe("Poster with the title Shared First.");
  });

  it("gives each card a fresh document, so its scripts cannot clash with the last card", async () => {
    const visualizer = {
      name: "script",
      render: ({ card }) => ({
        html: `<h1>Not run</h1><script>const title = "${card.title}"; document.querySelector("h1").textContent = title;</script>`,
      }),
    };
    const last = { id: "last", title: "Last" };
    const alone = await generate("alone", { visualizer, cards: [last] });
    await generate("both", { visualizer, cards: [{ id: "first", title: "First" }, last] });

    expect((await readFile(path.join(dir, "both", "last.png"))).equals(alone.png)).toBe(true);
  });

  it("writes the same images when it cleans the output folder first", async () => {
    const jpeg = [{ ...cards[0], filename: "one.jpg" }];
    const normal = await generate("normal", { cards: jpeg });
    const cleaned = await generate("cleaned", { cards: jpeg, cleanOutputDir: true });

    expect(cleaned.png.equals(normal.png)).toBe(true);
  });

  it("writes a JPEG when the file name asks for one", async () => {
    const { png: jpeg } = await generate("jpeg", { cards: [{ ...cards[0], filename: "one.jpg" }] });

    expect([...jpeg.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  });

  it("gives a visualizer the shared browser when it asks for one", async () => {
    const { png } = await generate("browser", {
      visualizer: {
        name: "own-page",
        async render({ size, browser }) {
          const page = await (await browser()).newPage({ viewport: size });
          await page.setContent("<h1>Mine</h1>");
          const image = await page.screenshot();
          await page.close();
          return { image };
        },
      },
    });

    expect(png.readUInt32BE(16)).toBe(1200);
  });
});
