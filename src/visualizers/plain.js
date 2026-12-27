// The default look: the bundled HTML template and every option that only makes sense
// for it, such as themes, font sizes, and content alignment.
import { readFileSync } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { defaultCardSize } from "../size.js";
import { resolveFont } from "./fonts.js";

const defaultTemplate = readFileSync(new URL("../templates/default.html", import.meta.url), "utf8");

export const defaultTheme = {
  background: "#fff",
  foreground: "#111827",
  muted: "#4b5563",
  accent: "#2563eb",
  accentBackground: "#eff6ff",
  border: "#d1d5db",
};

export const fontSizeCssVariables = {
  eyebrow: "--font-size-eyebrow",
  title: "--font-size-title",
  description: "--font-size-description",
  statusLabel: "--font-size-status-label",
  statusDetail: "--font-size-status-detail",
  badge: "--font-size-badge",
  meta: "--font-size-meta",
  supportName: "--font-size-support-name",
  supportDetail: "--font-size-support-detail",
};

const verticalAligns = ["start", "center", "end", "space-between"];

const safeZoneCssVariables = {
  block: "--spacing-safe-zone-block",
  inline: "--spacing-safe-zone-inline",
};

const safeZonePattern = /^(?:0|(?:\d+|\d*\.\d+)(?:px|rem))$/;

const fontSizeValuePattern =
  /^(?!(?:0+(?:\.0+)?|\.(?:0)+)(?:px|rem|em|%)$)(?:\d+|\d*\.\d+)(?:px|rem|em|%)$/;

const imageMimeTypes = {
  ".avif": "image/avif",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

export function escapeHTML(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function fileToDataUrl(file) {
  const content = await fs.readFile(file);
  const extension = path.extname(file).toLowerCase();
  const mimeType = imageMimeTypes[extension] ?? "application/octet-stream";

  return `data:${mimeType};base64,${content.toString("base64")}`;
}

function isHttpsUrl(value) {
  return value.startsWith("https://");
}

function isHttpUrl(value) {
  return value.startsWith("http://");
}

async function imageSourceToDataUrl(source, options = {}) {
  if (!source) {
    return "";
  }

  if (source.startsWith("data:") || isHttpsUrl(source)) {
    return source;
  }

  if (isHttpUrl(source)) {
    if (options.allowHttpImages) {
      return source;
    }

    throw new Error(`Refusing insecure image URL: ${source}`);
  }

  return fileToDataUrl(source);
}

export async function resolveCardImages(card, options) {
  const brand = card.brand ?? options.brand ?? {};
  const status = card.status ?? {};
  const support = card.support ?? [];

  return {
    brand: await imageSourceToDataUrl(brand.src ?? options.brandSrc ?? "", options),
    background: await imageSourceToDataUrl(card.background?.src ?? "", options),
    status: await imageSourceToDataUrl(status.icon ?? "", options),
    support: await Promise.all(
      support.map(async (item) => ({
        ...item,
        icon: await imageSourceToDataUrl(item.icon ?? "", options),
      })),
    ),
  };
}

function renderImage(image, className) {
  return image ? `<img class="${className}" src="${image}" alt="">` : "";
}

function renderStatus(status = {}, statusIcon = "") {
  if (!status.label && !status.detail) {
    return "";
  }

  return `
    <div class="status">
      <span class="status-heading">
        ${renderImage(statusIcon, "status-icon")}
        ${status.label ? `<span class="status-label">${escapeHTML(status.label)}</span>` : ""}
      </span>
      ${status.detail ? `<span class="status-detail">${escapeHTML(status.detail)}</span>` : ""}
    </div>
  `;
}

function renderMeta(meta = []) {
  return meta
    .filter((item) => item?.label || item?.value)
    .map((item) => {
      const label = item.label ? `<span>${escapeHTML(item.label)}</span>` : "";
      const value = item.value ? `<strong>${escapeHTML(item.value)}</strong>` : "";

      return `<span class="meta-item">${label}${value}</span>`;
    })
    .join("");
}

function renderSupport(support = []) {
  if (!support.length) {
    return "";
  }

  return `
    <ul class="support">
      ${support
        .map((item) => {
          const stateClass = item.supported === false ? "is-muted" : "";
          const icon = item.icon ? `<img src="${item.icon}" alt="">` : "";

          return `
            <li class="support-item ${stateClass}">
              ${icon}
              <span class="support-name">${escapeHTML(item.name)}</span>
              <span class="support-detail">${escapeHTML(item.detail)}</span>
            </li>
          `;
        })
        .join("")}
    </ul>
  `;
}

function normalizeFontSize(value, name) {
  if (value == null || value === "") {
    return null;
  }

  if (Number.isFinite(value) && value > 0) {
    return `${value}px`;
  }

  if (typeof value !== "string") {
    throw new Error(`Invalid font size for ${name}: expected a number or CSS length string.`);
  }

  const trimmed = value.trim();

  // Accept only positive numeric CSS lengths for the supported units, such as 16px, .75em, 1.5rem, or 100%.
  if (fontSizeValuePattern.test(trimmed)) {
    return trimmed;
  }

  throw new Error(`Invalid font size for ${name}: ${value}`);
}

function isKnownFontSizeName(name) {
  return Object.prototype.hasOwnProperty.call(fontSizeCssVariables, name);
}

function renderFontSizeCssVariable(name, value) {
  if (!isKnownFontSizeName(name)) {
    const availableKeys = Object.keys(fontSizeCssVariables).join(", ");
    throw new Error(`Unknown font size key "${name}". Available keys: ${availableKeys}.`);
  }

  const normalizedValue = normalizeFontSize(value, name);

  return normalizedValue ? `${fontSizeCssVariables[name]}: ${normalizedValue}` : null;
}

function renderFontSizeCssVariables(fontSizes = {}) {
  const cssVariables = [];

  for (const [name, value] of Object.entries(fontSizes)) {
    const cssVariable = renderFontSizeCssVariable(name, value);

    if (cssVariable) {
      cssVariables.push(cssVariable);
    }
  }

  return cssVariables;
}

function renderCssVariables({ theme, size, fontSizes, safeZone }) {
  const resolvedTheme = {
    ...defaultTheme,
    ...theme,
  };

  return [
    `--card-width: ${size.width}px`,
    `--card-height: ${size.height}px`,
    `--card-background: ${resolvedTheme.background}`,
    `--card-foreground: ${resolvedTheme.foreground}`,
    `--card-muted: ${resolvedTheme.muted}`,
    `--card-accent: ${resolvedTheme.accent}`,
    `--card-accent-background: ${resolvedTheme.accentBackground}`,
    `--card-border: ${resolvedTheme.border}`,
    ...renderFontSizeCssVariables(fontSizes),
    ...renderSafeZoneCssVariables(safeZone),
  ].join("; ");
}

function renderTemplate(template, replacements) {
  return template.replaceAll(/\{\{([a-zA-Z0-9]+)\}\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(replacements, key) ? replacements[key] : match,
  );
}

function getVerticalAlign(card, options) {
  const value = card.verticalAlign ?? options.verticalAlign ?? "space-between";

  if (!verticalAligns.includes(value)) {
    throw new Error(`Invalid verticalAlign: ${value}. Use one of: ${verticalAligns.join(", ")}.`);
  }

  return value;
}

function getAccentBar(card, options) {
  const value = card.accentBar ?? options.accentBar ?? true;

  if (typeof value !== "boolean") {
    throw new Error(`Invalid accentBar: ${value}. Use true or false.`);
  }

  return value;
}

function mergeSafeZones(...safeZones) {
  const merged = {};

  for (const safeZone of safeZones) {
    if (safeZone == null) {
      continue;
    }

    if (typeof safeZone !== "object") {
      throw new Error(`Invalid safeZone: ${safeZone}. Use an object with block, inline, or both.`);
    }

    for (const [name, value] of Object.entries(safeZone)) {
      merged[name] = value ?? merged[name];
    }
  }

  return merged;
}

function normalizeSafeZone(value, name) {
  if (Number.isFinite(value) && value >= 0) {
    return `${value}px`;
  }

  if (typeof value === "string" && safeZonePattern.test(value.trim())) {
    return value.trim();
  }

  throw new Error(`Invalid safe zone for ${name}: ${value}. Use a number, or a px or rem length.`);
}

function renderSafeZoneCssVariables(safeZone = {}) {
  return Object.entries(safeZone).flatMap(([name, value]) => {
    if (!Object.hasOwn(safeZoneCssVariables, name)) {
      const availableKeys = Object.keys(safeZoneCssVariables).join(", ");
      throw new Error(`Unknown safe zone key "${name}". Available keys: ${availableKeys}.`);
    }

    return value == null ? [] : `${safeZoneCssVariables[name]}: ${normalizeSafeZone(value, name)}`;
  });
}

function getContentAlignClass(card, hasBackground) {
  if (!hasBackground) {
    return "content-align-full-width";
  }

  if (card.contentAlign === "align-start" || card["content-align"] === "align-start") {
    return "content-align-start";
  }

  if (card.contentAlign === "align-end" || card["content-align"] === "align-end") {
    return "content-align-end";
  }

  return "content-align-full-width";
}

export function renderCardDocument(card, images, size = defaultCardSize, options = {}) {
  if (options.templates?.[card.template]) {
    return options.templates[card.template]({ card, images, size, escapeHTML });
  }

  const hasBackground = Boolean(images.background);
  const cssVariables = renderCssVariables({
    theme: card.theme ?? options.theme,
    size,
    fontSizes: { ...options.fontSizes, ...card.fontSizes },
    safeZone: mergeSafeZones(options.safeZone, card.safeZone),
  });
  const verticalAlign = getVerticalAlign(card, options);
  const brand = images.brand
    ? renderImage(images.brand, "brand")
    : card.eyebrow
      ? `<p class="eyebrow">${escapeHTML(card.eyebrow)}</p>`
      : "";
  const badge = card.badge ? `<span class="badge">${escapeHTML(card.badge)}</span>` : "";
  const meta = renderMeta(card.meta);
  const support = renderSupport(images.support);
  const status = renderStatus(card.status, images.status);
  const summary = status || badge ? `<section class="summary">${status}${badge}</section>` : "";
  const background = images.background
    ? `<img class="background" src="${images.background}" alt="">`
    : "";
  const hasAccentBar = getAccentBar(card, options);
  const { fontFaces, fontFamily } = resolveFont(options.font);
  const title = card.cardText ?? card.title;
  const description = card.cardText ? "" : card.description;

  const details = [
    description ? `<p class="description">${escapeHTML(description)}</p>` : "",
    meta ? `<div class="meta">${meta}</div>` : "",
  ].join("");

  return renderTemplate(defaultTemplate, {
    lang: escapeHTML(options.lang ?? "en"),
    cssVariables,
    fontFaces,
    fontFamily,
    cardClasses: [
      getContentAlignClass(card, hasBackground),
      `vertical-align-${verticalAlign}`,
      ...(hasAccentBar ? ["has-accent-bar"] : []),
    ].join(" "),
    supportColumns: String(Math.max(1, Math.min(4, images.support.length || 4))),
    background,
    brand,
    title: escapeHTML(title),
    details: details ? `<div class="details">${details}</div>` : "",
    summary,
    support,
  });
}

export function createArticleCard(input) {
  return {
    template: input.template,
    theme: input.theme,
    accentBar: input.accentBar,
    fontSizes: input.fontSizes,
    contentAlign: input.contentAlign ?? input["content-align"],
    verticalAlign: input.verticalAlign,
    safeZone: input.safeZone,
    brand: input.brand,
    background: input.background,
    eyebrow: input.eyebrow ?? input.siteName,
    title: input.title,
    description: input.description,
    cardText: input.cardText,
    badge: input.badge,
    meta: input.meta,
    status: input.status,
    support: input.support,
  };
}

export function createCard(input, options) {
  if (options.createCard) {
    return options.createCard(input);
  }

  return createArticleCard(input);
}

export function plain(options = {}) {
  return {
    name: "plain",
    async render({ card: input, size }) {
      const card = createCard({ ...input, template: input.template ?? options.template }, options);
      const images = await resolveCardImages(card, options);

      return { html: renderCardDocument(card, images, size, options) };
    },
  };
}
