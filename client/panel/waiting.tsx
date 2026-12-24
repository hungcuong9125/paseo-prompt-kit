import { ActivityIndicator, Text, View } from "react-native";
import type { RunningJob } from "../rewrite/job.js";
import { seconds, useWait } from "../rewrite/timing.js";
import { Button, EDGE, Heading, Muted, Note, WithFooter, type PartProps, type SizedProps } from "./parts.js";

const percent = (part: number, whole: number): `${number}%` => `${Math.min(100, (part / whole) * 100)}%`;

/** The wait drawn to scale: the mark is the usual finish, the end is where it stops by itself. */
function Rail({
  theme,
  waitedMs,
  usualMs,
  limitMs,
}: PartProps & { waitedMs: number; usualMs: number | null; limitMs: number }) {
  const { accent, border, foreground, foregroundMuted } = theme.colors;
  const usual = usualMs !== null && usualMs < limitMs ? usualMs : null;
  const caption = { color: foregroundMuted, fontSize: 12, lineHeight: 18 };
  return (
    <View>
      <View style={{ height: 6, marginTop: 14, marginBottom: 8, borderRadius: 3, backgroundColor: border }}>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: accent, width: percent(waitedMs, limitMs) }} />
        {usual === null ? null : (
          <View
            style={{ position: "absolute", top: -4, left: percent(usual, limitMs), width: 2, height: 14, backgroundColor: foreground }}
          />
        )}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={caption}>{usual === null ? "" : `usually ${Math.max(1, Math.round(usual / 1_000))} s`}</Text>
        <Text style={caption}>{`stops at ${seconds(limitMs)} s`}</Text>
      </View>
    </View>
  );
}

function noteFor(wait: { slow: boolean; unreachable: boolean }, limitMs: number | null, staysOpen: boolean): string {
  if (wait.unreachable) return "Paseo can't be reached right now. The rewrite is kept for you there, and your prompt stays as it is.";
  if (wait.slow && limitMs !== null) {
    return `Slower than usual. It stops by itself at ${seconds(limitMs)} seconds and your prompt stays as it is.`;
  }
  return staysOpen
    ? "Keep this open and the rewrite goes straight into your prompt. If you close it, it waits for you here."
    : "Carry on with something else if you like. The rewrite goes into your Composer when it's done, and Undo brings your own words back.";
}

/** The wait, up close. `onCarryOn` is null where only this panel can carry it. */
export function Waiting({
  theme,
  compact,
  job,
  actionTitle,
  usualMs,
  onStop,
  onCarryOn,
}: SizedProps & {
  job: RunningJob;
  actionTitle: string;
  usualMs: number | null;
  onStop(): void;
  onCarryOn: (() => void) | null;
}) {
  const wait = useWait(job, usualMs);
  if (wait === null) return null;
  const { foreground, foregroundMuted } = theme.colors;
  const buttons = (
    <>
      <Button theme={theme} compact={compact} icon="Square" label="Stop" onPress={onStop} />
      {onCarryOn === null ? null : <Button theme={theme} compact={compact} main label="Carry on" onPress={onCarryOn} />}
    </>
  );
  return (
    <WithFooter footer={buttons}>
      <View style={{ paddingHorizontal: EDGE, paddingTop: 12, paddingBottom: 10 }}>
        <Heading theme={theme}>Rewriting</Heading>
        <Muted theme={theme}>{actionTitle}</Muted>
        <View style={{ height: 110, justifyContent: "flex-end" }}>
          {wait.calm || job.limitMs === null ? (
            <ActivityIndicator color={foregroundMuted} style={{ alignSelf: "flex-start", marginBottom: 40 }} />
          ) : (
            <>
              <Text style={{ color: foreground, fontSize: 44, lineHeight: 48, fontWeight: "300" }}>
                {seconds(wait.waitedMs)}
                <Text style={{ color: foregroundMuted, fontSize: 18 }}> s</Text>
              </Text>
              <Rail theme={theme} waitedMs={wait.waitedMs} usualMs={usualMs} limitMs={job.limitMs} />
            </>
          )}
        </View>
      </View>
      <Note theme={theme}>{noteFor(wait, job.limitMs, onCarryOn === null)}</Note>
    </WithFooter>
  );
}
