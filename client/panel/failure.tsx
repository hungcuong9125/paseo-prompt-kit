import { Icon } from "@getpaseo/plugin/client/ui";
import { View } from "react-native";
import type { FailedJob } from "../rewrite/job.js";
import { failureTitle } from "../rewrite/timing.js";
import { Button, EDGE, Heading, Muted, WithFooter, type SizedProps } from "./parts.js";

/** Why a rewrite failed, and what can be done about it. `onOther` is null when there is no other action. */
export function Failure({
  theme,
  compact,
  job,
  onOther,
  onLeave,
  onRetry,
}: SizedProps & { job: FailedJob; onOther: (() => void) | null; onLeave(): void; onRetry(): void }) {
  const timedOut = job.error.code === "timeout";
  const buttons = (
    <>
      {onOther === null ? (
        <Button theme={theme} compact={compact} label="Leave it" onPress={onLeave} />
      ) : (
        <Button theme={theme} compact={compact} label="Other action" onPress={onOther} />
      )}
      <Button theme={theme} compact={compact} main icon="RotateCw" label="Try again" onPress={onRetry} />
    </>
  );
  return (
    <WithFooter footer={buttons}>
      <View style={{ paddingHorizontal: EDGE, paddingTop: 12, paddingBottom: 10, gap: 8 }}>
        <Icon name="TriangleAlert" size={28} color={theme.colors.statusWarning} />
        <Heading theme={theme}>{failureTitle(job)}</Heading>
        <Muted theme={theme}>{timedOut ? "PromptKit stopped waiting." : job.error.message}</Muted>
        <Muted theme={theme}>Your prompt is unchanged.</Muted>
        {timedOut ? (
          <Muted theme={theme}>If this keeps happening, pick a faster model in Settings, under PromptKit.</Muted>
        ) : null}
      </View>
    </WithFooter>
  );
}
