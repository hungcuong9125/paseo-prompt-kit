import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { noTrace, type Trace } from "../../log.js";
import { RewriteDeadline } from "../../rewrite-engine/deadline.js";
import { connectCodexAppServer, type CodexConnection, type CodexConnector } from "./codex-app-server.js";

export const IDLE_CLOSE_MS = 10 * 60_000;
/** How long the server has to end an abandoned turn before it is no longer trusted. */
const INTERRUPT_GRACE_MS = 5_000;

export interface CodexRewriteInput {
  readonly model: string;
  readonly effort: string | null;
  readonly systemPrompt: string;
  readonly taskPrompt: string;
  readonly timeoutMs: number;
  readonly signal?: AbortSignal;
}
export type CodexRewriteResult =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly code: "timeout" | "spawn_failed" | "empty_output" | "generation_failed"; readonly message: string };
export interface CodexSessions {
  run(input: CodexRewriteInput, trace?: Trace): Promise<CodexRewriteResult>;
  close(): void;
}

type Response = Record<string, unknown>;
interface Running { readonly connection: CodexConnection; readonly cwd: string; readonly exited: Promise<string> }
interface Server {
  ready: Promise<Running>;
  connection: CodexConnection | null;
  /** Rewrites still waiting for an answer from this server. */
  live: number;
  /** Takes no new rewrite, and closes once `live` reaches zero. */
  retired: boolean;
  closed: boolean;
  idle: ReturnType<typeof setTimeout> | undefined;
}

/** One rewrite's thread and turn, as far as they got. */
interface Conversation {
  readonly opening: Promise<Response>;
  threadId: string | null;
  starting: Promise<Response> | null;
  /** Resolves with the turn's final status, which `status` then holds. */
  readonly ended: Promise<string>;
  status: string | null;
  stopListening: () => void;
}

function identity(response: Response, key: "thread" | "turn"): string {
  const id = (response[key] as { id?: unknown } | undefined)?.id;
  if (typeof id !== "string") throw new Error(`Missing ${key} identity.`);
  return id;
}

function backgroundTimer(callback: () => void, ms: number): ReturnType<typeof setTimeout> {
  const timer = setTimeout(callback, ms);
  (timer as unknown as { unref?: () => void }).unref?.();
  return timer;
}

/** Reuses the process only; every rewrite owns an ephemeral, single-use conversation. */
export function createCodexSessions(
  connect: CodexConnector = connectCodexAppServer,
  { interruptGraceMs = INTERRUPT_GRACE_MS }: { interruptGraceMs?: number } = {},
): CodexSessions {
  /** Every server not yet closed; new rewrites join `current`. */
  const servers = new Set<Server>();
  let current: Server | null = null;

  function close(server: Server): void {
    if (server.closed) return;
    server.closed = true;
    servers.delete(server);
    if (current === server) current = null;
    clearTimeout(server.idle);
    server.connection?.close();
    void server.ready.then(({ cwd }) => rm(cwd, { recursive: true, force: true })).catch(() => {});
  }

  function retire(server: Server): void {
    server.retired = true;
    if (current === server) current = null;
    if (server.live === 0) close(server);
  }

  async function start(server: Server, trace: Trace): Promise<Running> {
    const cwd = await mkdtemp(path.join(tmpdir(), "prompt-kit-codex-"));
    try {
      if (server.closed) throw new Error("Cancelled before startup.");
      const connection = connect(cwd);
      server.connection = connection;
      const exited = new Promise<string>((resolve) => connection.onExit(resolve));
      void exited.then(() => close(server));
      await connection.request("initialize", { clientInfo: { name: "prompt-kit", title: null, version: "1" }, capabilities: null });
      if (server.closed) throw new Error("Cancelled during startup.");
      connection.notify("initialized");
      trace("codex server start", { pid: connection.pid });
      return { connection, cwd, exited };
    } catch (error) {
      close(server);
      await rm(cwd, { recursive: true, force: true });
      throw error;
    }
  }

  function join(trace: Trace): Server {
    if (current === null) {
      const server = { connection: null, live: 0, retired: false, closed: false, idle: undefined } as unknown as Server;
      server.ready = start(server, trace);
      servers.add(server);
      current = server;
    }
    clearTimeout(current.idle);
    current.live += 1;
    return current;
  }

  /** Ends the turn if it is still running, then drops the thread. */
  async function release({ connection, exited }: Running, conversation: Conversation): Promise<void> {
    let threadId = conversation.threadId;
    if (threadId === null) {
      const opened = await conversation.opening.catch(() => null);
      if (opened === null) return;
      threadId = identity(opened, "thread");
    }
    if (conversation.starting !== null && conversation.status === null) {
      const started = await conversation.starting.catch(() => null);
      if (started !== null && conversation.status === null) {
        // The turn's own end is the confirmation: a refused interrupt can mean it just finished.
        connection.request("turn/interrupt", { threadId, turnId: identity(started, "turn") }).catch(() => {});
        await Promise.race([conversation.ended, exited]);
      }
    }
    await connection.request("thread/unsubscribe", { threadId });
  }

  /** Runs `release` behind the caller's back. A server that does not comply may still be generating: retire it. */
  function releaseInBackground(server: Server, running: Running, conversation: Conversation): void {
    const grace = backgroundTimer(() => retire(server), interruptGraceMs);
    void release(running, conversation)
      .catch(() => retire(server))
      .finally(() => {
        clearTimeout(grace);
        conversation.stopListening();
      });
  }

  /** The rewrite has its result: free its place on the server and clean up what it started there. */
  function leave(server: Server, timedOut: boolean, running: Running | null, conversation: Conversation | null): void {
    server.live -= 1;
    // With nobody else to protect, closing the process is the surest end of a timed-out turn.
    if (server.live === 0 && (timedOut || server.retired)) close(server);
    if (server.closed) return;
    if (running !== null && conversation !== null) releaseInBackground(server, running, conversation);
    if (server.live === 0) server.idle = backgroundTimer(() => close(server), IDLE_CLOSE_MS);
  }

  return {
    async run(input, trace = noTrace) {
      const timeout: CodexRewriteResult = { ok: false, code: "timeout", message: 'The rewrite CLI "codex" did not answer within the rewrite budget.' };
      if (input.signal?.aborted) return timeout;
      const deadline = new RewriteDeadline(input.timeoutMs, input.signal);
      const server = join(trace);
      let running: Running | null = null;
      let conversation: Conversation | null = null;
      let timedOut = false;
      try {
        running = await deadline.wait(server.ready);
        const { connection, cwd, exited } = running;
        let end!: (status: string) => void;
        const own: Conversation = {
          opening: connection.request("thread/start", {
            ...(input.model ? { model: input.model } : {}), cwd,
            sandbox: "read-only", approvalPolicy: "never",
            developerInstructions: input.systemPrompt, ephemeral: true,
          }),
          threadId: null,
          starting: null,
          ended: new Promise<string>((resolve) => { end = resolve; }),
          status: null,
          stopListening: () => {},
        };
        conversation = own;
        const threadId = identity(await deadline.wait(own.opening), "thread");
        own.threadId = threadId;
        trace("codex thread", { thread: threadId, isolated: true });
        let text = "";
        own.stopListening = connection.onNotification((event) => {
          if (event.params.threadId !== threadId) return;
          if (event.method === "item/completed") {
            const item = event.params.item as { type?: string; text?: string } | undefined;
            if (item?.type === "agentMessage" && typeof item.text === "string") text = item.text;
          }
          if (event.method === "turn/completed") {
            own.status = (event.params.turn as { status?: string } | undefined)?.status ?? "unknown";
            end(own.status);
          }
        });
        own.starting = connection.request("turn/start", {
          threadId, input: [{ type: "text", text: input.taskPrompt, text_elements: [] }],
          ...(input.effort === null ? {} : { effort: input.effort }),
        });
        await deadline.wait(own.starting);
        const status = await deadline.wait(Promise.race([own.ended, exited]));
        if (status !== "completed") return { ok: false, code: "generation_failed", message: 'The rewrite CLI "codex" did not complete the rewrite.' };
        if (!text.trim()) return { ok: false, code: "empty_output", message: 'The rewrite CLI "codex" finished without an answer.' };
        return { ok: true, text };
      } catch {
        timedOut = deadline.signal.aborted;
        if (timedOut) return timeout;
        if (!running) return { ok: false, code: "spawn_failed", message: "The codex server could not initialize." };
        return { ok: false, code: "generation_failed", message: "The codex rewrite failed. Check CLI authentication and configuration." };
      } finally {
        deadline.dispose();
        leave(server, timedOut, running, conversation);
      }
    },
    close() {
      for (const server of [...servers]) close(server);
    },
  };
}
