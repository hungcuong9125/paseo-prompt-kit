import type { DraftModel, RewriteOutcome } from "../../shared/rpc.js";
import { effectiveTimeoutMs, type PromptKitSettings } from "../../shared/settings.js";
import { noTrace, type Trace } from "../log.js";
import { resolveTarget } from "../model-resolver/resolver.js";
import type { PaseoApi } from "../paseo-types.js";
import { runApiRewrite } from "../transports/api/runner.js";
import type { CodexSessions } from "../transports/cli/codex-sessions.js";
import type { CliSpawner } from "../transports/cli/process.js";
import { runCliRewrite } from "../transports/cli/runner.js";
import { RewriteDeadline, rewriteCancelled, rewriteTimeout } from "./deadline.js";
import { validateRewriteOutput } from "./output-validator.js";

export interface RewriteRequest {
  /** Null for a Composer that has no agent yet. */
  agentId: string | null;
  workspaceId: string | null;
  /** What a new agent is set to run with, while there is no agent. */
  draftModel?: DraftModel | undefined;
  systemPrompt: string;
  /** The user's own prompt; protected-literal validation runs against this, not the wrapper. */
  originalPrompt: string;
  taskPrompt: string;
  /** The language the answer must be in: the chosen one, else the draft's own; null when that is unclear. */
  answerLanguage: string | null;
}

export interface RewriteControl {
  /** Stops the rewrite, its CLI process or its HTTP call. */
  signal?: AbortSignal;
  /** Called once the target is settled; the rewrite makes no Paseo call after it. */
  onTarget?: () => void;
}

export interface RewriteDependencies extends RewriteControl {
  settings: PromptKitSettings;
  /** Overrides the request timeout; tests use it to exercise the timeout path. */
  timeoutMs?: number;
  /** Test seam: replaces the process spawner under the CLI runner. */
  spawn?: CliSpawner;
  /** The warm codex server; the composition root owns one for the plugin's lifetime. */
  codex?: CodexSessions;
  /** Test seam: replaces the HTTP call under the API runner. */
  fetch?: typeof globalThis.fetch;
  /** Test seam: replaces the environment an API key is read from. */
  env?: NodeJS.ProcessEnv;
  /** Debug detail lines; a no-op unless `debugLog` is on. */
  trace?: Trace;
}

/** `url:1,filename:2`, in first-seen order. */
function countKinds(kinds: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const kind of kinds) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return [...counts].map(([kind, count]) => `${kind}:${count}`).join(",");
}

/** resolve target → run transport → validate. Every failure is a typed error. */
export async function runRewrite(
  paseo: PaseoApi,
  request: RewriteRequest,
  dependencies: RewriteDependencies,
): Promise<RewriteOutcome> {
  const startedAt = Date.now();
  const settings = dependencies.settings;
  const timeoutMs = dependencies.timeoutMs ?? effectiveTimeoutMs(settings.timeoutMs);
  const trace = dependencies.trace ?? noTrace;

  const deadline = new RewriteDeadline(timeoutMs, dependencies.signal);
  try {
  const target = await deadline.wait(resolveTarget(paseo, request, settings));
  dependencies.onTarget?.();
  if (!target.ok) {
    trace("target refused", { code: target.error.code, message: target.error.message });
    return { status: "error", error: target.error };
  }
  trace("target", {
    via: target.via,
    ...(target.via === "api"
      ? { endpoint: target.endpoint.id, model: target.model }
      : { family: target.family.id, model: target.model.model, thinking: target.model.thinkingOptionId }),
    timeoutMs,
  });

  const modelStartedAt = Date.now();
  const generated = await deadline.wait((async () =>
    target.via === "api"
      ? await runApiRewrite(
          {
            endpoint: target.endpoint,
            model: target.model,
            systemPrompt: request.systemPrompt,
            taskPrompt: request.taskPrompt,
            draft: request.originalPrompt,
            timeoutMs: deadline.remaining(),
            signal: deadline.signal,
            secretsDir: settings.secretsDir,
          },
          {
            ...(dependencies.fetch === undefined ? {} : { fetch: dependencies.fetch }),
            ...(dependencies.env === undefined ? {} : { env: dependencies.env }),
            trace,
          },
        )
      : await runCliRewrite(
          {
            family: target.family,
            model: target.model.model ?? "",
            thinkingOptionId: target.model.thinkingOptionId,
            systemPrompt: request.systemPrompt,
            taskPrompt: request.taskPrompt,
            timeoutMs: deadline.remaining(),
            signal: deadline.signal,
          },
          {
            ...(dependencies.spawn === undefined ? {} : { spawn: dependencies.spawn }),
            ...(dependencies.codex === undefined ? {} : { codex: dependencies.codex }),
            trace,
          },
        ))());
  const modelMs = Date.now() - modelStartedAt;
  if (dependencies.signal?.aborted) return rewriteCancelled();
  if (!generated.ok) {
    return { status: "error", error: { code: generated.code, message: generated.message } };
  }

  const validated = validateRewriteOutput({
    originalPrompt: request.originalPrompt,
    output: generated.text,
    answerLanguage: request.answerLanguage,
  });
  if (!validated.ok) {
    trace("output refused", () => ({
      code: validated.error.code,
      reason: validated.reason,
      ...(validated.lostKinds.length === 0 ? {} : { lost: countKinds(validated.lostKinds) }),
      outputChars: generated.text.length,
    }));
    return { status: "error", error: validated.error };
  }

  return {
    status: "ok",
    rewrittenPrompt: validated.text,
    model: target.via === "api" ? target.reported : target.model,
    durationMs: Date.now() - startedAt,
    modelMs,
  };
  } catch {
    if (dependencies.signal?.aborted) return rewriteCancelled();
    if (deadline.signal.aborted) return rewriteTimeout();
    return { status: "error", error: { code: "generation_failed", message: "The rewrite could not complete. Check the provider configuration." } };
  } finally { deadline.dispose(); }
}
