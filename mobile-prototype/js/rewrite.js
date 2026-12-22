// The life of one rewrite: running, failed, ready, and which version the Composer holds.
window.PK = window.PK || {};
(function () {
  PK.LIMIT = 25;
  PK.USUAL = 9;

  /** `text` is the Composer now; it tells later whether the person kept typing. */
  function start({ text, source, actionId, now, prev = null, again = false }) {
    return { phase: "running", actionId, source, original: source, snapshot: text, startedAt: now, prev, again };
  }

  /** Only a Composer PromptKit can read, and that nobody touched, is written to. */
  function finish(job, { text, rewrite, canWrite }) {
    const place = canWrite && text === job.snapshot;
    const why = place ? null : canWrite ? "typed" : "closed";
    return {
      job: { phase: "ready", actionId: job.actionId, original: job.original, rewrite, placed: place ? "rewrite" : "none", why },
      text: place ? rewrite : text,
    };
  }

  const fail = (job, kind) => ({ ...job, phase: "failed", kind });

  /** `prev` is the finished rewrite this one replaces. Stopping, or dismissing a failure, goes back to what was there before. */
  const abandon = (job) => job.prev;

  /** Puts a version into the Composer. What it replaces is kept, edits included. */
  function put(job, version, text) {
    const next = { ...job, placed: version, why: null };
    if (job.placed !== "none") next[job.placed] = text;
    else if (text.trim() && version === "rewrite") next.original = text;
    return { job: next, text: next[version] };
  }

  /** The person emptied the Composer by hand: both versions stay within reach. */
  function cleared(job) {
    if (job.phase === "running") return job.prev;
    return job.phase === "ready" ? { ...job, placed: "none", why: "cleared" } : null;
  }

  /** A version's text now: the Composer's own when that version is in it. */
  const version = (job, name, text) => (job.placed === name ? text : job[name]);

  PK.rewrite = { start, finish, fail, abandon, put, cleared, version };
})();
