import type { ReactNode } from "react";
import { View } from "react-native";
import { RunningFace, type RunningFaceProps } from "./running-face.js";
import type { RunningLook } from "./running-look.js";

/**
 * Lays the running look over one of Paseo's own controls, which below it keeps its size, its press, its
 * name for screen readers and the place its panel opens at. Without a look the control is seen as it is.
 */
export function RunningCover({
  theme,
  look,
  label,
  children,
}: Omit<RunningFaceProps, "look"> & { look: RunningLook | null; children: ReactNode }) {
  return (
    <View style={{ flexShrink: label === undefined ? 0 : 1, minWidth: 0 }}>
      {children}
      {look === null ? null : (
        <View aria-hidden pointerEvents="none" style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}>
          <RunningFace theme={theme} look={look} label={label} style={{ flex: 1 }} />
        </View>
      )}
    </View>
  );
}
