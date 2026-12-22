import { chmod, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createCodexSessions } from "../../server/transports/cli/codex-sessions.js";
import { piFamily } from "../../server/transports/cli/family.js";
import { runCliRewrite } from "../../server/transports/cli/runner.js";

/** Real processes: stand-in CLIs on PATH, each with a child of its own, in a private temp directory. */

const RECORD = `
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "inherit" });
fs.appendFileSync(process.env.PK_PIDS, process.pid + "\\n" + child.pid + "\\n");
`;

/** Speaks enough app-server JSON-RPC; a turn whose draft says "hang" ends only when interrupted. */
const CODEX = `${RECORD}
let threads = 0, turns = 0;
const send = (message) => process.stdout.write(JSON.stringify(message) + "\\n");
const end = (threadId, id, status) => send({ method: "turn/completed", params: { threadId, turn: { id, status } } });
require("node:readline").createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined) return;
  if (method === "thread/start") return send({ id, result: { thread: { id: "t" + ++threads } } });
  if (method === "turn/interrupt") { send({ id, result: {} }); return end(params.threadId, params.turnId, "interrupted"); }
  if (method !== "turn/start") return send({ id, result: {} });
  const turnId = "u" + ++turns;
  send({ id, result: { turn: { id: turnId } } });
  if (params.input[0].text === "hang") return;
  setTimeout(() => {
    send({ method: "item/completed", params: { threadId: params.threadId, item: { type: "agentMessage", text: "answer" } } });
    end(params.threadId, turnId, "completed");
  }, 1200);
});
`;

let root = "";
let scratch = "";

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "pk-leftovers-"));
  scratch = path.join(root, "tmp");
  await mkdir(scratch);
  await mkdir(path.join(root, "bin"));
  for (const [name, body] of [["codex", CODEX], ["pi", `${RECORD}\nsetInterval(() => {}, 1000);`]] as const) {
    const file = path.join(root, "bin", name);
    await writeFile(file, `#!${process.execPath}\n${body}`);
    await chmod(file, 0o755);
  }
  vi.stubEnv("PATH", `${path.join(root, "bin")}${path.delimiter}${process.env.PATH ?? ""}`);
  vi.stubEnv("TMPDIR", scratch);
  vi.stubEnv("PK_PIDS", path.join(root, "pids"));
});

afterEach(async () => {
  for (const pid of await alive()) process.kill(pid, "SIGKILL");
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

async function started(): Promise<number[]> {
  const text = await readFile(path.join(root, "pids"), "utf8").catch(() => "");
  return text.split("\n").filter((line) => line !== "").map(Number);
}

async function alive(): Promise<number[]> {
  return (await started()).filter((pid) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  });
}

async function expectNothingLeft(processes: number): Promise<void> {
  expect(await started()).toHaveLength(processes);
  await vi.waitFor(async () => {
    expect(await alive()).toEqual([]);
    expect(await readdir(scratch)).toEqual([]);
  }, 3_000);
}

const INPUT = { model: "m", effort: null, systemPrompt: "RULES", taskPrompt: "draft", timeoutMs: 8_000 };

it.skipIf(process.platform === "win32")("a timed-out process rewrite leaves no process or directory", async () => {
  const result = await runCliRewrite({ family: piFamily, model: "m", thinkingOptionId: null, systemPrompt: "RULES", taskPrompt: "draft", timeoutMs: 800 });
  expect(result).toMatchObject({ ok: false, code: "timeout" });
  await expectNothingLeft(2);
});

it.skipIf(process.platform === "win32")("a timed-out codex rewrite on its own leaves no process or directory", async () => {
  const sessions = createCodexSessions();
  expect(await sessions.run({ ...INPUT, taskPrompt: "hang", timeoutMs: 800 })).toMatchObject({ ok: false, code: "timeout" });
  await expectNothingLeft(2);
  sessions.close();
});

it.skipIf(process.platform === "win32")("a codex rewrite survives another one's timeout, and closing leaves nothing", async () => {
  const sessions = createCodexSessions();
  const [late, other] = await Promise.all([sessions.run({ ...INPUT, taskPrompt: "hang", timeoutMs: 800 }), sessions.run(INPUT)]);
  expect(late).toMatchObject({ ok: false, code: "timeout" });
  expect(other).toEqual({ ok: true, text: "answer" });
  expect(await sessions.run(INPUT)).toEqual({ ok: true, text: "answer" });
  sessions.close();
  await expectNothingLeft(2);
});
