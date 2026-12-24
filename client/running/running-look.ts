import type { PluginTheme } from "@getpaseo/plugin";
import { useMemo, useSyncExternalStore } from "react";
import type { PromptKitClient } from "../prompt-kit-client.js";

/** The colours of a control while a rewrite runs, taken from PromptKit's logo. */
export interface RunningLook {
  readonly border: string;
  /** Always opaque: it hides Paseo's own control, and the words stand on it. */
  readonly surface: string;
  /** The star and every word. */
  readonly ink: string;
  /** Laid over the surface. */
  readonly tint: string;
  /** One layer of the passing light; `LIGHT_LAYERS` of them lie over each other in its middle. */
  readonly light: string;
}

/** Shown among colours that hide the logo's green: they need nothing of the theme. */
const DARK: RunningLook = {
  border: "#E6FDEF",
  surface: "#1E2120",
  ink: "#A9F0C0",
  tint: "rgba(42, 149, 102, 0.24)",
  light: "rgba(42, 149, 102, 0.024)",
};
const LIGHT: RunningLook = {
  border: "#0F4A31",
  surface: "#FAFAFA",
  ink: "#0F4A31",
  tint: "rgba(42, 149, 102, 0.2)",
  light: "rgba(255, 255, 255, 0.05)",
};

const GREEN = "#2A9566";
/** On what is darker than the first or lighter than the second, the green stands out and the words are readable. */
const GREEN_SHOWS = { below: 0.036, above: 0.79 };
/** From here on the light look's border stands out, and up to here the dark look's. */
const LIGHT_FROM = 0.265;

/** The luminance a colour can have: any, when what lies behind it shows through. */
function luminances(hex: string): number[] {
  const digits = hex.length === 4 ? [...hex.slice(1)].map((digit) => digit + digit).join("") : hex.slice(1);
  if (digits.length === 8 && !/ff$/i.test(digits)) return [0, 1];
  const linear = (at: number) => {
    const part = Number.parseInt(digits.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  };
  return [0.2126 * linear(0) + 0.7152 * linear(2) + 0.0722 * linear(4)];
}

/** Paseo puts a running control on its `surface0` or its `surface1`. */
export function runningLookOn({ colors: { surface0, surface1 } }: PluginTheme): RunningLook {
  const around = [surface0, surface1].flatMap(luminances);
  const darkest = Math.min(...around);
  const look = darkest < LIGHT_FROM ? DARK : LIGHT;
  const greenShows = Math.max(...around) < GREEN_SHOWS.below || darkest > GREEN_SHOWS.above;
  return greenShows ? { ...look, border: GREEN, surface: surface1 } : look;
}

/** How a running rewrite looks here; null while the effect is off, or not known to be on. */
export function useRunningLook({ choices }: Pick<PromptKitClient, "choices">, theme: PluginTheme): RunningLook | null {
  const on = useSyncExternalStore(choices.subscribe, () => {
    const known = choices.get();
    return known.status === "ready" && known.runningEffect;
  });
  return useMemo(() => (on ? runningLookOn(theme) : null), [on, theme]);
}
