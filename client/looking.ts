import { AppState } from "react-native";

/** Whether someone has this app in front of them; Paseo asks the same before it shows a notice. */
export function isLooking(): boolean {
  if (AppState.currentState !== "active") return false;
  return typeof document === "undefined" || typeof document.hasFocus !== "function" || document.hasFocus();
}
