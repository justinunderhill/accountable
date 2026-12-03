import { expect, type Page } from "@playwright/test";

const MINIMUM_RATIO = 4.5;

interface TextContrast {
  text: string;
  element: string;
  ratio: number;
}

/**
 * Every visible piece of text on the screen, with its contrast against the color
 * behind it. An open dialog or menu hides the page, so only what's in front counts.
 * Disabled controls are left out.
 */
async function measureText(page: Page): Promise<TextContrast[]> {
  return page.evaluate(async () => {
    type Color = [red: number, green: number, blue: number, alpha: number];

    /** Computed colors are rgb(1, 2, 3), rgba(1, 2, 3, 0.4) or color(srgb 0.1 0.2 0.3 / 0.4). */
    function parse(color: string): Color {
      const parts = (color.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number);
      const isFraction = color.startsWith("color(srgb");
      if (parts.length < 3 || !(isFraction || color.startsWith("rgb"))) throw new Error(`Can't read color "${color}"`);
      const [red, green, blue] = isFraction ? parts.map((part) => part * 255) : parts;
      return [red, green, blue, parts[3] ?? 1];
    }

    function layer(front: Color, back: Color): Color {
      const mix = (i: 0 | 1 | 2) => front[i] * front[3] + back[i] * (1 - front[3]);
      return [mix(0), mix(1), mix(2), 1];
    }

    function luminance(color: Color): number {
      const [red, green, blue] = color.slice(0, 3).map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    }

    function ratio(a: Color, b: Color): number {
      const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
      return (light + 0.05) / (dark + 0.05);
    }

    function ancestors(element: Element): Element[] {
      const chain: Element[] = [];
      for (let at: Element | null = element; at; at = at.parentElement) chain.push(at);
      return chain;
    }

    function colorBehind(element: Element): Color {
      return ancestors(element)
        .reverse()
        .map((ancestor) => parse(getComputedStyle(ancestor).backgroundColor))
        .reduce((back, front) => layer(front, back), [255, 255, 255, 1]);
    }

    function opacity(element: Element): number {
      return ancestors(element).reduce((total, at) => total * Number(getComputedStyle(at).opacity), 1);
    }

    function isShown(element: Element): boolean {
      return (
        element.checkVisibility({ visibilityProperty: true }) &&
        opacity(element) > 0 &&
        !element.closest(".sr-only, :disabled, [aria-disabled='true']")
      );
    }

    function measure(element: Element, text: string, color: string): TextContrast {
      const behind = colorBehind(element);
      const [red, green, blue, alpha] = parse(color);
      const front = layer([red, green, blue, alpha * opacity(element)], behind);
      const classes = element.getAttribute("class");
      return {
        text: text.trim().slice(0, 60),
        element: element.tagName.toLowerCase() + (classes ? `.${classes.trim().replace(/\s+/g, ".")}` : ""),
        ratio: Math.round(ratio(front, behind) * 100) / 100,
      };
    }

    function measureField(field: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): TextContrast[] {
      const placeholder = "placeholder" in field ? field.placeholder : "";
      if (field.value) return [measure(field, field.value, getComputedStyle(field).color)];
      return placeholder ? [measure(field, placeholder, getComputedStyle(field, "::placeholder").color)] : [];
    }

    function measureTextIn(element: Element): TextContrast[] {
      const text = [...element.childNodes].map((node) => (node.nodeType === Node.TEXT_NODE ? node.textContent : ""));
      if (!text.join("").trim()) return [];
      const style = getComputedStyle(element);
      return [measure(element, text.join(""), element instanceof SVGElement ? style.fill : style.color)];
    }

    // A hover or a message may still be fading in.
    await Promise.allSettled(document.getAnimations().map((animation) => animation.finished));

    const inFront = document.querySelectorAll("[role='dialog']");
    const scopes = inFront.length > 0 ? [...inFront] : [document.body];
    const elements = new Set(scopes.flatMap((scope) => [...scope.querySelectorAll("*")]));
    return [...elements]
      .filter((element) => !element.matches("script, style, noscript, option"))
      .filter(isShown)
      .flatMap((element) =>
        element.matches("input:not([type='checkbox']), textarea, select")
          ? measureField(element as HTMLInputElement)
          : measureTextIn(element),
      );
  });
}

/** Expect all the text on the screen to be readable, including `includes`, so an empty screen can't pass. */
export async function expectReadableText(page: Page, { includes }: { includes: string | RegExp }) {
  const measured = await measureText(page);
  const matches = (text: string) => (typeof includes === "string" ? text.includes(includes) : includes.test(text));
  expect(
    measured.some(({ text }) => matches(text)),
    `"${includes}" was measured`,
  ).toBe(true);
  expect(measured.filter(({ ratio }) => ratio < MINIMUM_RATIO)).toEqual([]);
}
