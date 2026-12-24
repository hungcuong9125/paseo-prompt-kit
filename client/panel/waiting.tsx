import { ActivityIndicator, Text, View } from "react-native";
import type { RunningJob } from "../rewrite/job.js";
import { seconds, useWait } from "../rewrite/timing.js";
import { PassingLight } from "../running/passing-light.js";
import { RunningFace } from "../running/running-face.js";
import type { RunningLook } from "../running/running-look.js";
import { Button, EDGE, Heading, Muted, Note, WithFooter, type PartProps, type SizedProps } from "./parts.js";

/** One layer of the light on the green part of the rail, which holds no words. */
const ON_BAR = "rgba(169, 240, 192, 0.04)";

const percent = (part: number, whole: number): `${number}%` => `${Math.min(100, (part / whole) * 100)}%`;

/** The wait drawn to scale: the mark is the usual finish, the end is where it stops by itself. */
function Rail({
  theme,
  look,
  waitedMs,
  usualMs,
  limitMs,
}: PartProps & { look: RunningLook | null; waitedMs: number; usualMs: number | null; limitMs: number }) {
  const { accent, border, foreground, foregroundMuted } = theme.colors;
  const usual = usualMs !== null && usualMs < limitMs ? usualMs : null;
  const passed = Math.min(waitedMs, limitMs);
  const caption = { color: foregroundMuted, fontSize: 12, lineHeight: 18 };
  return (
    <View>
      <View style={{ height: 6, marginTop: 14, marginBottom: 8, borderRadius: 3, backgroundColor: border }}>
        <View
          style={{ height: 6, borderRadius: 3, overflow: "hidden", backgroundColor: look?.border ?? accent, width: percent(passed, limitMs) }}
        >
          {look === null ? null : (
            // As long as the whole rail, so that the light passes as fast on a short green part as on a long one.
            <View style={{ height: 6, width: `${(limitMs / passed) * 100}%` }}>
              <PassingLight color={ON_BAR} />
            </View>
          )}
        </View>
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
  look,
  compact,
  job,
  actionTitle,
  usualMs,
  onStop,
  onCarryOn,
}: SizedProps & {
  look: RunningLook | null;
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
            <View style={{ alignItems: "flex-start", marginBottom: 40 }}>
              {look === null ? (
                <ActivityIndicator color={foregroundMuted} />
              ) : (
                <RunningFace theme={theme} look={look} style={{ width: 32, height: 32 }} />
              )}
            </View>
          ) : (
            <>
              <Text style={{ color: foreground, fontSize: 44, lineHeight: 48, fontWeight: "300" }}>
                {seconds(wait.waitedMs)}
                <Text style={{ color: foregroundMuted, fontSize: 18 }}> s</Text>
              </Text>
              <Rail theme={theme} look={look} waitedMs={wait.waitedMs} usualMs={usualMs} limitMs={job.limitMs} />
            </>
          )}
        </View>
      </View>
      <Note theme={theme}>{noteFor(wait, job.limitMs, onCarryOn === null)}</Note>
    </WithFooter>
  );
}
