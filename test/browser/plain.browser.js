import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generateOpenGraphCards, renderCardDocument } from "../../src/index.js";

const launchOptions = process.env.OG_CARDS_CHROMIUM
  ? { executablePath: process.env.OG_CARDS_CHROMIUM }
  : undefined;
const size = { width: 1200, height: 630 };
const images = { brand: "", background: "", status: "", support: [] };
const card = {
  title: "Shared First",
  description: "Write the styles every width shares once.",
  eyebrow: "example.com",
};
const interFile = fileURLToPath(
  import.meta.resolve("@fontsource-variable/inter/files/inter-latin-wght-normal.woff2"),
);

let browser;

beforeAll(async () => {
  browser = await chromium.launch(launchOptions);
});

afterAll(async () => {
  await browser?.close();
});

async function withCard(input, options, inspect, cardImages = images) {
  const page = await browser.newPage({ viewport: size });

  try {
    const html = renderCardDocument({ ...card, ...input }, cardImages, size, options);
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready.then(() => {}));

    return await inspect(page);
  } finally {
    await page.close();
  }
}

// The fonts that Chromium really drew the text with, and not the ones that the CSS asks for.
async function getDrawnFonts(page) {
  const client = await page.context().newCDPSession(page);
  await client.send("DOM.enable");
  await client.send("CSS.enable");
  const { root } = await client.send("DOM.getDocument");
  const { nodeId } = await client.send("DOM.querySelector", {
    nodeId: root.nodeId,
    selector: "h1",
  });
  const { fonts } = await client.send("CSS.getPlatformFontsForNode", { nodeId });

  return fonts.map(({ familyName, isCustomFont }) => ({ familyName, isCustomFont }));
}

describe("fonts of the plain visualizer", () => {
  it.each(["Shared First", "Кофе и код", "Καφές", "Cà phê sữa đá"])(
    "draws %s with the bundled font and not with one from the machine",
    async (title) => {
      const fonts = await withCard({ title }, {}, getDrawnFonts);

      expect(fonts).toEqual([{ familyName: "Inter", isCustomFont: true }]);
    },
  );

  it("draws the text with a font from the options", async () => {
    const font = {
      family: 'My "own" </style> font',
      files: [{ src: interFile, weight: "100 900" }],
    };
    const { fonts, statuses } = await withCard({}, { font }, async (page) => ({
      fonts: await getDrawnFonts(page),
      statuses: await page.evaluate(() => [...document.fonts].map((face) => face.status)),
    }));

    expect(fonts).toEqual([{ familyName: "Inter", isCustomFont: true }]);
    expect(statuses).toEqual(["loaded"]);
  });
});

// Reads where the parts of a finished card ended up.
function getLayout(page) {
  return page.evaluate(() => {
    const title = document.querySelector("h1");
    const text = document.createRange();
    text.selectNodeContents(title);
    const getBox = (selector) => document.querySelector(selector)?.getBoundingClientRect().toJSON();

    return {
      titleSize: parseFloat(getComputedStyle(title).fontSize),
      lines: new Set([...text.getClientRects()].map(({ top }) => Math.round(top))).size,
      content: getBox(".content"),
      headline: getBox(".headline"),
      details: getBox(".details"),
      summary: getBox(".summary"),
    };
  });
}

const longTitle =
  "Property-Based UI Testing With Bombadil: finding the bugs that your example based tests never thought to look for";

describe("layout of the plain visualizer", () => {
  it.each(["Shared First", longTitle])("spreads %s over the whole card", async (title) => {
    const { content, headline, details } = await withCard({ title }, {}, getLayout);

    expect(headline.top).toBeCloseTo(content.top, 0);
    expect(details.bottom).toBeCloseTo(content.bottom, 0);
  });

  it("centers a card that has only a title", async () => {
    const { content, headline } = await withCard({ cardText: "Shared First" }, {}, getLayout);

    expect(headline.top - content.top).toBeCloseTo(content.bottom - headline.bottom, 0);
  });

  it("moves the content as one block for the other alignments", async () => {
    const getAligned = (verticalAlign) => withCard({ verticalAlign }, {}, getLayout);
    const start = await getAligned("start");
    const center = await getAligned("center");
    const end = await getAligned("end");

    expect(start.headline.top).toBeCloseTo(start.content.top, 0);
    expect(start.details.top).toBeCloseTo(start.headline.bottom, 0);
    expect(center.headline.top - center.content.top).toBeCloseTo(
      center.content.bottom - center.details.bottom,
      0,
    );
    expect(end.details.bottom).toBeCloseTo(end.content.bottom, 0);
    expect(end.details.top).toBeCloseTo(end.headline.bottom, 0);
  });

  it("makes a long title smaller until it takes three lines", async () => {
    const short = await withCard({}, {}, getLayout);
    const long = await withCard({ title: longTitle }, {}, getLayout);

    expect(short.lines).toBe(1);
    expect(long.lines).toBe(3);
    expect(long.titleSize).toBeLessThan(short.titleSize);
  });

  it("photographs the card after the title has its final size", async () => {
    const outputDir = await mkdtemp(path.join(os.tmpdir(), "og-cards-plain-"));

    try {
      const [{ outputPath }] = await generateOpenGraphCards({
        outputDir,
        launchOptions,
        cards: [{ ...card, id: "long", title: longTitle }],
      });
      const expected = await withCard({ title: longTitle }, {}, (page) => page.screenshot());

      expect((await readFile(outputPath)).equals(expected)).toBe(true);
    } finally {
      await rm(outputDir, { recursive: true, force: true });
    }
  });

  it("makes the title smaller when the rest of the card needs the space", async () => {
    const { content, details, summary } = await withCard(
      {
        title: "Everything needed for the release is ready",
        meta: [{ label: "Version", value: "2.4.0" }],
        badge: "Stable",
      },
      { safeZone: { block: 120 } },
      getLayout,
    );

    expect(details.bottom).toBeLessThanOrEqual(content.bottom + 1);
    expect(details.bottom).toBeLessThan(summary.top);
  });

  it("shortens the description before a short title loses most of its size", async () => {
    const logo = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"/>')}`;
    const { content, details, titleSize } = await withCard(
      {
        title: "Release notes",
        description: "A description that is long enough to need a second line. ".repeat(3),
        meta: [{ label: "Version", value: "2.4.0" }],
        status: { label: "Ready", detail: "All checks passed" },
        badge: "Stable",
      },
      {},
      getLayout,
      { ...images, brand: logo, support: [{ name: "Astro", detail: "Supported" }] },
    );

    expect(titleSize).toBeGreaterThan(50);
    expect(details.bottom).toBeLessThanOrEqual(content.bottom + 1);
  });

  it("treats a title size from the options as the largest size", async () => {
    const fontSizes = { title: 56 };
    const short = await withCard({}, { fontSizes }, getLayout);
    const long = await withCard({ title: longTitle }, { fontSizes }, getLayout);

    expect(short.titleSize).toBe(56);
    expect(long.titleSize).toBeLessThan(56);
  });

  it("makes a long word smaller before it breaks the word", async () => {
    const { lines } = await withCard(
      { title: "Donaudampfschifffahrtsgesellschaftskapitänsmütze" },
      {},
      getLayout,
    );

    expect(lines).toBe(1);
  });

  it("keeps both lines of the description when a word has to break", async () => {
    const { details } = await withCard(
      {
        title: "W".repeat(60),
        description: "A description that is long enough to need a second line. ".repeat(3),
      },
      {},
      getLayout,
    );

    // One line is 42 pixels high, and the space above it 18.
    expect(details.height).toBeGreaterThan(90);
  });

  it("keeps the content inside the safe zone", async () => {
    const { content } = await withCard(
      { safeZone: { inline: 200 } },
      { safeZone: { block: "5rem", inline: 100 } },
      getLayout,
    );

    expect(content).toMatchObject({ top: 80, left: 200, right: 1000 });
  });
});

describe("accent bar of the plain visualizer", () => {
  it("goes away without changing the color of the status label", async () => {
    const theme = { accent: "rgb(255, 0, 0)" };
    const inspect = (page) =>
      page.evaluate(() => ({
        bar: getComputedStyle(document.querySelector(".card"), "::before").content,
        label: getComputedStyle(document.querySelector(".status-label")).color,
      }));
    const status = { label: "Published" };

    expect(await withCard({ theme, status }, {}, inspect)).toEqual({
      bar: '""',
      label: theme.accent,
    });
    expect(await withCard({ theme, status, accentBar: false }, {}, inspect)).toEqual({
      bar: "none",
      label: theme.accent,
    });
  });
});
