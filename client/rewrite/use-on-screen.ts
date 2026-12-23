import { useToast } from "@getpaseo/plugin/client/ui";
import { useLayoutEffect } from "react";
import type { PromptKitClient } from "../prompt-kit-client.js";

/** Marks a seat's Composer as the one on screen. A layout effect, because a hidden desktop tab keeps the others. */
export function useOnScreen({ onScreen, endings }: PromptKitClient, seatId: string): void {
  const toast = useToast();
  useLayoutEffect(() => endings.lend(toast), [endings, toast]);
  useLayoutEffect(() => onScreen.enter(seatId), [onScreen, seatId]);
}
