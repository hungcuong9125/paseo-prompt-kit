import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider, useMutation, useQuery } from "@tanstack/react-query";
import { createHash } from "node:crypto";
import type { ZodType } from "zod";

interface Definition {
  id: string;
  version: number;
  schema: ZodType;
}
type Written = { status: "saved"; revision: string; values: unknown } | { status: "conflict"; error: string };

export const STALE = "Settings changed on another client. Reload before saving again.";

/** The daemon's one settings file, as Paseo keeps it: a hash is the revision, a stale write is refused. */
export class SettingsFile {
  private raw: string | null;
  private readonly open = new Set<() => void>();
  private refusal: { reason: string; after: number } | null = null;
  private gate: Promise<void> = Promise.resolve();
  /** Every document a write was asked to store, refused ones included. */
  readonly asked: Record<string, unknown>[] = [];

  constructor(private readonly definition: Definition, values?: Record<string, unknown>) {
    this.raw = values === undefined ? null : JSON.stringify({ version: definition.version, values });
  }
  values(): Record<string, unknown> {
    return this.definition.schema.parse(this.raw === null ? {} : JSON.parse(this.raw).values) as Record<string, unknown>;
  }
  private revision(): string {
    return this.raw === null ? "missing" : createHash("sha256").update(this.raw).digest("hex");
  }
  async read() {
    return { status: "ready" as const, revision: this.revision(), values: this.values() };
  }
  async write(revision: string, values: Record<string, unknown>): Promise<Written> {
    this.asked.push(values);
    await this.gate;
    if (this.refusal !== null && this.refusal.after-- === 0) {
      const { reason } = this.refusal;
      this.refusal = null;
      throw new Error(reason);
    }
    if (revision !== this.revision()) return { status: "conflict", error: STALE };
    this.raw = JSON.stringify({ version: this.definition.version, values: this.definition.schema.parse(values) });
    this.tell();
    return { status: "saved", revision: this.revision(), values: this.values() };
  }
  /** Another open Paseo app saves, over what is stored now; this one hears of it when `tell` is called. */
  saveElsewhere(change: Record<string, unknown>): void {
    const values = this.definition.schema.parse({ ...this.values(), ...change });
    this.raw = JSON.stringify({ version: this.definition.version, values });
  }
  tell(): void {
    for (const listener of [...this.open]) listener();
  }
  /** The next write fails, or the one after `after` others. */
  failNextWrite(reason: string, after = 0): void {
    this.refusal = { reason, after };
  }
  /** Holds every write back until the returned function is called. */
  hold(): () => void {
    let release = () => {};
    this.gate = new Promise((resolve) => { release = resolve; });
    return release;
  }
  watch(tell: () => void): () => void {
    this.open.add(tell);
    return () => void this.open.delete(tell);
  }
}

const File = createContext<SettingsFile | null>(null);

/** One open Paseo app on this file. */
export function PaseoApp({ file, children }: { file: SettingsFile; children: ReactNode }) {
  const [client] = useState(() => new QueryClient());
  return (
    <File.Provider value={file}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </File.Provider>
  );
}

/** Paseo's own `useSettings`, line for line where it matters: when a save's revision and error reach the plugin. */
export function useStoredSettings({ id, schema }: Definition) {
  const file = useContext(File)!;
  const query = useQuery({ queryKey: [id], queryFn: () => file.read(), retry: false, staleTime: Infinity });
  const mutation = useMutation({
    mutationFn: async (input: { revision: string; values: Record<string, unknown> }, { client }) => {
      const result = await file.write(input.revision, input.values);
      if (result.status !== "saved") throw new Error(result.error);
      client.setQueryData([id], { ...result, status: "ready" });
    },
  });
  const { refetch } = query;
  useEffect(() => file.watch(() => void refetch()), [file, refetch]);
  const actions = {
    saving: mutation.isPending,
    saveError: mutation.error?.message ?? null,
    save: (values: Record<string, unknown>, revision: string) => mutation.mutateAsync({ values, revision }).then(() => true, () => false),
    reset: async () => false,
    reload: async () => void (await refetch()),
  };
  if (query.data === undefined) return { ...actions, status: "loading" };
  return { ...actions, status: "ready", revision: query.data.revision, values: schema.parse(query.data.values) };
}
