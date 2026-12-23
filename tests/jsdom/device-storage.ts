import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

interface Definition {
  id: string;
  schema: { parse(value: unknown): unknown };
}

const documents = new Map<string, { revision: number; json: string }>();
const listeners = new Set<() => void>();

/** What Paseo keeps on this phone for the plugin; it outlives the app. */
export const deviceStorage = {
  clear: () => documents.clear(),
  size: () => [...documents.values()].reduce((total, { json }) => total + json.length, 0),
};

/** Paseo's `useSettings` for a device-scoped document: read late, saved only against the newest revision. */
export function useDeviceSettings({ id, schema }: Definition) {
  const [read, setRead] = useState(false);
  useEffect(() => {
    let mounted = true;
    void Promise.resolve().then(() => mounted && setRead(true));
    return () => { mounted = false; };
  }, []);
  const document = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => documents.get(id),
  );
  return useMemo(() => {
    if (!read) return { status: "loading" };
    return {
      status: "ready",
      revision: String(document?.revision ?? 0),
      values: schema.parse(JSON.parse(document?.json ?? "{}")),
      reload: async () => {},
      save: async (values: unknown, revision: string) => {
        const current = documents.get(id)?.revision ?? 0;
        if (revision !== String(current)) return false;
        documents.set(id, { revision: current + 1, json: JSON.stringify(schema.parse(values)) });
        for (const listener of [...listeners]) listener();
        return true;
      },
    };
  }, [read, document]);
}
