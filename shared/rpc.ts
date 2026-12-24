import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";
import { ACTION_ID_PATTERN, actionPackSchema, actionOverridesSchema } from "./action-registry/schema.js";
import { apiEndpointSchema } from "./api-protocol.js";

export const rewriteErrorCodeSchema = z.enum([
  "invalid_model",
  "invalid_selection",
  "unknown_action",
  "timeout",
  "empty_output",
  "unsupported_provider",
  "spawn_failed",
  "missing_api_key",
  "api_endpoint_unknown",
  "api_http_error",
  "api_bad_response",
  "protected_literal_loss",
  "generation_failed",
  "settings_unreadable",
  "cancelled",
  "job_lost",
]);

export const rewriteErrorSchema = z.object({
  code: rewriteErrorCodeSchema,
  message: z.string().min(1),
});

export const rewriteModelSchema = z.object({
  provider: z.string().min(1),
  model: z.string().min(1).nullable(),
  thinkingOptionId: z.string().min(1).nullable(),
});

export const rewriteOutcomeSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ok"),
    rewrittenPrompt: z.string().min(1),
    model: rewriteModelSchema,
    durationMs: z.number().nonnegative(),
    /** Time spent in the model call alone, so a slow rewrite can be blamed on the right side. */
    modelMs: z.number().nonnegative(),
  }),
  z.object({
    status: z.literal("error"),
    error: rewriteErrorSchema,
  }),
]);

/** Chosen by the client, so a start whose answer was lost can still be asked about. */
const rewriteJobIdSchema = z.string().min(8).max(64);

export const MAX_PROMPT_CHARS = 50_000;

/**
 * Starts a rewrite that outlives this call: the daemon keeps the job and its outcome, and
 * `rewriteWatch` hands the outcome to whoever asks. Starting a known id runs nothing again.
 */
export const rewriteStartRpc = defineRpc({
  name: "prompt-kit.rewrite.start",
  input: z.object({
    jobId: rewriteJobIdSchema,
    actionId: z.string().regex(ACTION_ID_PATTERN),
    /** Null for a Composer with no agent yet; Paseo names no workspace there either. */
    agentId: z.string().min(1).nullable(),
    workspaceId: z.string().min(1).nullable(),
    /** What a new agent is set to run with, while there is no agent to ask. */
    draftModel: rewriteModelSchema.optional(),
    originalPrompt: z.string().min(1).max(MAX_PROMPT_CHARS),
  }),
  output: z.object({ limitMs: z.number().positive() }),
});

/** Stops the job under this id, or keeps a start still on its way from running. */
export const rewriteCancelRpc = defineRpc({
  name: "prompt-kit.rewrite.cancel",
  input: z.object({ jobId: rewriteJobIdSchema }),
  /** `stopped` is false when the rewrite had already ended by itself. */
  output: z.object({ stopped: z.boolean() }),
});

/** An app that someone is looking at has the outcome, so nobody needs a notification. */
export const rewriteSeenRpc = defineRpc({
  name: "prompt-kit.rewrite.seen",
  input: z.object({ jobId: rewriteJobIdSchema }),
  output: z.object({}),
});

/** Sends one event, the outcome, as soon as there is one; then closes. */
export const rewriteWatch = defineSubscription({
  name: "prompt-kit.rewrite.watch",
  input: z.object({ jobId: rewriteJobIdSchema }),
  event: rewriteOutcomeSchema,
});

export const actionChoiceSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  icon: z.string().min(1),
});

/** What the app draws beside a Composer by; sent at once and again after every settings change. */
export const enabledActionsWatch = defineSubscription({
  name: "prompt-kit.actions.enabled",
  input: z.object({}),
  event: z.discriminatedUnion("status", [
    z.object({
      status: z.literal("ready"),
      actions: z.array(actionChoiceSchema),
      /** Whether a rewrite takes its model from the Composer, so a new agent must have one chosen. */
      needsModel: z.boolean(),
      runningEffect: z.boolean(),
    }),
    z.object({ status: z.literal("unreadable"), error: z.string().min(1) }),
  ]),
});

export const actionSummarySchema = z.object({
  id: z.string().min(1),
  version: z.number().int().positive(),
  enabledByDefault: z.boolean(),
  title: z.string().min(1),
  description: z.string().min(1),
  icon: z.string().min(1),
  /** True for an action the user wrote in Settings, false for a bundled pack. */
  custom: z.boolean(),
  system: z.string(),
  task: z.string(),
  modified: z.boolean(),
});

export const rejectedPackSchema = z.object({
  source: z.string().min(1),
  reason: z.string().min(1),
});

/**
 * The registry for the settings screen's unsaved draft, with no switches applied: a pure
 * function of the bundled packs plus the `customActions` it is given.
 */
export const actionsListRpc = defineRpc({
  name: "prompt-kit.actions.list",
  input: z.object({
    customActions: z.array(actionPackSchema),
    actionOverrides: actionOverridesSchema.default({}),
  }),
  output: z.object({
    actions: z.array(actionSummarySchema),
    rejected: z.array(rejectedPackSchema),
  }),
});

export const thinkingOptionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
});

export const providerModelSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  thinkingOptions: z.array(thinkingOptionSchema),
  defaultThinkingOptionId: z.string().min(1).nullable(),
});

export const providerCatalogEntrySchema = z.object({
  provider: z.string().min(1),
  label: z.string().min(1),
  available: z.boolean(),
  models: z.array(providerModelSchema),
});

export const providerCatalogRpc = defineRpc({
  name: "prompt-kit.providers",
  input: z.object({ cwd: z.string().min(1).optional() }),
  output: z.object({
    providers: z.array(providerCatalogEntrySchema),
  }),
});

/**
 * Checks one API endpoint from the settings screen: resolves its key, asks the
 * endpoint which models it offers, and reports the outcome.
 *
 * It exists so a wrong base URL, a missing key or an unreachable host is found on
 * the settings screen rather than on the next rewrite. The answer never carries a
 * key value: a failure names the variable, never the secret.
 */
export const apiTestRpc = defineRpc({
  name: "prompt-kit.api.test",
  input: z.object({
    endpoint: apiEndpointSchema,
    secretsDir: z.string().min(1).nullable(),
  }),
  output: z.discriminatedUnion("status", [
    z.object({
      status: z.literal("ok"),
      models: z.array(z.string()),
    }),
    z.object({
      status: z.literal("error"),
      error: rewriteErrorSchema,
    }),
  ]),
});

const secretsResultSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("ok") }),
  z.object({ status: z.literal("error"), message: z.string() }),
]);

/**
 * Stores one secrets.json entry on the daemon (`value`), or removes it (`null`).
 * Write-only: no RPC ever returns a key value.
 */
export const secretsWriteRpc = defineRpc({
  name: "prompt-kit.secrets.write",
  input: z.object({
    secretsDir: z.string().min(1).nullable(),
    name: z.string().min(1).max(120),
    value: z.string().trim().min(1).max(4_096).nullable(),
  }),
  output: secretsResultSchema,
});

/** Whether secrets.json holds a value for `name`; the answer is a boolean, never the value. */
export const secretsStatusRpc = defineRpc({
  name: "prompt-kit.secrets.status",
  input: z.object({
    secretsDir: z.string().min(1).nullable(),
    name: z.string().min(1).max(120),
  }),
  output: z.discriminatedUnion("status", [
    z.object({ status: z.literal("ok"), stored: z.boolean() }),
    z.object({ status: z.literal("error"), message: z.string() }),
  ]),
});

export type RewriteStart = z.output<typeof rewriteStartRpc.input>;
export type DraftModel = z.output<typeof rewriteModelSchema>;
export type RewriteOutcome = z.output<typeof rewriteOutcomeSchema>;
export type ActionChoice = z.output<typeof actionChoiceSchema>;
export type EnabledActions = z.output<typeof enabledActionsWatch.event>;
export type RewriteError = z.output<typeof rewriteErrorSchema>;
export type ActionSummary = z.output<typeof actionSummarySchema>;
export type ActionsListOutput = z.output<typeof actionsListRpc.output>;
export type ProviderCatalogOutput = z.output<typeof providerCatalogRpc.output>;
export type ApiTestInput = z.output<typeof apiTestRpc.input>;
export type ApiTestOutput = z.output<typeof apiTestRpc.output>;
