import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/browser/**/*.browser.js", "packages/*/test/browser/**/*.browser.js"],
    testTimeout: 60_000,
  },
});
