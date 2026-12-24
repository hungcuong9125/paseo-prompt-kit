import { describe, expect, it, vi } from "vitest";
import type { PluginTheme } from "@getpaseo/plugin";

vi.mock("react-native", () => ({}));

import { LIGHT_LAYERS } from "../../client/running/passing-light.js";
import { runningLookOn } from "../../client/running/running-look.js";

/** surface0 and surface1 of Paseo's own themes. */
const PASEO = {
  light: ["#ffffff", "#fafafa"],
  "paseo dark": ["#181B1A", "#1E2120"],
  zinc: ["#18181b", "#1f1f22"],
  midnight: ["#161820", "#1c1e27"],
  claude: ["#1f1f1e", "#262523"],
  ghostty: ["#282c34", "#2f333d"],
  nikus: ["#222222", "#262626"],
  "pure black": ["#000000", "#0a0a0a"],
} as const;

const hex = (...parts: number[]) => `#${parts.map((part) => part.toString(16).padStart(2, "0")).join("")}`;
const GREYS = Array.from({ length: 256 }, (_, part) => hex(part, part, part));
function colours(step: number): string[] {
  const parts = Array.from({ length: 255 / step + 1 }, (_, index) => index * step);
  return parts.flatMap((r) => parts.flatMap((g) => parts.map((b) => hex(r, g, b))));
}
const COLOURS = colours(51);

type Rgb = readonly [number, number, number];
function rgb(color: string): Rgb {
  if (!color.startsWith("#")) return color.match(/[\d.]+/g)!.slice(0, 3).map(Number) as unknown as Rgb;
  const digits = color.length === 4 ? [...color.slice(1)].map((digit) => digit + digit).join("") : color.slice(1);
  return [0, 2, 4].map((at) => Number.parseInt(digits.slice(at, at + 2), 16)) as unknown as Rgb;
}
/** A translucent colour, laid over another as many times as asked. */
function over(color: string, under: Rgb, times = 1): Rgb {
  const alpha = 1 - (1 - Number(color.match(/[\d.]+/g)![3])) ** times;
  return rgb(color).map((part, index) => part * alpha + under[index]! * (1 - alpha)) as unknown as Rgb;
}
function luminance(color: Rgb): number {
  const [r, g, b] = color.map((part) => {
    const share = part / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  }) as unknown as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: Rgb, b: Rgb): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const lookOn = (surface0: string, surface1: string) =>
  runningLookOn({ colors: { surface0, surface1 } } as unknown as PluginTheme);
type Look = ReturnType<typeof lookOn>;

/** The contrast of the words with what lies behind them, where the light makes it lowest. */
function words(look: Look): number {
  const still = over(look.tint, rgb(look.surface));
  const behind = Array.from({ length: LIGHT_LAYERS + 1 }, (_, layers) => over(look.light, still, layers));
  return Math.min(...behind.map((ground) => contrast(rgb(look.ink), ground)));
}
const border = (look: Look, around: Rgb) => contrast(rgb(look.border), around);
/** What stands out more: the border, or the ground where the light is not. */
const outline = (look: Look, around: Rgb) =>
  Math.max(border(look, around), contrast(over(look.tint, rgb(look.surface)), around));

/** Where a contrast is lowest, so that a failing test names the surface. */
function lowest(surfaces: readonly string[], measure: (surface: string) => number): { on: string; ratio: number } {
  return surfaces
    .map((on) => ({ on, ratio: measure(on) }))
    .reduce((worst, next) => (next.ratio < worst.ratio ? next : worst));
}
function expectAtLeast(least: number, { on, ratio }: { on: string; ratio: number }): void {
  expect(ratio, `on ${on}`).toBeGreaterThanOrEqual(least);
}

describe.each([
  ["every grey from black to white", GREYS],
  ["every kind of colour", colours(15)],
  ["colours of three digits", ["#000", "#444", "#888", "#bbb", "#fff", "#f00", "#00f"]],
])("a running rewrite on %s", (_name, surfaces) => {
  it("has readable words wherever the light is", () => {
    expectAtLeast(4.5, lowest(surfaces, (on) => words(lookOn(on, on))));
  });

  it("has a border that stands out", () => {
    expectAtLeast(3, lowest(surfaces, (on) => border(lookOn(on, on), rgb(on))));
  });
});

describe("a running rewrite", () => {
  it("is readable and stands out from both surfaces of a theme, however far apart they are", () => {
    const some = [...GREYS.filter((_, part) => part % 15 === 0), ...COLOURS.filter((_, index) => index % 7 === 0)];
    for (const page of some) {
      expectAtLeast(4.5, lowest(some, (raised) => words(lookOn(page, raised))));
      expectAtLeast(3, lowest(some, (raised) => outline(lookOn(page, raised), rgb(page))));
      expectAtLeast(3, lowest(some, (raised) => outline(lookOn(page, raised), rgb(raised))));
    }
  });

  it.each(["00", "1a", "80", "f2"])("hides what lies below it and stands out from anything, on colours of opacity %s", (opacity) => {
    for (const surface of COLOURS) {
      const look = lookOn(surface + opacity, surface + opacity);
      expect(look.surface).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(words(look)).toBeGreaterThanOrEqual(4.5);
      expectAtLeast(3, lowest(GREYS, (behind) => outline(look, rgb(behind))));
    }
  });

  it("is readable and stands out on opaque colours written with eight digits", () => {
    expectAtLeast(4.5, lowest(COLOURS, (on) => words(lookOn(`${on}ff`, `${on}FF`))));
    expectAtLeast(3, lowest(COLOURS, (on) => border(lookOn(`${on}ff`, `${on}FF`), rgb(on))));
  });

  it.each(Object.entries(PASEO))("keeps the logo's green and the theme's own surface on %s", (_name, [surface0, surface1]) => {
    const look = lookOn(surface0, surface1);
    expect(look).toMatchObject({ border: "#2A9566", surface: surface1 });
    expect(words(look)).toBeGreaterThanOrEqual(4.5);
    expect(Math.min(border(look, rgb(surface0)), border(look, rgb(surface1)))).toBeGreaterThanOrEqual(3);
  });
});
