import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generateOpenGraphCards } from "@schalkneethling/opengraph-cards-maker";
import poster from "../../src/index.js";

const launchOptions = process.env.OG_CARDS_CHROMIUM
  ? { executablePath: process.env.OG_CARDS_CHROMIUM }
  : undefined;
const size = { width: 1200, height: 630 };
const card = {
  id: "card",
  title: "Shared First",
  description: "Write the styles every width shares once.",
  eyebrow: "example.com",
};

let browser;

beforeAll(async () => {
  browser = await chromium.launch(launchOptions);
});

afterAll(async () => {
  await browser?.close();
});

// Opens the finished document and reads where its parts ended up.
async function getLayout(input, { cardSize = size, options } = {}) {
  const { html } = await poster(options).render({
    card: { ...card, ...input },
    size: cardSize,
    deviceScaleFactor: 1,
    browser: async () => browser,
  });
  const page = await browser.newPage({ viewport: cardSize });

  try {
    await page.setContent(html, { waitUntil: "load" });

    return await page.evaluate(async () => {
      await document.fonts.ready;
      const title = document.querySelector("h1");
      const description = document.querySelector(".description");
      const text = document.createRange();
      text.selectNodeContents(title);
      const lineTops = new Set([...text.getClientRects()].map(({ top }) => Math.round(top)));

      return {
        titleSize: parseFloat(getComputedStyle(title).fontSize),
        titleRight: title.getBoundingClientRect().left + title.scrollWidth,
        titleBottom: title.getBoundingClientRect().bottom,
        lines: lineTops.size,
        footerTop: document.querySelector("footer")?.getBoundingClientRect().top,
        footerBottom: document.querySelector("footer")?.getBoundingClientRect().bottom,
        descriptionOverflow: description ? description.scrollWidth - description.clientWidth : 0,
        siteRight: document.querySelector(".site")?.getBoundingClientRect().right,
        loadedFonts: [...document.fonts].filter(({ status }) => status === "loaded").length,
      };
    });
  } finally {
    await page.close();
  }
}

describe("poster layout", () => {
  it("fills the card with a short title, over more than one line", async () => {
    const layout = await getLayout({});

    expect(layout.titleSize).toBeGreaterThan(200);
    expect(layout.lines).toBe(2);
    expect(layout.loadedFonts).toBeGreaterThan(0);
  });

  it.each([
    ["one short word", "1984"],
    ["a sentence", "Opening and Closing Dialogs Without JavaScript Using HTML Invoker Commands"],
    ["one very long word", "Rindfleischetikettierungsüberwachungsaufgabenübertragungsgesetz"],
    ["a script without spaces", "ウェブサイトのためのオープングラフカードを作成する方法"],
    ["a script that runs right to left", "كيفية إنشاء بطاقات المشاركة لموقعك"],
    ["a paragraph", "Everything on this card is one title. ".repeat(12)],
  ])("keeps %s inside the card and above the footer", async (_, title) => {
    const layout = await getLayout({ title });

    expect(layout.titleRight).toBeLessThanOrEqual(size.width - 48);
    expect(layout.titleBottom).toBeLessThanOrEqual(layout.footerTop);
    expect(layout.footerBottom).toBeLessThanOrEqual(size.height);
  });

  it("keeps long footer text inside the card", async () => {
    const layout = await getLayout({
      description: "A description that goes on for far too long. ".repeat(20),
      eyebrow: "a-very-long-site-name.".repeat(6) + "example.com",
    });

    expect(layout.siteRight).toBeLessThanOrEqual(size.width - 48);
    expect(layout.footerBottom).toBeLessThanOrEqual(size.height);
    expect(layout.titleSize).toBeGreaterThan(150);
  });

  it("breaks a long word in the description, so that it is not cut without an ellipsis", async () => {
    const layout = await getLayout({ description: `https://example.com/${"path".repeat(60)}` });

    expect(layout.descriptionOverflow).toBe(0);
  });

  it("rejects a title that would be too small to read", async () => {
    await expect(getLayout({ title: "W".repeat(500) })).rejects.toThrow(
      'The title of card "card" is too long for a poster',
    );
  });

  it("scales with the size of the card", async () => {
    const normal = await getLayout({});
    const double = await getLayout({}, { cardSize: { width: 2400, height: 1260 } });

    expect(Math.abs(double.titleSize - normal.titleSize * 2)).toBeLessThanOrEqual(2);
  });

  it.each([
    ["ink", "red</style><h1>"],
    // A string can hold any text, so this one is valid CSS.
    ["fontFamily", '"Inter</style><h1>"'],
  ])("rejects a value of %s that would close the style sheet", async (option, value) => {
    await expect(getLayout({}, { options: { [option]: value } })).rejects.toThrow(
      `Poster option "${option}" is not valid`,
    );
  });

  it("rejects a color that Chromium does not understand", async () => {
    await expect(getLayout({}, { options: { ink: "blackish" } })).rejects.toThrow(
      'Poster option "ink" is not valid CSS: blackish',
    );
  });
});

describe("poster cards", () => {
  it("writes the same PNG twice, and returns the alternative text", async () => {
    const outputDir = await mkdtemp(path.join(os.tmpdir(), "og-cards-poster-"));

    try {
      const results = await generateOpenGraphCards({
        outputDir,
        visualizer: poster(),
        launchOptions,
        cards: [card, { ...card, id: "again" }],
      });
      const [first, second] = await Promise.all(
        results.map(({ outputPath }) => readFile(outputPath)),
      );

      expect(results[0].alt).toBe("Poster with the title Shared First.");
      expect([first.readUInt32BE(16), first.readUInt32BE(20)]).toEqual([1200, 630]);
      expect(second.equals(first)).toBe(true);
    } finally {
      await rm(outputDir, { recursive: true, force: true });
    }
  });
});
