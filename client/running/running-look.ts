import type { PluginTheme } from "@getpaseo/plugin";
import { useMemo, useSyncExternalStore } from "react";
import type { PromptKitClient } from "../prompt-kit-client.js";

/** The colours of a control while a rewrite runs, taken from PromptKit's logo. */
export interface RunningLook {
  readonly border: string;
  /** The star and every word. */
  readonly ink: string;
  /** Laid over the theme's own surface. */
  readonly tint: string;
  /** One layer of the passing light; `LIGHT_LAYERS` of them lie over each other in its middle. */
  readonly light: string;
}

const GREEN = "#2A9566";

export const ON_DARK: RunningLook = {
  border: GREEN,
  ink: "#A9F0C0",
  tint: "rgba(42, 149, 102, 0.24)",
  light: "rgba(42, 149, 102, 0.024)",
};
export const ON_LIGHT: RunningLook = {
  border: GREEN,
  ink: "#0F4A31",
  tint: "rgba(42, 149, 102, 0.2)",
  light: "rgba(255, 255, 255, 0.05)",
};

/** Where black and white text have the same contrast. */
const MIDDLE = 0.18;

/** Paseo's themes write a colour with three, six or eight digits. */
function luminance(hex: string): number {
  const digits = hex.length === 4 ? [...hex.slice(1)].map((digit) => digit + digit).join("") : hex.slice(1);
  const linear = (at: number) => {
    const part = Number.parseInt(digits.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(0) + 0.7152 * linear(2) + 0.0722 * linear(4);
}

export function runningLookOn({ colors }: PluginTheme): RunningLook {
  return luminance(colors.surface1) < MIDDLE ? ON_DARK : ON_LIGHT;
}

/** How a running rewrite looks here; null while the effect is off, or not known to be on. */
export function useRunningLook({ choices }: Pick<PromptKitClient, "choices">, theme: PluginTheme): RunningLook | null {
  const on = useSyncExternalStore(choices.subscribe, () => {
    const known = choices.get();
    return known.status === "ready" && known.runningEffect;
  });
  return useMemo(() => (on ? runningLookOn(theme) : null), [on, theme]);
}
