import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createAwayNotices } from "../../server/away-notices.js";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("is not sent when one app is away and someone sees the rewrite in another", async () => {
  const send = vi.fn(async () => ({ status: "sent" as const, notificationId: "n" }));
  const notices = createAwayNotices({ send });
  const rewrite = { agentId: "agent-1", title: null, status: "ok" as const };
  notices.ended({ ...rewrite, jobId: "seen-in-one-app" });
  notices.ended({ ...rewrite, jobId: "seen-nowhere" });
  await vi.advanceTimersByTimeAsync(3_000);
  expect(send).not.toHaveBeenCalled();
  notices.drop("seen-in-one-app");
  await vi.advanceTimersByTimeAsync(10_000);
  expect(send.mock.calls).toMatchObject([[{ key: "seen-nowhere" }]]);
});
