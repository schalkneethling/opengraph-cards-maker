export interface CardSize {
  width: number;
  height: number;
}

export interface Theme {
  background?: string;
  foreground?: string;
  muted?: string;
  accent?: string;
  accentBackground?: string;
  border?: string;
}

export type FontSizeValue = number | string | null | undefined;

export interface FontSizes {
  eyebrow?: FontSizeValue;
  title?: FontSizeValue;
  description?: FontSizeValue;
  statusLabel?: FontSizeValue;
  statusDetail?: FontSizeValue;
  badge?: FontSizeValue;
  meta?: FontSizeValue;
  supportName?: FontSizeValue;
  supportDetail?: FontSizeValue;
}

export interface FontFile {
  /** The path of a WOFF2, WOFF, TTF, or OTF file. */
  src: string;
  /** One weight, or the range of a variable font, such as `"100 900"`. Defaults to `400`. */
  weight?: number | string;
  style?: "normal" | "italic";
}

export interface Font {
  family: string;
  files: FontFile[];
}

export type ContentAlign = "full-width" | "align-start" | "align-end";

export type VerticalAlign = "start" | "center" | "end" | "space-between";

/** A number of pixels, or a CSS length in `px` or `rem`. */
export type SafeZoneValue = number | string;

export interface SafeZone {
  /** The space above and below the content. */
  block?: SafeZoneValue;
  /** The space to the left and right of the content. */
  inline?: SafeZoneValue;
}

export interface ImageSource {
  src?: string;
  [key: string]: unknown;
}

export interface MetaItem {
  label?: string;
  value?: string;
}

export interface Status {
  label?: string;
  detail?: string;
  icon?: string;
}

export interface SupportItem {
  name?: string;
  detail?: string;
  supported?: boolean;
  icon?: string;
  [key: string]: unknown;
}

export interface CardInput {
  id?: string;
  filename?: string;
  outputPath?: string;
  template?: string;
  theme?: Theme;
  accentBar?: boolean;
  fontSizes?: FontSizes;
  contentAlign?: ContentAlign;
  "content-align"?: ContentAlign;
  verticalAlign?: VerticalAlign;
  safeZone?: SafeZone;
  brand?: ImageSource;
  background?: ImageSource;
  eyebrow?: string;
  siteName?: string;
  title?: string;
  description?: string;
  cardText?: string | null;
  badge?: string;
  meta?: MetaItem[];
  status?: Status;
  support?: SupportItem[];
  /** Settings for the visualizer in use. The core passes them along without reading them. */
  visual?: unknown;
  [key: string]: unknown;
}

export interface Card extends CardInput {
  eyebrow?: string;
  contentAlign?: ContentAlign;
}

export interface ResolvedCardImages {
  brand: string;
  background: string;
  status: string;
  support: SupportItem[];
}

export interface TemplateContext {
  card: Card;
  images: ResolvedCardImages;
  size: CardSize;
  escapeHTML: typeof escapeHTML;
}

export type TemplateRenderer = (context: TemplateContext) => string;

export interface VisualizerContext {
  card: CardInput;
  size: CardSize;
  deviceScaleFactor: number;
  /** The folder that relative paths in the card start from. */
  baseDir: string;
  /** Opens the shared Chromium on the first call. Close your pages, not the browser. */
  browser: () => Promise<import("playwright").Browser>;
}

/** Return `html` to have the core photograph it, or `image` as finished PNG bytes. */
export type VisualizerOutput =
  | { html: string; image?: undefined; alt?: string }
  | { image: Uint8Array; html?: undefined; alt?: string };

export interface Visualizer {
  name: string;
  render: (context: VisualizerContext) => VisualizerOutput | Promise<VisualizerOutput>;
}

/** The default export of a visualizer module. */
export type VisualizerFactory<Options = Record<string, unknown>> = (
  options?: Options,
) => Visualizer | Promise<Visualizer>;

export type PlainOptions = Pick<
  GenerateOpenGraphCardsOptions,
  | "accentBar"
  | "allowHttpImages"
  | "brand"
  | "brandSrc"
  | "createCard"
  | "font"
  | "fontSizes"
  | "lang"
  | "safeZone"
  | "template"
  | "templates"
  | "theme"
  | "verticalAlign"
>;

export interface GenerateOpenGraphCardsOptions {
  /** Decides what the cards look like. Defaults to `plain()`. Experimental. */
  visualizer?: Visualizer;
  /**
   * The folder that a visualizer resolves relative paths from. Defaults to the current one.
   * `plain()` does not use it, and always resolves from the current folder.
   */
  baseDir?: string;
  brand?: ImageSource;
  lang?: string;
  outputDir?: string;
  cleanOutputDir?: boolean;
  width?: number;
  height?: number;
  deviceScaleFactor?: number;
  brandSrc?: string;
  template?: string;
  theme?: Theme;
  /** The bar along the top of the default template. Defaults to `true`. */
  accentBar?: boolean;
  /** Replaces the bundled Inter in the plain look. */
  font?: Font;
  fontSizes?: FontSizes;
  /** Where the default template puts the content. Defaults to `"space-between"`. */
  verticalAlign?: VerticalAlign;
  /** The space that the default template keeps free along the edges. */
  safeZone?: SafeZone;
  templates?: Record<string, TemplateRenderer>;
  createCard?: (input: CardInput) => Card;
  allowHttpImages?: boolean;
  launchOptions?: import("playwright").LaunchOptions;
  cards?: CardInput[];
  items?: CardInput[];
}

export interface GenerateOpenGraphCardResult {
  id?: string;
  outputPath: string;
  /** Alternative text from the visualizer, for `og:image:alt`. */
  alt?: string;
}

export interface FrontmatterContext {
  file: string;
  frontmatter: Record<string, unknown>;
  contentDir: string;
}

export interface SkippedContentFile {
  file: string;
  reason: "missing frontmatter" | "missing title or description";
}

export type CreatedContentCards = CardInput[] & {
  skipped: SkippedContentFile[];
};

export interface CreateCardsFromContentFilesOptions {
  contentDir: string;
  extensions?: string[];
  eyebrow?: string;
  backgroundSrc?: string;
  parseFrontmatter?: (
    source: string,
    context: Pick<FrontmatterContext, "file" | "contentDir">,
  ) => Record<string, unknown> | null;
  getId?: (context: FrontmatterContext) => string;
  getMeta?: (context: FrontmatterContext) => MetaItem[];
  createCard?: (context: FrontmatterContext) => CardInput;
  mapCard?: (card: CardInput, context: FrontmatterContext) => CardInput;
}

export interface ResolveCardImagesOptions {
  brand?: ImageSource;
  brandSrc?: string;
  allowHttpImages?: boolean;
}

export const defaultCardSize: CardSize;
export const defaultTheme: Required<Theme>;
export const fontSizeCssVariables: Record<keyof FontSizes, string>;
export const playwrightChromiumInstallCommand: string;
export const playwrightChromiumCiInstallCommand: string;

export function createMissingChromiumError(cause: unknown): Error;
export function isMissingChromiumError(error: unknown): boolean;
export function escapeHTML(value?: unknown): string;
export function slugify(value?: unknown): string;
export function parseFrontmatter(source: string): Record<string, unknown> | null;
export function getContentFiles(dir: string, extensions?: string[]): Promise<string[]>;
export function createCardsFromContentFiles(
  options: CreateCardsFromContentFilesOptions,
): Promise<CreatedContentCards>;
export const createCardsFromMarkdownFiles: typeof createCardsFromContentFiles;
export function fileToDataUrl(file: string): Promise<string>;
export function resolveCardImages(
  card: CardInput,
  options?: ResolveCardImagesOptions,
): Promise<ResolvedCardImages>;
export function renderCardDocument(
  card: Card,
  images: ResolvedCardImages,
  size?: CardSize,
  options?: Pick<
    GenerateOpenGraphCardsOptions,
    | "accentBar"
    | "templates"
    | "theme"
    | "font"
    | "fontSizes"
    | "lang"
    | "safeZone"
    | "verticalAlign"
  >,
): string;
export function createArticleCard(input: CardInput): Card;
export function createCard(
  input: CardInput,
  options: Pick<GenerateOpenGraphCardsOptions, "createCard">,
): Card;
export function plain(options?: PlainOptions): Visualizer;
export function generateOpenGraphCards(
  options: GenerateOpenGraphCardsOptions,
): Promise<GenerateOpenGraphCardResult[]>;
