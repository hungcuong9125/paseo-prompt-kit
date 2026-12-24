import { View } from "react-native";
import { PassingLight } from "./passing-light.js";
import type { RunningLook } from "./running-look.js";

/** What lies between a running control's own surface and its words. */
export function RunningGround({ look, radius }: { look: RunningLook; radius: number }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        borderRadius: radius,
        overflow: "hidden",
        backgroundColor: look.tint,
      }}
    >
      <PassingLight color={look.light} />
    </View>
  );
}
