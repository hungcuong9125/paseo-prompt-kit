const PREFIX = "[prompt-kit]";

export type LogFields = Record<string, string | number | boolean | null>;

/**
 * Plugin stdout is captured by the daemon and shown by `paseo plugin logs`.
 * People share it in bug reports: no field carries text of a draft or an answer.
 */
export const pluginLog = {
  info(fields: LogFields, message: string): void {
    console.log(`${PREFIX} ${message} ${format(fields)}`);
  },
  error(fields: LogFields, message: string): void {
    console.error(`${PREFIX} ${message} ${format(fields)}`);
  },
};

/**
 * Detail lines for one rewrite, written only when the `debugLog` setting is on.
 * Whatever answered the prompt can echo it: trace its codes, kinds and lengths, not its text.
 */
export type Trace = (message: string, fields: LogFields | (() => LogFields)) => void;

export const noTrace: Trace = () => undefined;

export function createTrace(enabled: boolean, requestId: string): Trace {
  if (!enabled) return noTrace;
  // A function is evaluated only here, so a disabled trace costs nothing.
  return (message, fields) => {
    const values = typeof fields === "function" ? fields() : fields;
    console.log(`${PREFIX} debug ${message} ${format({ request: requestId, ...values })}`);
  };
}

/** A value with spaces, quotes or `=` is JSON-quoted so each line stays `key=value` parseable. */
function format(fields: LogFields): string {
  return Object.entries(fields)
    .map(([key, value]) => {
      if (value === null) return `${key}=-`;
      const text = String(value);
      return `${key}=${/[\s"=]/.test(text) || text === "" ? JSON.stringify(text) : text}`;
    })
    .join(" ");
}
