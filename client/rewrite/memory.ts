import { defineSettings } from "@getpaseo/plugin";
import { useSettings, type SettingsState } from "@getpaseo/plugin/client";
import { useEffect, useRef } from "react";
import { z } from "zod";
import { rewriteErrorSchema } from "../../shared/rpc.js";
import { NO_HABITS, type Habits } from "./habits.js";
import { beforeIt, type Job } from "./job.js";
import type { Rewrites } from "./rewrites.js";

/** Android's storage refuses one value over 2 MB; this many characters stay well under it. */
const MAX_CHARS = 400_000;
const MAX_TRIES = 3;

const readySchema = z.object({
  phase: z.literal("ready"),
  actionId: z.string(),
  original: z.string(),
  rewrite: z.string(),
  placed: z.enum(["original", "rewrite", "none"]),
  why: z.enum(["typed", "away", "cleared"]).nullable(),
});
const jobSchema = z.discriminatedUnion("phase", [
  readySchema,
  z.object({
    phase: z.literal("running"),
    id: z.string(),
    actionId: z.string(),
    source: z.string(),
    snapshot: z.string(),
    again: z.boolean(),
    startedAt: z.number(),
    limitMs: z.number().nullable(),
    prev: readySchema.nullable(),
  }),
  z.object({
    phase: z.literal("failed"),
    actionId: z.string(),
    snapshot: z.string(),
    again: z.boolean(),
    error: rewriteErrorSchema,
    limitMs: z.number().nullable(),
    prev: readySchema.nullable(),
  }),
]);
type SavedJob = z.output<typeof jobSchema>;

/** On this device only, beside the drafts Paseo itself keeps there. */
export const deviceMemory = defineSettings({
  id: "memory",
  scope: "device",
  version: 1,
  schema: z.object({
    seats: z.array(z.object({ id: z.string(), job: jobSchema })).default([]),
    habits: z
      .object({ lastActionId: z.string().nullable(), waitsMs: z.array(z.number()), tipped: z.boolean() })
      .default({ ...NO_HABITS, waitsMs: [] }),
  }),
});
type MemoryValues = z.output<typeof deviceMemory.schema>;
type Device = SettingsState<typeof deviceMemory.schema>;

/** Carries rewrites and habits over a closed app. Paseo gives storage only to a mounted component. */
export interface Memory {
  /** Whether what an earlier run of the app kept is back. */
  loaded(): boolean;
  subscribe(listener: () => void): () => void;
  /** Lends a mounted component's storage until the returned function is called. */
  lend(read: () => Device): () => void;
  /** To be called whenever that storage changed state. */
  sync(): void;
  close(): void;
}

/** A stop nobody confirmed is not worth resuming: the daemon's time limit has seen to it. */
function saved(job: Job): SavedJob | null {
  return job.phase === "stopping" ? beforeIt(job) : job;
}

function withinBudget(seats: MemoryValues["seats"]): MemoryValues["seats"] {
  let left = MAX_CHARS;
  const newestFirst = [...seats].reverse().filter((seat) => {
    left -= JSON.stringify(seat).length;
    return left >= 0;
  });
  return newestFirst.reverse();
}

export function createMemory(rewrites: Rewrites, habits: Habits): Memory {
  const lenders = new Set<() => Device>();
  /** Seats this run of the app changed; every other one is left as another window saved it. */
  const changed = new Set<string>();
  const listeners = new Set<() => void>();
  let restored = false;
  let restoring = false;
  let dirty = false;
  let writing = false;
  let failures = 0;

  function values(stored: MemoryValues["seats"]): MemoryValues {
    const ours = rewrites.entries().flatMap(([id, job]) => {
      const kept = changed.has(id) ? saved(job) : null;
      return kept === null ? [] : [{ id, job: kept }];
    });
    const seats = [...stored.filter(({ id }) => !changed.has(id)), ...ours];
    return { seats: withinBudget(seats), habits: { ...habits.get(), waitsMs: [...habits.get().waitsMs] } };
  }

  async function write(): Promise<void> {
    if (writing || !restored) return;
    writing = true;
    try {
      while (dirty && failures < MAX_TRIES) {
        const state = [...lenders][0]?.();
        if (state === undefined || (state.status !== "ready" && state.status !== "invalid")) return;
        dirty = false;
        if (await state.save(values(state.status === "ready" ? state.values.seats : []), state.revision)) {
          failures = 0;
        } else {
          dirty = true;
          failures += 1;
          await state.reload();
        }
        // The next revision reaches a component with its next render.
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    } finally {
      writing = false;
    }
  }

  function touch(): void {
    if (restoring) return;
    dirty = true;
    failures = 0;
    void write();
  }

  const forgetSeats = rewrites.subscribe((seatId) => {
    if (!restoring) changed.add(seatId);
    touch();
  });
  const forgetHabits = habits.subscribe(touch);

  return {
    loaded: () => restored,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    lend(read) {
      lenders.add(read);
      return () => void lenders.delete(read);
    },
    sync() {
      const state = [...lenders][0]?.();
      if (state === undefined || state.status === "loading") return;
      if (!restored) {
        restored = true;
        if (state.status === "ready") {
          restoring = true;
          rewrites.restore(Object.fromEntries(state.values.seats.map(({ id, job }) => [id, job])));
          habits.restore(state.values.habits);
          restoring = false;
        }
        for (const listener of [...listeners]) listener();
      }
      void write();
    },
    close() {
      forgetSeats();
      forgetHabits();
      lenders.clear();
      listeners.clear();
    },
  };
}

/** Mounted by everything PromptKit draws beside a Composer. */
export function useMemory(memory: Memory): void {
  const device = useSettings(deviceMemory);
  const latest = useRef(device);
  latest.current = device;
  useEffect(() => memory.lend(() => latest.current), [memory]);
  const revision = device.status === "ready" || device.status === "invalid" ? device.revision : null;
  useEffect(() => memory.sync(), [memory, device.status, revision]);
}
