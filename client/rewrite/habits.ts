/** Waits remembered, newest last. */
const MAX_WAITS = 10;
/** Fewer than this say nothing about the next one. */
const ENOUGH_WAITS = 3;

export interface HabitValues {
  readonly lastActionId: string | null;
  readonly waitsMs: readonly number[];
  /** Whether the tip about where to find PromptKit in a new workspace was shown. */
  readonly tipped: boolean;
}

/** What PromptKit has learnt about this person's use of it on this device. */
export interface Habits {
  get(): HabitValues;
  subscribe(listener: () => void): () => void;
  chose(actionId: string): void;
  waited(ms: number): void;
  tipShown(): void;
  /** The middle of the last waits, once there are enough of them. */
  usualMs(): number | null;
  restore(saved: HabitValues): void;
}

export const NO_HABITS: HabitValues = { lastActionId: null, waitsMs: [], tipped: false };

export function createHabits(): Habits {
  let values = NO_HABITS;
  const listeners = new Set<() => void>();
  function set(next: HabitValues): void {
    values = next;
    for (const listener of [...listeners]) listener();
  }
  return {
    get: () => values,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    chose: (lastActionId) => set({ ...values, lastActionId }),
    waited: (ms) => set({ ...values, waitsMs: [...values.waitsMs, ms].slice(-MAX_WAITS) }),
    tipShown: () => set({ ...values, tipped: true }),
    usualMs() {
      if (values.waitsMs.length < ENOUGH_WAITS) return null;
      return [...values.waitsMs].sort((a, b) => a - b)[Math.floor(values.waitsMs.length / 2)] ?? null;
    },
    restore(saved) {
      set({
        lastActionId: values.lastActionId ?? saved.lastActionId,
        waitsMs: [...saved.waitsMs, ...values.waitsMs].slice(-MAX_WAITS),
        tipped: values.tipped || saved.tipped,
      });
    },
  };
}
