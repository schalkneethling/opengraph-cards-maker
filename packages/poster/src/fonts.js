// Inter as one style sheet with the font files inside it. The poster then looks the same
// on every machine. Each file has a unicode-range, so Chromium decodes only what it needs.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const weights = [500, 900];

function embedWeight(weight) {
  const file = fileURLToPath(import.meta.resolve(`@fontsource/inter/${weight}.css`));
  const css = readFileSync(file, "utf8");

  return css.replace(/src:[^;]*;/g, (source) => {
    const [, woff2] = source.match(/url\(\.\/files\/([^)]+\.woff2)\)/);
    const font = fileURLToPath(import.meta.resolve(`@fontsource/inter/files/${woff2}`));

    return `src: url(data:font/woff2;base64,${readFileSync(font, "base64")}) format("woff2");`;
  });
}

let fontFaces;

export function getFontFaces() {
  return (fontFaces ??= weights.map(embedWeight).join("\n"));
}
