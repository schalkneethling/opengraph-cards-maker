import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createArticleCard,
  createCardsFromContentFiles,
  createMissingChromiumError,
  escapeHTML,
  fileToDataUrl,
  getContentFiles,
  isMissingChromiumError,
  playwrightChromiumCiInstallCommand,
  parseFrontmatter,
  playwrightChromiumInstallCommand,
  renderCardDocument,
  resolveCardImages,
  slugify,
} from "../src/index.js";

const tempDirs = [];

async function makeTempDir() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "og-cards-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("content helpers", () => {
  it("escapes HTML-sensitive characters used in rendered card text", () => {
    expect(escapeHTML(`<script data-name="x">&</script>`)).toBe(
      "&lt;script data-name=&quot;x&quot;&gt;&amp;&lt;/script&gt;",
    );
  });

  it("slugifies titles into stable filenames", () => {
    expect(slugify("  Ship: Open Graph Cards!  ")).toBe("ship-open-graph-cards");
    expect(slugify("---Ship -- it---")).toBe("ship-it");
    expect(slugify("-".repeat(50))).toBe("");
  });

  it("parses YAML frontmatter and ignores files without it", () => {
    expect(parseFrontmatter("---\ntitle: Hello\ndescription: World\n---\nBody")).toEqual({
      title: "Hello",
      description: "World",
    });
    expect(parseFrontmatter("# No frontmatter")).toBeNull();
  });

  it("finds supported content files recursively in sorted order", async () => {
    const root = await makeTempDir();
    await mkdir(path.join(root, "nested"));
    await writeFile(path.join(root, "b.md"), "");
    await writeFile(path.join(root, "a.txt"), "");
    await writeFile(path.join(root, "nested", "a.mdx"), "");

    expect(await getContentFiles(root)).toEqual([
      path.join(root, "b.md"),
      path.join(root, "nested", "a.mdx"),
    ]);
  });
});

describe("card creation from content", () => {
  it("creates cards from frontmatter and records skipped files", async () => {
    const root = await makeTempDir();
    await writeFile(
      path.join(root, "ready.md"),
      "---\ntitle: Ready\ndescription: Good to ship\n---\n",
    );
    await writeFile(path.join(root, "draft.md"), "---\ntitle: Draft\n---\n");
    await writeFile(path.join(root, "plain.md"), "# Missing frontmatter");

    const cards = await createCardsFromContentFiles({
      contentDir: root,
      eyebrow: "Docs",
      getMeta: ({ frontmatter }) => [{ label: "Title", value: frontmatter.title }],
    });

    expect([...cards]).toEqual([
      {
        id: "ready",
        eyebrow: "Docs",
        title: "Ready",
        description: "Good to ship",
        cardText: null,
        background: undefined,
        meta: [{ label: "Title", value: "Ready" }],
      },
    ]);
    expect(cards.skipped).toEqual([
      {
        file: path.join(root, "draft.md"),
        reason: "missing title or description",
      },
      {
        file: path.join(root, "plain.md"),
        reason: "missing frontmatter",
      },
    ]);
  });

  it("passes the visual settings in frontmatter along for the visualizer", async () => {
    const root = await makeTempDir();
    await writeFile(
      path.join(root, "post.md"),
      "---\ntitle: Post\ndescription: Words\nvisual:\n  scene: scenes/post.js\n---\n",
    );

    const [card] = await createCardsFromContentFiles({ contentDir: root });

    expect(card.visual).toEqual({ scene: "scenes/post.js" });
  });

  it("uses ogCardText instead of frontmatter title and description", async () => {
    const root = await makeTempDir();
    await writeFile(
      path.join(root, "override.md"),
      [
        "---",
        "title: Page title",
        "description: Page description",
        "ogCardText: Custom card copy for sharing.",
        "---",
        "",
      ].join("\n"),
    );
    await writeFile(
      path.join(root, "only-override.md"),
      "---\nogCardText: Standalone card copy.\n---\n",
    );

    const cards = await createCardsFromContentFiles({
      contentDir: root,
    });

    expect([...cards]).toEqual([
      {
        id: "only-override",
        eyebrow: undefined,
        title: undefined,
        description: undefined,
        cardText: "Standalone card copy.",
        background: undefined,
        meta: [],
      },
      {
        id: "override",
        eyebrow: undefined,
        title: "Page title",
        description: "Page description",
        cardText: "Custom card copy for sharing.",
        background: undefined,
        meta: [],
      },
    ]);
    expect(cards.skipped).toEqual([]);
  });

  it("ignores empty or non-string ogCardText values", async () => {
    const root = await makeTempDir();
    await writeFile(
      path.join(root, "empty.md"),
      '---\ntitle: Empty\ndescription: Falls back\nogCardText: "   "\n---\n',
    );
    await writeFile(
      path.join(root, "number.md"),
      "---\ntitle: Number\ndescription: Also falls back\nogCardText: 42\n---\n",
    );

    const cards = await createCardsFromContentFiles({
      contentDir: root,
    });

    expect([...cards]).toEqual([
      {
        id: "empty",
        eyebrow: undefined,
        title: "Empty",
        description: "Falls back",
        cardText: null,
        background: undefined,
        meta: [],
      },
      {
        id: "number",
        eyebrow: undefined,
        title: "Number",
        description: "Also falls back",
        cardText: null,
        background: undefined,
        meta: [],
      },
    ]);
  });

  it("uses frontmatter background source overrides before the shared background", async () => {
    const root = await makeTempDir();
    await writeFile(
      path.join(root, "specific.md"),
      [
        "---",
        "title: Specific",
        "description: Uses a page-specific background",
        "background:",
        "  src: src/assets/open-graph/specific.png",
        "---",
        "",
      ].join("\n"),
    );
    await writeFile(
      path.join(root, "shared.md"),
      "---\ntitle: Shared\ndescription: Uses the shared background\n---\n",
    );

    const cards = await createCardsFromContentFiles({
      contentDir: root,
      backgroundSrc: "src/assets/open-graph/default.png",
    });

    expect([...cards]).toEqual([
      {
        id: "shared",
        eyebrow: undefined,
        title: "Shared",
        description: "Uses the shared background",
        cardText: null,
        background: { src: "src/assets/open-graph/default.png" },
        meta: [],
      },
      {
        id: "specific",
        eyebrow: undefined,
        title: "Specific",
        description: "Uses a page-specific background",
        cardText: null,
        background: {
          src: "src/assets/open-graph/specific.png",
        },
        meta: [],
      },
    ]);
  });
});

describe("image handling and rendering", () => {
  it("converts local image files to data URLs", async () => {
    const root = await makeTempDir();
    const imagePath = path.join(root, "icon.svg");
    await writeFile(imagePath, "<svg></svg>");

    expect(await fileToDataUrl(imagePath)).toBe("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=");
  });

  it.each([
    [".svg", "image/svg+xml"],
    [".png", "image/png"],
    [".jpg", "image/jpeg"],
    [".jpeg", "image/jpeg"],
    [".webp", "image/webp"],
    [".avif", "image/avif"],
    [".WEBP", "image/webp"],
    [".unknown", "application/octet-stream"],
  ])("embeds a %s file as %s", async (extension, mimeType) => {
    const imagePath = path.join(await makeTempDir(), `image${extension}`);
    await writeFile(imagePath, "image");

    expect(await fileToDataUrl(imagePath)).toBe(`data:${mimeType};base64,aW1hZ2U=`);
  });

  it("refuses insecure image URLs unless explicitly allowed", async () => {
    await expect(
      resolveCardImages({ background: { src: "http://example.com/card.png" } }, {}),
    ).rejects.toThrow("Refusing insecure image URL");

    await expect(
      resolveCardImages(
        { background: { src: "http://example.com/card.png" } },
        { allowHttpImages: true },
      ),
    ).resolves.toMatchObject({
      background: "http://example.com/card.png",
    });
  });

  it("renders escaped card content and selected layout state", () => {
    const html = renderCardDocument(
      {
        title: `Hello <World>`,
        description: `Launch "soon" & safely`,
        eyebrow: "Release",
        badge: "Beta",
        meta: [{ label: "Status", value: "Ready" }],
        status: { label: "Green", detail: "All checks pass" },
        support: [{ name: "Astro", detail: "Supported" }],
      },
      { brand: "", background: "", status: "", support: [] },
    );

    expect(html).toContain("content-align-full-width");
    expect(html).toContain("Hello &lt;World&gt;");
    expect(html).toContain("Launch &quot;soon&quot; &amp; safely");
    expect(html).toContain('<span class="badge">Beta</span>');
    expect(html).toContain("<strong>Ready</strong>");
  });

  it("renders cardText instead of title and description", () => {
    const html = renderCardDocument(
      {
        title: "Page title",
        description: "Page description",
        cardText: "Custom card copy",
      },
      { brand: "", background: "", status: "", support: [] },
    );

    expect(html).toContain("Custom card copy");
    expect(html).not.toContain("Page title");
    expect(html).not.toContain("Page description");
  });

  it("renders global and card-level font size overrides", () => {
    const html = renderCardDocument(
      {
        title: "Custom sizing",
        description: "Uses per-card title sizing",
        fontSizes: {
          title: 48,
          statusDetail: "0.875rem",
        },
        status: {
          label: "Discouraged",
          detail: "Long status content",
        },
      },
      { brand: "", background: "", status: "", support: [] },
      undefined,
      {
        fontSizes: {
          title: 56,
          description: "1.25rem",
        },
      },
    );

    expect(html).toContain("--font-size-title: 48px");
    expect(html).toContain("--font-size-description: 1.25rem");
    expect(html).toContain("--font-size-status-detail: 0.875rem");
    expect(html).not.toContain("--font-size-title: 56px");
  });

  it("rejects unsafe font size overrides", () => {
    expect(() =>
      renderCardDocument(
        {
          title: "Unsafe sizing",
          description: "Nope",
          fontSizes: {
            title: "1rem; color: red",
          },
        },
        { brand: "", background: "", status: "", support: [] },
      ),
    ).toThrow("Invalid font size for title");
  });

  it("rejects zero font size overrides", () => {
    expect(() =>
      renderCardDocument(
        {
          title: "Zero sizing",
          description: "Nope",
          fontSizes: {
            title: "0px",
          },
        },
        { brand: "", background: "", status: "", support: [] },
      ),
    ).toThrow("Invalid font size for title");

    expect(() =>
      renderCardDocument(
        {
          title: "Zero sizing",
          description: "Nope",
          fontSizes: {
            description: "0.0rem",
          },
        },
        { brand: "", background: "", status: "", support: [] },
      ),
    ).toThrow("Invalid font size for description");
  });

  it("rejects unknown font size keys", () => {
    expect(() =>
      renderCardDocument(
        {
          title: "Unknown sizing",
          description: "Nope",
          fontSizes: {
            headline: "1rem",
          },
        },
        { brand: "", background: "", status: "", support: [] },
      ),
    ).toThrow('Unknown font size key "headline"');
  });
});

describe("layout options", () => {
  const render = (card, options) =>
    renderCardDocument(
      { title: "Title", description: "Description", ...card },
      { brand: "", background: "", status: "", support: [] },
      undefined,
      options,
    );

  it("prefers the vertical alignment of the card over the global one", () => {
    const html = render({ verticalAlign: "end" }, { verticalAlign: "center" });

    expect(html).toMatch(/class="card [^"]*vertical-align-end/);
  });

  it("shows the accent bar unless the card or the global options remove it", () => {
    const bar = /class="card [^"]*has-accent-bar/;

    expect(render({})).toMatch(bar);
    expect(render({ accentBar: false })).not.toMatch(bar);
    expect(render({}, { accentBar: false })).not.toMatch(bar);
    expect(render({ accentBar: true }, { accentBar: false })).toMatch(bar);
  });

  it("treats null as not set", () => {
    const html = render(
      { accentBar: null, verticalAlign: null, safeZone: { block: null } },
      { safeZone: { block: 10 } },
    );

    expect(html).toMatch(/class="card [^"]*vertical-align-space-between has-accent-bar"/);
    expect(html).toContain("--spacing-safe-zone-block: 10px");
    expect(render({ safeZone: { inline: null } })).not.toContain("inline: null");
  });

  it("explains what is wrong with a layout option", () => {
    expect(() => render({ verticalAlign: "middle" })).toThrow("Invalid verticalAlign: middle");
    expect(() => render({ accentBar: "false" })).toThrow("Invalid accentBar: false");
    expect(() => render({ safeZone: "4rem" })).toThrow("Invalid safeZone: 4rem");
    expect(() => render({ safeZone: { top: 10 } })).toThrow('Unknown safe zone key "top"');
    expect(() => render({ safeZone: { block: -1 } })).toThrow("Invalid safe zone for block");
    expect(() => render({ safeZone: { inline: "1rem; color: red" } })).toThrow(
      "Invalid safe zone for inline",
    );
  });

  it("passes the layout options of a card through createArticleCard", () => {
    const options = { accentBar: false, verticalAlign: "end", safeZone: { block: 0 } };

    expect(createArticleCard({ title: "Title", ...options })).toMatchObject(options);
  });
});

describe("font option", () => {
  function renderWithFont(font) {
    return renderCardDocument(
      { title: "Title", description: "Description" },
      { brand: "", background: "", status: "", support: [] },
      undefined,
      { font },
    );
  }

  async function makeFontFile(name, content = "wOF2") {
    const file = path.join(await makeTempDir(), name);
    await writeFile(file, content);
    return file;
  }

  it("embeds each font file with its format, weight, and style", async () => {
    const html = renderWithFont({
      family: "Acme Sans",
      files: [
        { src: await makeFontFile("acme.woff2"), weight: "100 900" },
        { src: await makeFontFile("acme-italic.ttf", "true"), style: "italic" },
      ],
    });

    expect(html).toContain('--font-body-family: "Acme Sans", system-ui, sans-serif;');
    expect(html).toContain('url(data:font/woff2;base64,d09GMg==) format("woff2")');
    expect(html).toContain("font-weight: 100 900;");
    expect(html).toContain('url(data:font/ttf;base64,dHJ1ZQ==) format("truetype")');
    expect(html).toContain("font-style: italic;");
    expect(html).not.toContain("Inter Variable");
  });

  it("keeps a family name from ending the style sheet", async () => {
    const src = await makeFontFile("acme.woff2");

    expect(renderWithFont({ family: "</style><script>", files: [{ src }] })).not.toContain(
      "</style><script>",
    );
  });

  it("rejects a file that is not a font", async () => {
    const src = await makeFontFile("acme.woff2", "<!doctype html>");

    expect(() => renderWithFont({ family: "Acme", files: [{ src }] })).toThrow(
      "Not a valid .woff2 font file",
    );
  });

  it("explains what is wrong with a font", async () => {
    const src = await makeFontFile("acme.woff2");
    const family = "Acme";

    expect(() => renderWithFont({ files: [{ src }] })).toThrow("needs a family name");
    expect(() => renderWithFont({ family })).toThrow("needs a files array");
    expect(() => renderWithFont({ family, files: [{}] })).toThrow("needs a src");
    expect(() => renderWithFont({ family, files: [null] })).toThrow("needs a src");
    expect(() => renderWithFont({ family, files: [{ src: "acme.eot" }] })).toThrow(
      "Unsupported font file: acme.eot",
    );
    expect(() => renderWithFont({ family, files: [{ src, weight: "400; }" }] })).toThrow(
      "Invalid font weight",
    );
    expect(() => renderWithFont({ family, files: [{ src, style: "slanted" }] })).toThrow(
      "Invalid font style",
    );
  });
});

describe("Playwright browser diagnostics", () => {
  it("recognizes the common missing-browser launch error", () => {
    expect(
      isMissingChromiumError(
        new Error(
          "browserType.launch: Executable doesn't exist at /Users/example/Library/Caches/ms-playwright/chromium/chrome-mac/Chromium.app/Contents/MacOS/Chromium",
        ),
      ),
    ).toBe(true);
  });

  it("creates a short actionable install error", () => {
    const error = createMissingChromiumError(new Error("Executable doesn't exist"));

    expect(error.name).toBe("MissingPlaywrightChromiumError");
    expect(error.message).toContain("Playwright Chromium is not available");
    expect(error.message).toContain(playwrightChromiumInstallCommand);
    expect(error.message).toContain(playwrightChromiumCiInstallCommand);
    expect(error.message).toContain("GitHub Actions");
  });
});
