import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { generateOpenGraphCards } from "@schalkneethling/opengraph-cards-maker";
import papercraft from "../../src/index.js";

let dir;
const launchOptions = process.env.OG_CARDS_CHROMIUM
  ? { executablePath: process.env.OG_CARDS_CHROMIUM }
  : undefined;

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "og-cards-browser-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function generate(source, { cacheDir = "cache", ...options } = {}) {
  await writeFile(path.join(dir, "scene.js"), source);

  return generateOpenGraphCards({
    outputDir: path.join(dir, "out"),
    baseDir: dir,
    visualizer: papercraft({ samples: 2, cacheDir }),
    launchOptions,
    cards: [{ id: "card", title: "Card", visual: { scene: "scene.js" } }],
    ...options,
  });
}

const simpleScene = `
export const alt = "One word cut from paper";
export default ({ kit }) => {
  kit.backdrop(kit.palette.blue);
  kit.headline([{ text: "Hi", layer: kit.palette.red }]);
};
`;

describe("scene rendering", () => {
  it("writes a PNG at the card size and returns the alternative text", async () => {
    const [result] = await generate(simpleScene);
    const png = await readFile(result.outputPath);

    expect(result.alt).toBe("One word cut from paper");
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it("renders the same bytes twice without the cache", async () => {
    const [first] = await generate(simpleScene, { cacheDir: false });
    const before = await readFile(first.outputPath);
    const [second] = await generate(simpleScene, { cacheDir: false });

    expect((await readFile(second.outputPath)).equals(before)).toBe(true);
  });

  it("reuses a cached render, including its alternative text", async () => {
    await generate(simpleScene);
    const cached = (await readdir(path.join(dir, "cache"))).find((name) => name.endsWith(".png"));
    const marked = Buffer.concat([
      await readFile(path.join(dir, "cache", cached)),
      Buffer.from("!"),
    ]);
    await writeFile(path.join(dir, "cache", cached), marked);

    const [result] = await generate(simpleScene);

    expect((await readFile(result.outputPath)).equals(marked)).toBe(true);
    expect(result.alt).toBe("One word cut from paper");
  });

  it.each([
    ["empty metadata", ".json", ""],
    ["metadata without alternative text", ".json", "null"],
    ["an empty picture", ".png", ""],
  ])("renders again when the cache holds %s", async (_, extension, contents) => {
    const [first] = await generate(simpleScene);
    const picture = await readFile(first.outputPath);
    const cacheDir = path.join(dir, "cache");
    const damaged = (await readdir(cacheDir)).find((name) => name.endsWith(extension));
    await writeFile(path.join(cacheDir, damaged), contents);

    const [result] = await generate(simpleScene);

    expect(result.alt).toBe("One word cut from paper");
    expect((await readFile(result.outputPath)).equals(picture)).toBe(true);
    expect((await readFile(path.join(cacheDir, damaged))).length).toBeGreaterThan(4);
    expect(await readdir(cacheDir)).toHaveLength(2);
  });

  it("renders the source it read, even if the file changes while Chromium opens", async () => {
    const scenes = papercraft({ samples: 2, cacheDir: "cache" });
    const editDuringLaunch = {
      name: "edit-during-launch",
      render: (context) =>
        scenes.render({
          ...context,
          browser: async () => {
            const edited = simpleScene.replace("One word", "Another word");
            await writeFile(path.join(dir, "scene.js"), edited);
            return context.browser();
          },
        }),
    };

    const [result] = await generate(simpleScene, { visualizer: editDuringLaunch });

    expect(result.alt).toBe("One word cut from paper");
  });

  it("mixes scenes and plain cards in one run", async () => {
    const results = await generate(simpleScene, {
      cards: [
        { id: "scene", title: "Scene", visual: { scene: "scene.js" } },
        { id: "plain", title: "Plain", description: "Words" },
      ],
    });

    expect(results.map(({ id, alt }) => [id, alt])).toEqual([
      ["scene", "One word cut from paper"],
      ["plain", undefined],
    ]);
  });

  it("names the scene file when the scene throws", async () => {
    await expect(
      generate(`export default () => { throw new Error("no paper left"); };`),
    ).rejects.toThrow(/scene\.js.*no paper left/s);
  });

  it("rejects headline characters the display font cannot draw", async () => {
    await expect(
      generate(`export default ({ kit }) => kit.headline([{ text: "你好" }]);`),
    ).rejects.toThrow(/cannot draw "你"/);
  });

  it("refuses WebSocket connections from scenes", async () => {
    let upgrades = 0;
    const server = http.createServer();
    server.on("upgrade", (request, socket) => {
      upgrades += 1;
      socket.destroy();
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

    try {
      await generate(
        `export default async ({ kit }) => {
        kit.backdrop(kit.palette.blue);
        await new Promise((resolve) => {
          const socket = new WebSocket("ws://127.0.0.1:${server.address().port}/");
          socket.onclose = resolve;
        });
      };`,
        {
          // Chromium blocks pages from reaching localhost, which would hide a missing guard.
          launchOptions: {
            ...launchOptions,
            args: [
              "--disable-features=LocalNetworkAccessChecks,LocalNetworkAccessChecksWebSockets",
            ],
          },
        },
      );
    } finally {
      server.close();
    }

    expect(upgrades).toBe(0);
  });

  it("renders custom materials that have no color", async () => {
    const [result] = await generate(
      `export default ({ kit }) => kit.backdrop(new kit.THREE.MeshNormalMaterial());`,
    );

    expect((await readFile(result.outputPath)).length).toBeGreaterThan(0);
  });

  it("keeps long headlines within the requested width", async () => {
    await generate(`export default ({ kit }) => {
      kit.headline([{ text: "W".repeat(100) }], { maxWidth: 2 });
      const bounds = new kit.THREE.Box3().setFromObject(kit.scene);
      const width = bounds.max.x - bounds.min.x;
      if (width > 2.1) throw new Error("headline is " + width + " wide");
    };`);
  });

  it("blocks network access from scenes", async () => {
    await expect(
      generate(`export default async () => { await fetch("https://example.com/"); };`),
    ).rejects.toThrow(/Failed to fetch/);
  });
});
