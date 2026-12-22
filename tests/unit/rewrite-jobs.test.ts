import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createRewriteJobs } from "../../server/rewrite-engine/jobs.js";
import type { RewriteOutcome } from "../../shared/rpc.js";

const DONE: RewriteOutcome = {
  status: "ok",
  rewrittenPrompt: "rewritten",
  model: { provider: "pi", model: null, thinkingOptionId: null },
  durationMs: 1,
  modelMs: 1,
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("answers the start once the target is settled, while the model is still busy", async () => {
  const jobs = createRewriteJobs();
  let finish!: (outcome: RewriteOutcome) => void;
  await jobs.start("job-1", ({ onTarget }) => {
    onTarget();
    return new Promise((resolve) => { finish = resolve; });
  });
  finish(DONE);
  expect(await jobs.outcome("job-1")).toEqual(DONE);
});

it("runs a job once, however often its start arrives", async () => {
  const jobs = createRewriteJobs();
  const run = vi.fn(async () => DONE);
  await jobs.start("job-1", run);
  await jobs.start("job-1", run);
  expect(run).toHaveBeenCalledTimes(1);
});

it("keeps an outcome for a phone that is away for most of an hour, then lets it go", async () => {
  const jobs = createRewriteJobs();
  await jobs.start("job-1", async () => DONE);
  await vi.advanceTimersByTimeAsync(59 * 60_000);
  expect(await jobs.outcome("job-1")).toEqual(DONE);
  await vi.advanceTimersByTimeAsync(2 * 60_000);
  expect(jobs.outcome("job-1")).toBeNull();
});

it("stops the running jobs when the plugin stops", async () => {
  const jobs = createRewriteJobs();
  let signal!: AbortSignal;
  void jobs.start("job-1", (control) => {
    signal = control.signal;
    return new Promise(() => {});
  });
  jobs.close();
  expect(signal.aborted).toBe(true);
});
