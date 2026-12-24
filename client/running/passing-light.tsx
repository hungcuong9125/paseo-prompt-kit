import { useLayoutEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, View } from "react-native";
import { useReducedMotion } from "./use-reduced-motion.js";

const ROUND_MS = 1_500;
/** The part of a round in which the light crosses; for the rest it is out of sight. */
const CROSSING = 0.85;
/** The light's width: a share of its parent's, up to so many pixels. */
const SHARE = 0.75;
const WIDEST = 180;
/** The light in the middle, where it stays for a person who wants less motion. */
const MIDDLE = CROSSING / 2;

export const LIGHT_LAYERS = 24;
/** Bars inside each other make it soft: React Native has no gradient that is the same on every platform. */
const SHARES = Array.from(
  { length: LIGHT_LAYERS },
  (_, index) => Math.acos((2 * index + 1) / LIGHT_LAYERS - 1) / Math.PI,
);
const FILL = { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 } as const;

/** React Native Web renders a component for every frame of `Animated`; the browser's own animation needs no script. */
function crossInBrowser(element: Element): () => void {
  const away = `50% + min(${SHARE * 50}%, ${WIDEST / 2}px)`;
  const animation = element.animate(
    [
      { transform: `translateX(calc(-1 * (${away})))`, offset: 0 },
      { transform: `translateX(calc(${away}))`, offset: CROSSING },
      { transform: `translateX(calc(${away}))`, offset: 1 },
    ],
    { duration: ROUND_MS, iterations: Number.POSITIVE_INFINITY },
  );
  return () => animation.cancel();
}

function crossOnDevice(at: Animated.Value): () => void {
  at.setValue(0);
  const rounds = Animated.loop(
    Animated.timing(at, { toValue: 1, duration: ROUND_MS, easing: Easing.linear, useNativeDriver: true }),
  );
  rounds.start();
  return () => {
    rounds.stop();
    at.setValue(MIDDLE);
  };
}

/** A soft light that crosses its parent from left to right, over and over. */
export function PassingLight({ color }: { color: string }) {
  const reduced = useReducedMotion();
  // A browser gives a screen that Paseo hides no width; a phone reports nothing, and the light goes on there.
  const [width, setWidth] = useState(0);
  const at = useRef(new Animated.Value(MIDDLE)).current;
  const mover = useRef<View>(null);
  const moves = reduced === false && width > 0;
  /** How far from the middle it is just out of sight, so that it is in sight equally long on any width. */
  const away = (width + Math.min(SHARE * width, WIDEST)) / 2;

  useLayoutEffect(() => {
    if (!moves) return;
    return Platform.OS === "web" ? crossInBrowser(mover.current as unknown as Element) : crossOnDevice(at);
  }, [at, moves]);

  return (
    <View onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)} style={FILL}>
      {reduced === null || width === 0 ? null : (
        <Animated.View
          ref={mover}
          renderToHardwareTextureAndroid
          shouldRasterizeIOS
          style={{
            ...FILL,
            alignItems: "center",
            transform: [
              { translateX: at.interpolate({ inputRange: [0, CROSSING, 1], outputRange: [-away, away, away] }) },
            ],
          }}
        >
          <View style={{ width: `${SHARE * 100}%`, maxWidth: WIDEST, height: "100%" }}>
            {SHARES.map((share) => (
              <View
                key={share}
                style={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: `${(1 - share) * 50}%`,
                  width: `${share * 100}%`,
                  backgroundColor: color,
                }}
              />
            ))}
          </View>
        </Animated.View>
      )}
    </View>
  );
}
