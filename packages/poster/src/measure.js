import { createPosterDocument, getRootSize } from "./document.js";

// In rem. A title should never be smaller than the description below it.
const smallestTitle = 1.5;

// The next two functions run in Chromium, so they cannot use anything from outside their
// own bodies.
function findInvalidOption(checks) {
  // A CSS string can contain "</style>", which would end the style sheet in the document.
  const isSafe = ({ property, value }) =>
    CSS.supports(property, value) && !String(value).includes("<");

  return checks.find((check) => !isSafe(check))?.option;
}

async function measureInPage({ smallest, largest }) {
  const area = document.querySelector(".title-area");
  const title = document.querySelector("h1");
  const fits = (titleSize) => {
    document.documentElement.style.setProperty("--title-size", `${titleSize}px`);
    return title.offsetHeight <= area.clientHeight && title.scrollWidth <= area.clientWidth;
  };

  // The first layout asks for the fonts, and the promise waits for them.
  fits(largest);
  await document.fonts.ready;

  if (!fits(smallest)) {
    return null;
  }

  // Halve the range until one size is left: the largest that fits.
  let low = smallest;
  let high = largest;

  while (low < high) {
    const middle = Math.ceil((low + high) / 2);

    if (fits(middle)) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }

  return low;
}

// Checks the options on an empty page, so that a value that is not CSS never becomes part of
// a document.
async function assertOptions(page, settings) {
  const option = await page.evaluate(findInvalidOption, [
    { option: "accent", property: "color", value: settings.accent },
    { option: "ink", property: "color", value: settings.ink },
    { option: "paper", property: "color", value: settings.paper },
    { option: "fontFamily", property: "font-family", value: settings.fontFamily },
  ]);

  if (option) {
    throw new Error(`Poster option "${option}" is not valid CSS: ${settings[option]}`);
  }
}

// Finds the largest title that fits, or null when even the smallest does not. Only the
// browser knows how wide the words are and where the lines break, so it has to try the sizes.
export async function measurePoster({ text, size, settings, deviceScaleFactor, browser }) {
  const page = await browser.newPage({ viewport: size, deviceScaleFactor });

  try {
    await assertOptions(page, settings);
    await page.setContent(createPosterDocument({ text, size, settings, titleSize: 1 }), {
      waitUntil: "load",
    });

    return await page.evaluate(measureInPage, {
      smallest: Math.ceil(getRootSize(size) * smallestTitle),
      // A very short title would otherwise push everything else off the poster.
      largest: Math.floor(size.height * 0.45),
    });
  } finally {
    await page.close();
  }
}
