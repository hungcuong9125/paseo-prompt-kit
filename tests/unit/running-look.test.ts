import { describe, expect, it, vi } from "vitest";
import type { PluginTheme } from "@getpaseo/plugin";

vi.mock("react-native", () => ({}));

import { LIGHT_LAYERS } from "../../client/running/passing-light.js";
import { runningLookOn } from "../../client/running/running-look.js";

/** surface0 and surface1 of Paseo's own themes, and colours written the other ways a theme may. */
const SURFACES = {
  light: ["#ffffff", "#fafafa"],
  "paseo dark": ["#181B1A", "#1E2120"],
  zinc: ["#18181b", "#1f1f22"],
  midnight: ["#161820", "#1c1e27"],
  claude: ["#1f1f1e", "#262523"],
  ghostty: ["#282c34", "#2f333d"],
  nikus: ["#222222", "#262626"],
  "pure black": ["#000000", "#0a0a0a"],
  "three digits": ["#fff", "#eee"],
  "eight digits": ["#181b1aff", "#1e2120ff"],
} as const;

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

describe.each(Object.entries(SURFACES))("a running rewrite on %s", (_name, [surface0, surface1]) => {
  const look = runningLookOn({ colors: { surface0, surface1 } } as unknown as PluginTheme);
  const still = over(look.tint, rgb(surface1));

  it("has readable words wherever the light is", () => {
    for (let layers = 0; layers <= LIGHT_LAYERS; layers += 1) {
      expect(contrast(rgb(look.ink), over(look.light, still, layers))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("has a border that stands out from the page", () => {
    expect(contrast(rgb(look.border), rgb(surface0))).toBeGreaterThanOrEqual(3);
  });
});
