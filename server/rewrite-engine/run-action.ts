import { randomUUID } from "node:crypto";
import { isActionEnabled } from "../../shared/action-registry/enabled.js";
import { buildTaskPrompt } from "../../shared/action-registry/wrapper.js";
import { resolveAction } from "../../shared/action-registry/registry.js";
import { buildSystemPrompt } from "../../shared/action-registry/rewrite-contract.js";
import { resolveLanguage } from "../../shared/language-registry/registry.js";
import type { RewriteOutcome, RewriteStart } from "../../shared/rpc.js";
import type { PromptKitSettings } from "../../shared/settings.js";
import type { CodexSessions } from "../transports/cli/codex-sessions.js";
import type { CliSpawner } from "../transports/cli/process.js";
import { createTrace, pluginLog } from "../log.js";
import type { PaseoApi } from "../paseo-types.js";
import { resolveAnswerLanguage } from "./answer-language.js";
import { runRewrite, type RewriteControl } from "./engine.js";

export interface ActionRunnerDependencies {
  /** Test seam: replaces the CLI spawner underneath the rewrite engine. */
  spawn?: CliSpawner;
  /** The warm codex server; the composition root creates one when a test does not. */
  codex?: CodexSessions;
  /** Test seam: replaces the HTTP call underneath the API runner. */
  fetch?: typeof globalThis.fetch;
  /** Test seam: replaces the environment an API key is read from. */
  env?: NodeJS.ProcessEnv;
}

export type ActionRequest = Omit<RewriteStart, "jobId"> & { settings: PromptKitSettings };

/** Runs one action over one prompt, then logs the outcome without any prompt or answer text. */
export function createActionRunner(dependencies: ActionRunnerDependencies = {}) {
  return async function runAction(
    paseo: PaseoApi,
    input: ActionRequest,
    control: RewriteControl = {},
  ): Promise<RewriteOutcome> {
    let action: ReturnType<typeof resolveAction>;
    try { action = resolveAction(input.actionId, input.settings.customActions, input.settings.actionOverrides); }
    catch { return { status: "error", error: { code: "unknown_action", message: "The action instructions are invalid. Fix them in PromptKit settings." } }; }
    if (action === null) {
      pluginLog.error({ action: input.actionId }, "rewrite refused: unknown action");
      return {
        status: "error",
        error: {
          code: "unknown_action",
          message: `No action pack provides "${input.actionId}".`,
        },
      };
    }

    if (!isActionEnabled(action, input.settings)) {
      return { status: "error", error: { code: "unknown_action", message: "This action is disabled in PromptKit settings." } };
    }
    const language = resolveLanguage(input.settings.outputLanguage);
    if (language === undefined) {
      pluginLog.error({ language: input.settings.outputLanguage }, "rewrite refused: unknown language");
      return {
        status: "error",
        error: {
          code: "invalid_selection",
          message: `No output language is loaded with the id "${input.settings.outputLanguage}".`,
        },
      };
    }

    const answerLanguage = resolveAnswerLanguage(language, input.originalPrompt);
    const startedAt = Date.now();
    const trace = createTrace(input.settings.debugLog, randomUUID().slice(0, 8));
    trace("rewrite start", {
      action: input.actionId,
      agentId: input.agentId,
      workspaceId: input.workspaceId,
      language: input.settings.outputLanguage,
      transport: input.settings.transport,
      modelMode: input.settings.modelMode,
      timeoutMs: input.settings.timeoutMs,
      draftChars: input.originalPrompt.length,
    });

    const output = await runRewrite(
      paseo,
      {
        agentId: input.agentId,
        workspaceId: input.workspaceId,
        draftModel: input.draftModel,
        systemPrompt: buildSystemPrompt(action),
        originalPrompt: input.originalPrompt,
        taskPrompt: buildTaskPrompt(action, input.originalPrompt, answerLanguage?.instruction ?? null),
        answerLanguage: answerLanguage?.id ?? null,
      },
      {
        settings: input.settings,
        ...(dependencies.spawn === undefined ? {} : { spawn: dependencies.spawn }),
        ...(dependencies.codex === undefined ? {} : { codex: dependencies.codex }),
        ...(dependencies.fetch === undefined ? {} : { fetch: dependencies.fetch }),
        ...(dependencies.env === undefined ? {} : { env: dependencies.env }),
        ...control,
        trace,
      },
    );

    if (output.status === "ok") {
      pluginLog.info(
        {
          action: input.actionId,
          transport: input.settings.transport,
          provider: output.model.provider,
          model: output.model.model,
          durationMs: output.durationMs,
          modelMs: output.modelMs,
        },
        "rewrite success",
      );
    } else {
      pluginLog.error(
        {
          action: input.actionId,
          transport: input.settings.transport,
          code: output.error.code,
          durationMs: Date.now() - startedAt,
        },
        "rewrite failed",
      );
      trace("rewrite failed", { code: output.error.code });
    }
    return output;
  };
}

export type ActionRunner = ReturnType<typeof createActionRunner>;
