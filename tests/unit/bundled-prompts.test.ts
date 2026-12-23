import { describe, expect, it } from "vitest";
import { enabledActions } from "../../client/actions/enabled.js";
import { ACTION_SAMPLES } from "../../client/settings/action-samples.js";
import { freeActionId } from "../../client/settings/custom-actions.js";
import { createRewriteHandler } from "../../server/rewrite-engine/handler.js";
import { actionRegistry, listActions, summarizeActions } from "../../shared/action-registry/registry.js";
import { REWRITE_CONTRACT } from "../../shared/action-registry/rewrite-contract.js";
import { resolveLanguage } from "../../shared/language-registry/registry.js";
import { promptKitSettingsSchema } from "../../shared/settings.js";
import { createRewriteHarness, settings } from "../server/harness.js";

const OFF_BY_DEFAULT = ["review-work", "qa-check", "hand-over", "short-direct"];

/** What the model is sent for one rewrite, read from the request body. */
async function sentMessages(patch: Parameters<typeof settings>[0], draft: string, actionId = "general") {
  let body = "";
  const output = await createRewriteHandler({
    env: { KEY: "k" },
    fetch: (async (_url: unknown, init?: RequestInit) => {
      body = String(init?.body);
      return Response.json({ choices: [{ message: { content: draft }, finish_reason: "stop" }] });
    }) as typeof globalThis.fetch,
  })(
    {
      actionId,
      agentId: null,
      workspaceId: "w",
      originalPrompt: draft,
      settings: await settings({
        transport: "api",
        apiEndpointId: "e",
        apiModel: "m",
        apiEndpoints: [
          { id: "e", label: "E", protocol: "openai", baseUrl: "https://api.example.com/v1", keySource: "env", apiKeyEnv: "KEY", accountIdVar: "", models: ["m"] },
        ],
        ...patch,
      }),
    },
    { paseo: createRewriteHarness({}).paseo } as never,
  );
  const messages = body === "" ? [] : (JSON.parse(body) as { messages: { role: string; content: string }[] }).messages;
  return { output, system: messages.find((m) => m.role === "system")?.content, task: messages.find((m) => m.role === "user")?.content };
}

describe("bundled prompts", () => {
  // Fails if an update switches a prompt on for people who never asked for it.
  it("ship with General alone on", () => {
    const actions = summarizeActions([]).actions;
    expect(actions.map((action) => action.id)).toEqual(["general", ...OFF_BY_DEFAULT]);
    expect(enabledActions(actions, promptKitSettingsSchema.parse({})).map((action) => action.id)).toEqual(["general"]);
  });

  // Fails if a prompt someone switched off is offered or run, or one they switched on is not.
  it.each(OFF_BY_DEFAULT)("%s runs only once it is switched on", async (id) => {
    expect((await sentMessages({}, "check the export", id)).output).toMatchObject({ status: "error" });
    expect((await sentMessages({ actionEnabled: { [id]: true } }, "check the export", id)).output).toMatchObject({ status: "ok" });
    const off = promptKitSettingsSchema.parse({ actionEnabled: { [id]: false } });
    expect(off.actionEnabled).toEqual({ [id]: false });
    expect(enabledActions(summarizeActions([]).actions, off).map((action) => action.id)).not.toContain(id);
  });

  // Fails if a sample id collides with a bundled one, which would drop both.
  it("share no id with a sample, and a copied sample steps aside from a bundled id", () => {
    const bundled = new Set(listActions().map((action) => action.id));
    for (const { pack } of ACTION_SAMPLES) expect(bundled.has(pack.id), pack.id).toBe(false);
    for (const id of bundled) expect(bundled.has(freeActionId(id, bundled))).toBe(false);
  });

  // Fails if one hand-written id collision takes General or the other prompts down with it.
  it("keep the rest loaded when a custom action already owns one of the ids", () => {
    const custom = { ...ACTION_SAMPLES[0]!.pack, id: OFF_BY_DEFAULT[0]! };
    const registry = actionRegistry([custom]);
    expect(registry.actions.map((action) => action.id)).toEqual(["general", ...OFF_BY_DEFAULT.slice(1)]);
    expect(registry.rejected.map((entry) => entry.source)).toContain(custom.id);
  });
});

describe("a saved edit of General", () => {
  const edit = {
    system: "Action: improve the draft so the agent can act on it the first time. End with how the agent knows it is done.",
    task: "Improve the draft below.",
  };
  const draft = "Em sẽ trực giúp anh tới 5h chiều nhé, anh phải ra ngoài. bạn nào xong thì bảo bạn ấy báo lại cho em.";

  // Fails if an update rewrites, drops or stops using the edit, or leaves it without the shared rules.
  it("is stored and sent word for word, under the shared rules and the language instruction", async () => {
    const stored = { actionOverrides: { general: edit }, outputLanguage: "vi" };
    expect(promptKitSettingsSchema.parse(stored).actionOverrides).toEqual({ general: edit });
    const { output, system, task } = await sentMessages(stored, draft);
    expect(output).toMatchObject({ status: "ok" });
    expect(system).toBe(`${REWRITE_CONTRACT}\n\n${edit.system}`);
    expect(task).toContain(edit.task);
    expect(task).toContain(resolveLanguage("vi")!.instruction);
  });

  // Fails if the bundled default is not what returns once the edit is reset.
  it("gives way to the bundled default only when it is reset", async () => {
    const bundled = listActions().find((action) => action.id === "general")!;
    expect((await sentMessages({ actionOverrides: {} }, draft)).system).toBe(`${REWRITE_CONTRACT}\n\n${bundled.systemPrompt}`);
  });
});

describe("the language a rewrite is asked for", () => {
  // Fails if the draft's own language stops being named to the model, whatever examples the rules carry.
  it.each([
    ["en", "review the checkout flow for bugs, report only; don't fix anything"],
    ["ja", "注文一覧にページネーションを追加して、don't change DB schema"],
  ])("is the draft's own, named: %s", async (id, draft) => {
    const { task } = await sentMessages({ actionEnabled: { "review-work": true } }, draft, "review-work");
    expect(task).toContain(`Output language: ${resolveLanguage(id)!.instruction}`);
  });

  it("is the chosen one when a person chose one", async () => {
    const { task } = await sentMessages({ outputLanguage: "ko" }, "review the checkout flow for bugs");
    expect(task).toContain(`Output language: ${resolveLanguage("ko")!.instruction}`);
    expect(task).not.toContain(resolveLanguage("en")!.instruction);
  });
});
