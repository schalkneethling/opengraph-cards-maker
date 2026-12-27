import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { renderCardDocument } from "../../src/index.js";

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
