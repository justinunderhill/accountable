import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, "..");
const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
const read = (file: string) => withoutComments(readFileSync(join(SRC, file), "utf8"));

const tokensCss = read("styles/tokens.css");
const globalCss = read("styles/global.css");
const code = globSync("**/*.{ts,tsx}", { cwd: SRC })
  .filter((file) => !/\.test\.tsx?$|^test[\\/]/.test(file))
  .map((file) => ({ file, text: read(file) }));

const COLOR_VALUE = /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^)]*\)/gi;
// The names someone might plausibly type. "Coral" in a CSS value is a token only after "--".
const COLOR_NAME =
  /(?<![\w-])(?:white|black|gr[ae]y|silver|red|orange|yellow|gold|green|teal|cyan|blue|navy|purple|pink|coral)(?![\w-])/gi;

const matches = (text: string, pattern: RegExp) => text.match(pattern) ?? [];
/** Only what follows each property's colon, so a class name such as .badge-green doesn't count. */
const cssValues = matches(globalCss, /:[^:;{}]+;/g).join("\n");
/** Only what's given to a color property, so a badge's "green" tone doesn't count. */
const codeColors = (text: string) =>
  matches(text, /\b(?:fill|stroke|color|background|backgroundColor|borderColor)\s*[=:]\s*"[^"]*"/g).join("\n");

/** The names of the tokens set in one block of tokens.css. */
function tokensIn(selector: string): string[] {
  const start = tokensCss.indexOf(`${selector} {`);
  expect(start, `${selector} is in tokens.css`).toBeGreaterThanOrEqual(0);
  const block = tokensCss.slice(start, tokensCss.indexOf("}", start));
  return [...block.matchAll(/(--[\w-]+):/g)].map((match) => match[1]);
}

describe("colors", () => {
  it("aren't written out in global.css", () => {
    expect([...matches(cssValues, COLOR_VALUE), ...matches(cssValues, COLOR_NAME)]).toEqual([]);
  });

  it("aren't written out in any component or lib file", () => {
    const written = code.map(({ file, text }) => ({
      file,
      colors: [...matches(text, COLOR_VALUE), ...matches(codeColors(text), COLOR_NAME)],
    }));
    expect(written.filter(({ colors }) => colors.length > 0)).toEqual([]);
  });

  it("come from tokens that tokens.css defines", () => {
    // Set on the element itself: a timeline icon's stage color, and the width Radix gives a popover.
    const setElsewhere = ["--c", "--radix-popover-trigger-width"];
    const defined = new Set([...tokensIn(":root"), ...setElsewhere]);
    const used = [globalCss, ...code.map(({ text }) => text)].flatMap((text) =>
      [...text.matchAll(/var\((--[\w-]+)/g)].map((match) => match[1]),
    );
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((token) => !defined.has(token))).toEqual([]);
  });

  it("have a light value for every dark one", () => {
    const light = new Set(tokensIn(":root"));
    const dark = tokensIn(':root[data-color-mode="dark"]');
    expect(dark.length).toBeGreaterThan(0);
    expect(dark.filter((token) => !light.has(token))).toEqual([]);
  });
});
