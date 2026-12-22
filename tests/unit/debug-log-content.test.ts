import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRewriteHandler, type RewriteHandlerDependencies } from "../../server/rewrite-engine/handler.js";
import type { CodexConnection, CodexNotification } from "../../server/transports/cli/codex-app-server.js";
import { createCodexSessions } from "../../server/transports/cli/codex-sessions.js";
import type { CliRunResult } from "../../server/transports/cli/process.js";
import { createRewriteHarness, settings, stdoutFor } from "../server/harness.js";

/** Invented words only, so any one of them in the log can have come from nowhere but the draft. */
const DRAFT = [
  "Zorvexa quimble fradnitz /srv/quillmarsh/vextorin.ts",
  "ghé https://wexfordle.example/zintrabel rồi sửa `plimbertToken`",
  "git push brindlewick --force",
  "```sh",
  "snorvick --glaptune",
  "```",
].join("\n");
const ANSWER = "Mendlewhip corvastine drubbeltap.";

function words(text: string): string[] {
  return [...new Set(text.match(/[\p{L}\p{N}]{6,}/gu) ?? [])];
}

const FORBIDDEN = [...words(DRAFT), ...words(ANSWER)].filter((word) => !["example"].includes(word));

let lines: string[];

beforeEach(() => {
  lines = [];
  for (const method of ["log", "error", "warn", "info", "debug"] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      lines.push(args.map(String).join(" "));
    });
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Runs one rewrite of DRAFT with Debug log on; returns the error code and the whole log. */
async function rewrite(
  overrides: Record<string, unknown>,
  dependencies: RewriteHandlerDependencies,
  provider = "pi",
): Promise<{ code: string | null; log: string }> {
  const harness = createRewriteHarness({ agent: { provider, runtimeInfo: { provider } } });
  const output = await createRewriteHandler(dependencies)(
    {
      actionId: "general",
      agentId: "agent-1",
      workspaceId: "wks_1",
      originalPrompt: DRAFT,
      settings: await settings({ debugLog: true, ...overrides }),
    },
    { paseo: harness.paseo } as never,
  );
  const log = lines.join("\n");
  expect(log).toContain("debug rewrite start ");
  return { code: output.status === "error" ? output.error.code : null, log };
}

function expectNoContent(log: string): void {
  expect(FORBIDDEN.filter((word) => log.includes(word))).toEqual([]);
}

const API = {
  transport: "api",
  apiEndpoints: [
    { id: "local", label: "Local", protocol: "openai", baseUrl: "http://localhost:9/v1", keySource: "none", apiKeyEnv: "", models: [] },
  ],
  apiEndpointId: "local",
  apiModel: "acme/model-a",
};

function api(respond: () => Response | Promise<Response>) {
  return rewrite(API, { fetch: (async () => respond()) as unknown as typeof globalThis.fetch });
}

function chat(content: string): Response {
  return Response.json({ choices: [{ message: { content } }] });
}

function cli(provider: string, result: Partial<CliRunResult>) {
  const spawn = async () => ({ stdout: "", stderr: "", exitCode: 0, timedOut: false, truncated: false, ...result });
  return rewrite({}, { spawn }, provider);
}

describe("debug log: a refused answer", () => {
  it("names the kinds of protected literal an answer lost, never their text", async () => {
    const { code, log } = await cli("pi", { stdout: stdoutFor("pi", ANSWER) });
    expect(code).toBe("protected_literal_loss");
    expectNoContent(log);
    expect(log).toContain("reason=lost_literals");
    expect(log).toMatch(/lost=\S*url:1/);
    expect(log).toMatch(/lost=\S*absolute_path:1/);
  });

  it.each([
    ["too_long", `${ANSWER} `.repeat(1_000)],
    ["unclosed_fence", `${ANSWER}\n\`\`\`ts\nsnorvick`],
    ["fenced_envelope", `\`\`\`\n${ANSWER}\n\`\`\``],
    ["preface", `Here is the rewritten prompt: ${ANSWER}`],
    ["refusal", `I cannot do that. ${ANSWER}`],
    ["commentary", `This prompt is about ${ANSWER}`],
  ])("says %s without quoting the answer", async (reason, answer) => {
    const { log } = await api(() => chat(answer));
    expectNoContent(log);
    expect(log).toContain(`reason=${reason}`);
    expect(log).toMatch(/outputChars=\d+/);
  });
});

describe("debug log: a Direct API failure that echoes the draft", () => {
  it("keeps the status and drops the error body", async () => {
    const { code, log } = await api(() => new Response(JSON.stringify({ error: { message: DRAFT } }), { status: 400 }));
    expect(code).toBe("api_http_error");
    expectNoContent(log);
    expect(log).toContain("status=400");
  });

  it("keeps limit values and drops any other header text", async () => {
    const reset = "Wed, 21 Oct 2026 07:28:00 GMT";
    const { log } = await api(() =>
      new Response("", {
        status: 429,
        headers: {
          "retry-after": reset,
          "x-ratelimit-reset-tokens": "2m59.56s",
          "anthropic-ratelimit-tokens-reset": "2026-10-21T07:28:00Z",
          ratelimit: '"default";r=0;t=30',
          "x-ratelimit-reason": "Zorvexa quimble fradnitz",
          "x-request-id": "plimbertToken",
        },
      }),
    );
    expectNoContent(log);
    expect(log).toContain(`retry-after: ${reset}`);
    expect(log).toContain("x-ratelimit-reset-tokens: 2m59.56s");
    expect(log).toContain("anthropic-ratelimit-tokens-reset: 2026-10-21T07:28:00Z");
    expect(log).toContain("r=0;t=30");
    expect(log).toContain("x-ratelimit-reason: <24 chars>");
  });

  it.each([
    ["a body that is not JSON", () => new Response(`${DRAFT} ${ANSWER}`), "api_bad_response"],
    ["an answer cut at the token limit", () => Response.json({ choices: [{ finish_reason: "length", message: { content: ANSWER } }] }), "api_bad_response"],
    ["a request that throws", () => Promise.reject(new Error(DRAFT)), "api_http_error"],
  ])("logs only the code for %s", async (_name, respond, expected) => {
    const { code, log } = await api(respond);
    expect(code).toBe(expected);
    expectNoContent(log);
    expect(log).toContain(`code=${expected}`);
  });
});

describe("debug log: a CLI failure that echoes the draft", () => {
  it.each(["pi", "claude", "opencode"])("keeps the %s exit code and drops stdout and stderr", async (provider) => {
    const { log } = await cli(provider, { exitCode: 3, stdout: ANSWER, stderr: DRAFT });
    expectNoContent(log);
    expect(log).toContain("exitCode=3");
    expect(log).toContain(`stderrChars=${DRAFT.length}`);
    expect(log).toContain("code=generation_failed");
  });

  it.each([
    ["pi", JSON.stringify({ type: "turn_end", message: { stopReason: "error", errorMessage: DRAFT } })],
    ["claude", JSON.stringify({ type: "result", is_error: true, result: DRAFT })],
    ["opencode", JSON.stringify({ type: "error", error: { data: { message: DRAFT } } })],
  ])("drops the error text %s reports in its output", async (provider, stdout) => {
    const { code, log } = await cli(provider, { stdout });
    expect(code).toBe("generation_failed");
    expectNoContent(log);
  });

  it("drops the exception of a CLI that could not start", async () => {
    const { code, log } = await rewrite({}, { spawn: () => Promise.reject(new Error(DRAFT)) });
    expect(code).toBe("spawn_failed");
    expectNoContent(log);
    expect(log).toContain("debug cli spawn failed ");
  });

  it.each(["rejects the turn", "fails the turn", "exits"])("drops what codex says when it %s", async (failure) => {
    let notify: (event: CodexNotification) => void = () => undefined;
    let exit: (reason: string) => void = () => undefined;
    const connection: CodexConnection = {
      pid: 7,
      notify: () => undefined,
      close: () => undefined,
      onExit: (listener) => { exit = listener; },
      onNotification: (listener) => { notify = listener; return () => undefined; },
      request: async (method) => {
        if (method === "thread/start") return { thread: { id: "thread-1" } };
        if (method === "turn/start") {
          if (failure === "rejects the turn") throw new Error(DRAFT);
          if (failure === "exits") exit(DRAFT);
          else notify({ method: "turn/completed", params: { threadId: "thread-1", turn: { status: "failed", error: { message: DRAFT } } } });
        }
        return {};
      },
    };
    const codex = createCodexSessions(() => connection);
    const { code, log } = await rewrite({}, { codex }, "codex");
    codex.close();
    expect(code).toBe("generation_failed");
    expectNoContent(log);
    expect(log).toContain("debug codex thread ");
  });
});

it("debug log: a successful rewrite records sizes, not text", async () => {
  const { code, log } = await api(() => chat(`${DRAFT}\n${ANSWER}`));
  expect(code).toBeNull();
  expectNoContent(log);
  expect(log).toContain("rewrite success");
  expect(log).toContain(`draftChars=${DRAFT.length}`);
});
