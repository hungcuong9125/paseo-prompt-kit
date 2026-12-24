import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/** Whether this device asks for less motion; null until it has answered. */
export function useReducedMotion(): boolean | null {
  const [reduced, setReduced] = useState<boolean | null>(null);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((asked) => {
      if (mounted) setReduced(asked);
    });
    const listening = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => {
      mounted = false;
      listening.remove();
    };
  }, []);
  return reduced;
}
