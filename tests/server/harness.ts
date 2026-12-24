import type { PaseoApi } from "@getpaseo/client";
import contribute from "../../index.server.js";
import type { RewriteOutcome, RewriteStart } from "../../shared/rpc.js";
import type { ActionRunnerDependencies } from "../../server/rewrite-engine/run-action.js";
import { promptKitSettingsSchema, type PromptKitSettings } from "../../shared/settings.js";
import type { CliRunInput, CliRunResult, CliSpawner } from "../../server/transports/cli/process.js";
import type { CodexRewriteInput, CodexSessions } from "../../server/transports/cli/codex-sessions.js";

export interface FakeAgent {
  id: string;
  title: string | null;
  provider: string;
  model: string | null;
  thinkingOptionId: string | null;
  effectiveThinkingOptionId: string | null;
  cwd: string;
  runtimeInfo: { provider: string; model?: string | null } | undefined;
}

export interface CatalogEntry {
  provider: string;
  available: boolean;
  models: string[];
  thinking?: string[];
}

export interface Harness {
  paseo: PaseoApi;
  /** The CLI process spawner, wired into `runRewrite` by the caller. */
  spawn: CliSpawner;
  /** Every CLI process the rewrite started, in order. */
  spawned: CliRunInput[];
  /** Working directories the runner was given; each is deleted after the run. */
  scratchDirs: string[];
  /** Calls that would touch the primary conversation; must stay at ["refresh"]. */
  mainAgentCalls: string[];
  /** The warm codex server, faked: records each rewrite instead of starting `codex app-server`. */
  codex: CodexSessions;
  /** Every rewrite the codex server was asked for, in order. */
  codexRuns: CodexRewriteInput[];
}

export interface HarnessInput {
  agent?: Partial<FakeAgent>;
  models?: CatalogEntry[];
  /** Simulates the provider RPC failing while the daemon is up. */
  catalogError?: Error;
  /** Overrides the captured CLI result. */
  cliResult?: Partial<CliRunResult>;
}

/** A CLI result shaped like a real `--mode json` run that answered successfully. */
export function cliStdout(text: string): string {
  return `${JSON.stringify({
    type: "turn_end",
    message: { role: "assistant", content: [{ type: "text", text }] },
  })}\n`;
}

/**
 * The output shape each CLI family actually emits, so a test that swaps the
 * process spawner still exercises the family's real parser, not a stand-in.
 */
export function stdoutFor(command: string, text: string): string {
  switch (command) {
    case "claude":
      return JSON.stringify({ type: "result", subtype: "success", result: text });
    case "opencode":
      return `${JSON.stringify({ type: "text", part: { type: "text", text } })}\n`;
    default:
      return cliStdout(text);
  }
}

export function createRewriteHarness(input: HarnessInput = {}): Harness {
  const agent: FakeAgent = {
    id: "agent-1",
    title: null,
    provider: "pi-custom",
    model: "acme/model-a",
    thinkingOptionId: "high",
    effectiveThinkingOptionId: "high",
    cwd: "/tmp/workspace",
    runtimeInfo: { provider: "pi-custom" },
    ...input.agent,
  };
  const spawned: CliRunInput[] = [];
  const scratchDirs: string[] = [];
  const mainAgentCalls: string[] = [];

  const paseo = {
    agents: {
      ref: (id: string) => ({
        id,
        refresh: async () => {
          mainAgentCalls.push("refresh");
          return { agent, project: null };
        },
        run: async () => {
          mainAgentCalls.push("run");
          throw new Error("The primary agent must never run a rewrite");
        },
        send: async () => {
          mainAgentCalls.push("send");
          throw new Error("The primary agent must never receive a rewrite");
        },
      }),
    },
    providers: {
      snapshot: async () => {
        if (input.catalogError) throw input.catalogError;
        return {
          entries: (input.models ?? []).map((entry) => ({
            provider: entry.provider,
            label: entry.provider,
            status: "ready",
            enabled: true,
            models: entry.models.map((id) => ({
              provider: entry.provider,
              id,
              label: id,
              thinkingOptions: (entry.thinking ?? []).map((thinking) => ({
                id: thinking,
                label: thinking,
              })),
              defaultThinkingOptionId: entry.thinking?.[0],
            })),
          })),
        };
      },
      listAvailable: async () => {
        if (input.catalogError) throw input.catalogError;
        return {
          providers: (input.models ?? []).map((entry) => ({
            provider: entry.provider,
            available: entry.available,
          })),
        };
      },
    },
  } as unknown as PaseoApi;

  const spawn: CliSpawner = async (run) => {
    spawned.push(run);
    scratchDirs.push(run.cwd);
    return {
      stdout: stdoutFor(run.command, "rewritten text"),
      stderr: "",
      exitCode: 0,
      timedOut: false,
      truncated: false,
      ...input.cliResult,
    };
  };

  const codexRuns: CodexRewriteInput[] = [];
  const codex: CodexSessions = {
    run: async (run) => {
      codexRuns.push(run);
      return { ok: true, text: "rewritten text" };
    },
    close: () => undefined,
  };

  return { paseo, spawn, spawned, scratchDirs, mainAgentCalls, codex, codexRuns };
}

export async function settings(overrides: Record<string, unknown> = {}): Promise<PromptKitSettings> {
  return promptKitSettingsSchema.parseAsync(overrides);
}

export const REWRITE_REQUEST = {
  agentId: "agent-1",
  workspaceId: "wks_1",
  systemPrompt: "SYSTEM",
  originalPrompt: "fix the bug",
  taskPrompt: "<draft>\nfix the bug\n</draft>",
  answerLanguage: null,
};

/** Loads the plugin's server entry over stored `values`; the result starts a rewrite and waits for it. */
export function servePlugin(paseo: PaseoApi, values: PromptKitSettings, dependencies: ActionRunnerDependencies) {
  type Handler = (input: unknown, context: unknown) => Promise<unknown>;
  const handlers = new Map<string, Handler>();
  contribute(
    {
      registerSettings: () => ({
        read: async () => ({ status: "ready", revision: "1", values }),
        subscribe: () => () => undefined,
      }),
      handle: (contract: { name: string }, handler: Handler) => void handlers.set(contract.name, handler),
      notifications: { send: async () => undefined },
    } as never,
    dependencies,
  );
  return async (request: Omit<RewriteStart, "jobId">): Promise<RewriteOutcome> => {
    const jobId = "job-under-test";
    await handlers.get("prompt-kit.rewrite.start")!({ jobId, ...request }, { paseo });
    let outcome: RewriteOutcome | undefined;
    const push = async (event: RewriteOutcome) => { outcome = event; };
    await handlers.get("prompt-kit.rewrite.watch")!({ jobId }, { paseo, push });
    return outcome!;
  };
}
