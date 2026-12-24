import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MAX_ENDED, createRewriteJobs } from "../../server/rewrite-engine/jobs.js";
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

it("runs nothing for a start that arrives after its cancel", async () => {
  const jobs = createRewriteJobs();
  const run = vi.fn(async () => DONE);
  expect(jobs.cancel("job-1")).toBe(true);
  await jobs.start("job-1", run);
  expect(run).not.toHaveBeenCalled();
  expect(await jobs.outcome("job-1")).toMatchObject({ status: "error", error: { code: "cancelled" } });
});

it("says whether a cancel stopped the job, the same however often it is asked", async () => {
  const jobs = createRewriteJobs();
  void jobs.start("running", () => new Promise(() => {}));
  await jobs.start("ended", async () => DONE);
  await vi.advanceTimersByTimeAsync(0);
  for (let asked = 0; asked < 2; asked += 1) {
    expect(jobs.cancel("running")).toBe(true);
    expect(jobs.cancel("ended")).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
  }
  expect(await jobs.outcome("ended")).not.toEqual(DONE);
});

it("forgets a cancelled id soon, and keeps no more than its share of ended jobs", async () => {
  const jobs = createRewriteJobs();
  jobs.cancel("never-started");
  void jobs.start("stopped", () => new Promise(() => {}));
  jobs.cancel("stopped");
  await vi.advanceTimersByTimeAsync(30_000);
  expect(jobs.outcome("never-started")).not.toBeNull();
  await vi.advanceTimersByTimeAsync(31_000);
  expect(jobs.outcome("never-started")).toBeNull();
  expect(jobs.outcome("stopped")).toBeNull();

  void jobs.start("running", () => new Promise(() => {}));
  for (let job = 0; job <= MAX_ENDED; job += 1) {
    await jobs.start(`job-${job}`, async () => DONE);
    await vi.advanceTimersByTimeAsync(0);
  }
  expect(jobs.outcome("job-0")).toBeNull();
  expect(await jobs.outcome("job-1")).toEqual(DONE);
  expect(jobs.outcome("running")).not.toBeNull();
  for (let job = 0; job < MAX_ENDED * 3; job += 1) jobs.cancel(`flood-${job}`);
  expect(jobs.outcome("flood-0")).toBeNull();
  expect(vi.getTimerCount()).toBe(MAX_ENDED);
});

it("leaves no timer behind once closed", async () => {
  const jobs = createRewriteJobs();
  await jobs.start("ended", async () => DONE);
  void jobs.start("running", ({ signal }) => new Promise((resolve) => {
    signal.addEventListener("abort", () => resolve(DONE));
  }));
  await vi.advanceTimersByTimeAsync(0);
  jobs.close();
  await vi.advanceTimersByTimeAsync(0);
  expect(vi.getTimerCount()).toBe(0);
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
