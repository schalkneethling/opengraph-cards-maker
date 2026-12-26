import { describe, expect, it } from "vitest";
import poster from "../src/index.js";

const context = {
  card: {
    id: "a",
    title: "Shared First",
    description: "Bounded queries.",
    eyebrow: "example.com",
  },
  size: { width: 1200, height: 630 },
  deviceScaleFactor: 1,
  baseDir: "/site",
};

// Stands in for Chromium. The browser tests cover the real measurement.
function createBrowser(result = { titleSize: 200 }) {
  const calls = { opened: [], documents: 0, closed: 0 };
  const page = {
    setContent: async () => {
      calls.documents += 1;
    },
    evaluate: async () => {
      // Options are checked on the empty page, and the title is measured in the document.
      if (calls.documents && result instanceof Error) {
        throw result;
      }

      return calls.documents ? result.titleSize : result.invalidOption;
    },
    close: async () => {
      calls.closed += 1;
    },
  };

  return {
    calls,
    browser: async () => ({
      newPage: async (options) => {
        calls.opened.push(options);
        return page;
      },
    }),
  };
}

function render({ options, card, result, ...rest } = {}) {
  const { browser } = createBrowser(result);
  return poster(options).render({
    ...context,
    ...rest,
    card: { ...context.card, ...card },
    browser,
  });
}

describe("poster text", () => {
  it("shows the title, description, and site name, and describes the card", async () => {
    const { html, alt } = await render();

    expect(html).toMatch(/<h1[^>]*>Shared First<\/h1>/);
    expect(html).toContain("Bounded queries.");
    expect(html).toContain("example.com");
    expect(alt).toBe("Poster with the title Shared First.");
  });

  it("prefers the card text and leaves out the description, as the plain visualizer does", async () => {
    const { html, alt } = await render({ card: { cardText: "Only text" } });

    expect(html).toMatch(/<h1[^>]*>Only text<\/h1>/);
    expect(html).not.toContain("Bounded queries.");
    expect(alt).toBe("Poster with the title Only text.");
  });

  it("uses siteName when there is no eyebrow, as the plain visualizer does", async () => {
    const { html } = await render({ card: { eyebrow: undefined, siteName: "site.example" } });

    expect(html).toContain("site.example");
  });

  it("escapes text from the card", async () => {
    const { html } = await render({
      card: { title: "<b>1</b>", description: "<i>2</i>", eyebrow: "<u>3</u>" },
    });

    expect(html).not.toMatch(/<[biu]>/);
    expect(html).toContain("&lt;b&gt;1&lt;/b&gt;");
  });

  it("accepts a title that YAML reads as a number", async () => {
    expect((await render({ card: { title: 1984 } })).html).toMatch(/<h1[^>]*>1984<\/h1>/);
  });

  it("leaves out the footer when it would be empty", async () => {
    const { html } = await render({ card: { description: undefined, eyebrow: undefined } });

    expect(html).not.toContain("<footer>");
  });

  it.each([undefined, null, "", "  "])("rejects the title %j", async (title) => {
    await expect(render({ card: { title } })).rejects.toThrow('Card "a" needs a title');
  });
});

describe("title spacing", () => {
  it.each(["Shared First", "Édition nº 3: Ελλάδα", "Привет, мир!"])(
    "sets %j tightly",
    async (title) => {
      expect((await render({ card: { title } })).html).toContain('<h1 class="tight"');
    },
  );

  it.each(["كيفية إنشاء", "オープングラフ", "Learn 日本語"])(
    "leaves %j its normal spacing, because its letters would touch",
    async (title) => {
      expect((await render({ card: { title } })).html).toMatch(/<h1 dir="auto">/);
    },
  );
});

describe("poster options", () => {
  it("puts the colors, font, and language in the document", async () => {
    const options = {
      accent: "#0a7d5a",
      ink: "navy",
      paper: "white",
      fontFamily: "Georgia, serif",
      lang: "af",
    };
    const { html } = await render({ options });

    expect(html).toContain("--accent: #0a7d5a;");
    expect(html).toContain("--ink: navy;");
    expect(html).toContain("--paper: white;");
    expect(html).toContain("--font-family: Georgia, serif;");
    expect(html).toContain('<html lang="af">');
  });

  it("names the options that CSS does not understand", async () => {
    const result = { titleSize: 200, invalidOption: "accent" };

    await expect(render({ options: { accent: "orangeish" }, result })).rejects.toThrow(
      'Poster option "accent" is not valid CSS: orangeish',
    );
  });
});

describe("poster fonts", () => {
  it("embeds them, so the card needs no installed font and no network", async () => {
    const { html } = await render();
    const urls = html.match(/url\([^)]{0,30}/g);

    expect(urls.length).toBeGreaterThan(0);
    expect(urls.every((url) => url.startsWith("url(data:font/woff2;base64,"))).toBe(true);
  });
});

describe("title measurement", () => {
  it("writes the measured size into the document", async () => {
    const { html } = await render({ result: { titleSize: 123 } });

    expect(html).toContain("--title-size: 123px;");
  });

  it("names the card whose title does not fit", async () => {
    const result = { titleSize: null };

    await expect(render({ result })).rejects.toThrow(
      'The title of card "a" is too long for a poster',
    );
  });

  it("measures at the size and pixel density of the card", async () => {
    const { browser, calls } = createBrowser();
    await poster().render({ ...context, deviceScaleFactor: 2, browser });

    expect(calls.opened).toEqual([{ viewport: context.size, deviceScaleFactor: 2 }]);
  });

  it("does not open a document with options that are not valid", async () => {
    const { browser, calls } = createBrowser({ titleSize: 200, invalidOption: "ink" });

    await expect(poster().render({ ...context, browser })).rejects.toThrow('"ink"');
    expect(calls).toMatchObject({ documents: 0, closed: 1 });
  });

  it("closes its page, even when measuring fails", async () => {
    const { browser, calls } = createBrowser(new Error("Page crashed"));

    await expect(poster().render({ ...context, browser })).rejects.toThrow("Page crashed");
    expect(calls).toMatchObject({ documents: 1, closed: 1 });
  });
});
