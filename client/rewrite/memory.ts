import { defineSettings } from "@getpaseo/plugin";
import { useSettings, type SettingsState } from "@getpaseo/plugin/client";
import { useLayoutEffect, useRef } from "react";
import { z } from "zod";
import { rewriteErrorSchema } from "../../shared/rpc.js";
import { NO_HABITS, type Habits } from "./habits.js";
import { beforeIt, type Job } from "./job.js";
import { MAX_SEATS, type Rewrites } from "./rewrites.js";

/** Android's storage refuses one value over 2 MB; this many characters stay well under it. */
const MAX_CHARS = 400_000;
const MAX_TRIES = 3;
/** How long a prompt and its rewrite stay on the device after they last changed. */
export const KEEP_DAYS = 7;
const KEEP_MS = KEEP_DAYS * 24 * 60 * 60 * 1_000;

const readySchema = z.object({
  phase: z.literal("ready"),
  actionId: z.string(),
  original: z.string(),
  rewrite: z.string(),
  placed: z.enum(["original", "rewrite", "none"]),
  why: z.enum(["typed", "away", "cleared"]).nullable(),
  edited: z.boolean(),
  replaces: z.string().nullable(),
});
const jobSchema = z.discriminatedUnion("phase", [
  readySchema,
  z.object({
    phase: z.literal("running"),
    id: z.string(),
    actionId: z.string(),
    source: z.string(),
    snapshot: z.string(),
    startedAt: z.number(),
    limitMs: z.number().nullable(),
    prev: readySchema.nullable(),
  }),
  z.object({
    phase: z.literal("failed"),
    actionId: z.string(),
    snapshot: z.string(),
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
    /** `host` because one document serves every Paseo host this app connects to. */
    seats: z.array(z.object({ id: z.string(), host: z.string(), at: z.number(), job: jobSchema })).default([]),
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
  lend(read: () => Device, hostId: string): () => void;
  /** To be called whenever that storage changed state. */
  sync(): void;
  /** Removes every kept text, here and on the device. A rewrite that still runs goes on. */
  forget(): void;
  close(): void;
}

/** A stop nobody confirmed is not worth resuming: the daemon's time limit has seen to it. */
function saved(job: Job): SavedJob | null {
  return job.phase === "stopping" ? beforeIt(job) : job;
}

/** The latest twenty of the last days that fit, oldest first. */
function worthKeeping(seats: MemoryValues["seats"]): MemoryValues["seats"] {
  let left = MAX_CHARS;
  return seats
    .filter(({ at }) => Date.now() - at < KEEP_MS)
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_SEATS)
    .filter((seat) => {
      left -= JSON.stringify(seat).length;
      return left >= 0;
    })
    .reverse();
}

export function createMemory(rewrites: Rewrites, habits: Habits): Memory {
  const lenders = new Set<() => Device>();
  /** When this run of the app changed a seat; every other one is left as another window saved it. */
  const changed = new Map<string, number>();
  let host = "";
  const listeners = new Set<() => void>();
  let restored = false;
  let restoring = false;
  let dirty = false;
  let forgetting = false;
  let writing = false;
  let failures = 0;

  function values(stored: MemoryValues["seats"]): MemoryValues {
    const ours = rewrites.entries().flatMap(([id, job]) => {
      const kept = changed.has(id) ? saved(job) : null;
      return kept === null ? [] : [{ id, host, at: changed.get(id) ?? 0, job: kept }];
    });
    const seats = worthKeeping([...stored.filter(({ id }) => !changed.has(id)), ...ours]);
    return { seats, habits: { ...habits.get(), waitsMs: [...habits.get().waitsMs] } };
  }

  async function write(): Promise<void> {
    if (writing || !restored) return;
    writing = true;
    try {
      while (dirty && failures < MAX_TRIES) {
        const state = [...lenders][0]?.();
        if (state === undefined || (state.status !== "ready" && state.status !== "invalid")) return;
        const wiping = forgetting;
        dirty = false;
        forgetting = false;
        if (await state.save(values(state.status === "ready" && !wiping ? state.values.seats : []), state.revision)) {
          failures = 0;
        } else {
          dirty = true;
          forgetting ||= wiping;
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
    if (!restoring) changed.set(seatId, Date.now());
    touch();
  });
  const forgetHabits = habits.subscribe(touch);

  return {
    loaded: () => restored,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    lend(read, hostId) {
      host = hostId;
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
          const kept = worthKeeping(state.values.seats);
          dirty ||= kept.length < state.values.seats.length;
          const ours = kept.filter((seat) => seat.host === host);
          rewrites.restore(Object.fromEntries(ours.map(({ id, job }) => [id, job])));
          habits.restore(state.values.habits);
          restoring = false;
        }
        if (state.status === "invalid") dirty = true;
        for (const listener of [...listeners]) listener();
      }
      void write();
    },
    forget() {
      forgetting = true;
      rewrites.forget();
      touch();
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
export function useMemory(memory: Memory, hostId: string): void {
  const device = useSettings(deviceMemory);
  const latest = useRef(device);
  latest.current = device;
  // Layout effects end while a desktop tab is hidden: its storage stands still then, and every save would fail.
  useLayoutEffect(() => memory.lend(() => latest.current, hostId), [memory, hostId]);
  const revision = device.status === "ready" || device.status === "invalid" ? device.revision : null;
  useLayoutEffect(() => memory.sync(), [memory, device.status, revision]);
}
