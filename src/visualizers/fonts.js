// The fonts of the plain look. They travel inside the document, so a card looks the same on
// every machine that builds it.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const bundledFamily = "Inter Variable";

const fontFormats = {
  ".otf": { mimeType: "font/otf", format: "opentype", signatures: ["OTTO", "\0\x01\0\0"] },
  ".ttf": { mimeType: "font/ttf", format: "truetype", signatures: ["\0\x01\0\0", "true"] },
  ".woff": { mimeType: "font/woff", format: "woff", signatures: ["wOFF"] },
  ".woff2": { mimeType: "font/woff2", format: "woff2", signatures: ["wOF2"] },
};

// One weight, or the range of a variable font.
const weightPattern = /^\d{1,4}(?: \d{1,4})?$/;
const styles = ["normal", "italic"];

function renderFontSource(file) {
  const extension = path.extname(file).toLowerCase();
  const fontFormat = fontFormats[extension];

  if (!fontFormat) {
    const supported = Object.keys(fontFormats).join(", ");
    throw new Error(`Unsupported font file: ${file}. Supported formats: ${supported}.`);
  }

  const { mimeType, format, signatures } = fontFormat;
  const content = readFileSync(file);

  // Chromium ignores a broken font without an error, and draws the text with another one.
  if (!signatures.includes(content.toString("latin1", 0, 4))) {
    throw new Error(`Not a valid ${extension} font file: ${file}.`);
  }

  return `url(data:${mimeType};base64,${content.toString("base64")}) format("${format}")`;
}

let bundledFontFaces;

// The style sheet has one file for each script, with a unicode-range, so Chromium decodes
// only the files that the text of a card needs.
function getBundledFontFaces() {
  if (!bundledFontFaces) {
    const styleSheet = fileURLToPath(import.meta.resolve("@fontsource-variable/inter/index.css"));

    bundledFontFaces = readFileSync(styleSheet, "utf8").replace(
      /url\(([^)]+)\) format\([^)]+\)/g,
      (match, file) => renderFontSource(path.resolve(path.dirname(styleSheet), file)),
    );
  }

  return bundledFontFaces;
}

// A name in a style sheet. The escapes keep it from ending the string or the style element.
function toCssString(value) {
  const escaped = value.replace(
    /[^\p{Letter}\p{Number} _-]/gu,
    (character) => `\\${character.codePointAt(0).toString(16)} `,
  );

  return `"${escaped}"`;
}

function renderFontFace(family, file) {
  const { src, weight = 400, style = "normal" } = file ?? {};

  if (typeof src !== "string" || !src) {
    throw new Error("Every entry in font.files needs a src with the path of a font file.");
  }

  if (!weightPattern.test(String(weight))) {
    throw new Error(`Invalid font weight: ${weight}. Use a number, or a range such as "100 900".`);
  }

  if (!styles.includes(style)) {
    throw new Error(`Invalid font style: ${style}. Use one of: ${styles.join(", ")}.`);
  }

  return `@font-face {
        font-family: ${toCssString(family)};
        font-style: ${style};
        font-weight: ${weight};
        src: ${renderFontSource(src)};
      }`;
}

// Returns the font faces to put in the document, and the family that the text uses.
export function resolveFont(font) {
  if (!font) {
    return { fontFaces: getBundledFontFaces(), fontFamily: toCssString(bundledFamily) };
  }

  const { family, files } = font;

  if (typeof family !== "string" || !family.trim()) {
    throw new Error("The font option needs a family name.");
  }

  if (!Array.isArray(files) || !files.length) {
    throw new Error("The font option needs a files array with at least one font file.");
  }

  return {
    fontFaces: files.map((file) => renderFontFace(family, file)).join("\n"),
    fontFamily: toCssString(family),
  };
}
