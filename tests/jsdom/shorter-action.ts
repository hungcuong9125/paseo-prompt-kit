/** A second enabled action, as a person adds one in Settings. */
export const SHORTER = {
  schemaVersion: 1,
  id: "shorter",
  version: 1,
  enabledByDefault: true,
  title: "Shorter",
  description: "Make the draft shorter.",
  icon: "Scissors",
  context: { mode: "prompt-only" },
  output: { mode: "replace-composer" },
  system: "Shorten the draft.",
  task: "Shorten this draft.",
};
