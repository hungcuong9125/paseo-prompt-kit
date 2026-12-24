import { describe, expect, it } from "vitest";
import {
  isDedicatedSelectionComplete,
  promptKitSettings,
  promptKitSettingsSchema,
} from "../../shared/settings.js";

describe("prompt kit settings", () => {
  it("parses an empty document into defaults", async () => {
    const values = await promptKitSettingsSchema.parseAsync({});
    expect(values).toEqual({
      modelMode: "current",
      transport: "cli",
      dedicatedProvider: null,
      dedicatedModel: null,
      dedicatedThinkingOptionId: null,
      providerCli: {},
      apiEndpoints: [],
      apiEndpointId: null,
      apiModel: null,
      customActions: [],
      apiEndpointByProvider: {},
      secretsDir: null,
      timeoutMs: 25_000,
      debugLog: false,
      runningEffect: true,
      actionEnabled: {},
      actionOverrides: {},
      outputLanguage: "source",
    });
  });

  it("loads a document saved before the running effect could be switched, unchanged and with the effect on", async () => {
    const saved = {
      modelMode: "dedicated",
      transport: "api",
      dedicatedProvider: "claude",
      dedicatedModel: "example-model",
      dedicatedThinkingOptionId: "high",
      providerCli: { gateway: "opencode" },
      apiEndpoints: [
        { id: "local", label: "Local", protocol: "openai", baseUrl: "http://localhost:9/v1", keySource: "env", apiKeyEnv: "LOCAL_KEY", accountIdVar: "", models: ["example-small"] },
      ],
      apiEndpointId: "local",
      apiModel: "example-small",
      apiEndpointByProvider: { opencode: "local" },
      secretsDir: "~/keys",
      timeoutMs: 20_000,
      debugLog: true,
      actionEnabled: { general: false, "my-own": true },
      customActions: [
        { schemaVersion: 1, id: "my-own", version: 3, title: "Mine", description: "My own prompt.", icon: "Star", enabledByDefault: true, context: { mode: "prompt-only" }, output: { mode: "replace-composer" }, system: "Be brief.", task: "Rewrite the draft." },
      ],
      actionOverrides: { general: { system: "Keep my jokes.", task: "Tidy up the draft." } },
      outputLanguage: "vi",
    };
    expect(await promptKitSettingsSchema.parseAsync(saved)).toEqual({ ...saved, runningEffect: true });
  });

  it("maps a provider id to a CLI family, defaulting to none", async () => {
    const values = await promptKitSettingsSchema.parseAsync({});
    // No mapping is invented: an id that names no supported CLI fails closed.
    expect(values.providerCli).toEqual({});
    const mapped = await promptKitSettingsSchema.parseAsync({
      providerCli: { "gateway": "opencode" },
    });
    expect(mapped.providerCli).toEqual({ "gateway": "opencode" });
  });

  it("treats an absent action toggle as the pack default and an explicit one as the user's choice", async () => {
    const values = await promptKitSettingsSchema.parseAsync({
      actionEnabled: { general: false },
    });
    expect(values.actionEnabled).toEqual({ general: false });
    // A key the document does not carry is absent, not false: the pack's own
    // `enabledByDefault` decides, so a newly added pack needs no migration.
    expect(values.actionEnabled["other"]).toBeUndefined();
  });

  it("is a version 1 host-scoped definition with the plugin id", () => {
    expect(promptKitSettings.id).toBe("prompt-kit");
    expect(promptKitSettings.version).toBe(1);
    expect(promptKitSettings.scope).toBe("host");
  });

  it("rejects an out-of-range timeout", async () => {
    await expect(promptKitSettingsSchema.parseAsync({ timeoutMs: 0 })).rejects.toThrow();
    await expect(promptKitSettingsSchema.parseAsync({ timeoutMs: 900_000 })).rejects.toThrow();
  });

  it("treats an incomplete dedicated selection as incomplete", async () => {
    const incomplete = await promptKitSettingsSchema.parseAsync({
      modelMode: "dedicated",
      dedicatedProvider: "claude",
    });
    expect(isDedicatedSelectionComplete(incomplete)).toBe(false);
    const complete = await promptKitSettingsSchema.parseAsync({
      modelMode: "dedicated",
      dedicatedProvider: "claude",
      dedicatedModel: "claude-opus-5",
    });
    expect(isDedicatedSelectionComplete(complete)).toBe(true);
  });
});

describe("provider CLI mapping", () => {
  it("accepts a supported family id and rejects an unknown one", async () => {
    const values = await promptKitSettingsSchema.parseAsync({
      providerCli: { "gateway": "opencode", "pi-custom": "pi" },
    });
    expect(values.providerCli).toEqual({ "gateway": "opencode", "pi-custom": "pi" });
    await expect(
      promptKitSettingsSchema.parseAsync({ providerCli: { "unknown": "gemini" } }),
    ).rejects.toThrow();
  });
});
