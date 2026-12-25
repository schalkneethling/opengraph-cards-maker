import fs from "node:fs/promises";
import path from "node:path";
import YAML from "yaml";

export function parseFrontmatter(source) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---/);

  if (!match) {
    return null;
  }

  const data = YAML.parse(match[1]);
  return data && typeof data === "object" ? data : null;
}

export async function getContentFiles(dir, extensions = [".md", ".mdx"]) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const normalizedExtensions = extensions.map((extension) =>
    extension.startsWith(".") ? extension : `.${extension}`,
  );
  const files = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        return getContentFiles(entryPath, normalizedExtensions);
      }

      if (!normalizedExtensions.includes(path.extname(entry.name))) {
        return [];
      }

      return [entryPath];
    }),
  );

  return files.flat().sort();
}

function getContentId(file, contentDir) {
  const relativePath = path.relative(contentDir, file);
  return relativePath.replace(/\.[^.]+$/, "");
}

function getFrontmatterCardText(frontmatter) {
  return typeof frontmatter.ogCardText === "string" && frontmatter.ogCardText.trim()
    ? frontmatter.ogCardText
    : null;
}

function getFrontmatterBackground(frontmatter, options) {
  if (typeof frontmatter.background?.src === "string" && frontmatter.background.src.trim()) {
    return {
      ...frontmatter.background,
      src: frontmatter.background.src,
    };
  }

  return options.backgroundSrc
    ? {
        src: options.backgroundSrc,
      }
    : undefined;
}

function defaultCardFromFrontmatter({ file, frontmatter, contentDir, options }) {
  const cardText = getFrontmatterCardText(frontmatter);

  return {
    id: options.getId
      ? options.getId({ file, frontmatter, contentDir })
      : getContentId(file, contentDir),
    eyebrow: options.eyebrow,
    title: frontmatter.title,
    description: frontmatter.description,
    cardText,
    background: getFrontmatterBackground(frontmatter, options),
    visual: frontmatter.visual,
    meta: options.getMeta ? options.getMeta({ file, frontmatter, contentDir }) : [],
  };
}

export async function createCardsFromContentFiles(options) {
  const contentDir = path.resolve(options.contentDir);
  const files = await getContentFiles(contentDir, options.extensions);
  const cards = [];
  const skipped = [];

  for (const file of files) {
    const source = await fs.readFile(file, "utf8");
    const frontmatter = options.parseFrontmatter
      ? options.parseFrontmatter(source, { file, contentDir })
      : parseFrontmatter(source);

    if (!frontmatter) {
      skipped.push({
        file,
        reason: "missing frontmatter",
      });
      continue;
    }

    const cardText = getFrontmatterCardText(frontmatter);
    const baseCard = options.createCard
      ? options.createCard({ file, frontmatter, contentDir })
      : defaultCardFromFrontmatter({ file, frontmatter, contentDir, options });
    const hasRequiredCopy = baseCard?.cardText || (baseCard?.title && baseCard.description);

    if (!hasRequiredCopy) {
      skipped.push({
        file,
        reason: "missing title or description",
      });
      continue;
    }

    cards.push(
      options.mapCard ? options.mapCard(baseCard, { file, frontmatter, contentDir }) : baseCard,
    );
  }

  cards.skipped = skipped;
  return cards;
}

export const createCardsFromMarkdownFiles = createCardsFromContentFiles;
