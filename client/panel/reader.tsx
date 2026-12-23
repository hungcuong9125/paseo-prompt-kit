import { Icon, Markdown, ScrollView } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { versionText, type ReadyJob, type Version } from "../rewrite/job.js";
import { BigButton, EDGE, Footer, Note, type PartProps } from "./parts.js";

const TABS: readonly (readonly [Version, string])[] = [
  ["rewrite", "Rewrite"],
  ["original", "Original"],
];

function Tabs({ theme, shown, onShow }: PartProps & { shown: Version; onShow(version: Version): void }) {
  const { foreground, foregroundMuted, surface0, surface2 } = theme.colors;
  return (
    <View
      accessibilityRole="tablist"
      style={{ flexDirection: "row", marginHorizontal: EDGE, marginTop: 8, padding: 2, borderRadius: 12, backgroundColor: surface2 }}
    >
      {TABS.map(([version, label]) => {
        const selected = version === shown;
        return (
          <Pressable
            key={version}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onShow(version)}
            style={{
              flex: 1,
              height: 44,
              borderRadius: 10,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: selected ? surface0 : "transparent",
            }}
          >
            <Text style={{ color: selected ? foreground : foregroundMuted, fontSize: 14, fontWeight: selected ? "500" : "400" }}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const WHY_NOT_PLACED = {
  typed: "You kept typing, so your text was left alone. Undo works if you replace it.",
  away: "Your prompt changed since, so it was left alone. Undo works if you replace it.",
} as const;

/** Both versions of a finished rewrite, at reading size, with the way from one to the other. */
export function Reader({
  theme,
  job,
  prompt,
  onAgain,
  onPut,
  onEdit,
}: PartProps & {
  job: ReadyJob;
  /** The Composer now, null when it can't be reached. */
  prompt: string | null;
  /** Rewrites the original once more, or the newer text the person typed since. */
  onAgain(newText: boolean): void;
  onPut(version: Version): void;
  onEdit(): void;
}) {
  const [shown, show] = useState<Version>("rewrite");
  const { accent, foreground, foregroundMuted } = theme.colors;
  const text = versionText(job, shown, prompt);
  const here = job.placed === shown;
  const words = text.trim().split(/\s+/).length;
  const blank = (prompt ?? "").trim() === "";
  const left = job.why === "typed" || job.why === "away" ? job.why : null;
  const newText = shown === "rewrite" && left !== null && !blank;
  const again = (
    <BigButton theme={theme} label={newText ? "Rewrite new text" : "Rewrite again"} onPress={() => onAgain(newText)} />
  );
  const where = here ? "In your Composer" : shown === "rewrite" ? "Not in your Composer" : "What you wrote";

  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <Tabs theme={theme} shown={shown} onShow={show} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 16 }}>
        {newText && left !== null ? (
          <View style={{ paddingTop: 12 }}>
            <Note theme={theme}>{WHY_NOT_PLACED[left]}</Note>
          </View>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: EDGE, paddingTop: 12 }}>
          {here ? <Icon name="CircleCheck" size={16} color={accent} /> : null}
          <Text style={{ flex: 1, color: here ? accent : foregroundMuted, fontSize: 13 }}>{where}</Text>
          <Text style={{ color: foregroundMuted, fontSize: 13 }}>{`${words} ${words === 1 ? "word" : "words"}`}</Text>
        </View>
        <View style={{ paddingHorizontal: EDGE, paddingTop: 10 }}>
          {shown === "rewrite" ? (
            <Markdown>{text}</Markdown>
          ) : (
            <Text selectable style={{ color: foreground, fontSize: 16, lineHeight: 25 }}>{text}</Text>
          )}
        </View>
      </ScrollView>
      <Footer>
        {here ? (
          <>
            {again}
            <BigButton theme={theme} main label="Edit in Composer" onPress={onEdit} />
          </>
        ) : shown === "rewrite" ? (
          <>
            {again}
            <BigButton theme={theme} main label="Put in Composer" onPress={() => onPut("rewrite")} />
          </>
        ) : job.placed === "none" && !blank ? (
          <BigButton theme={theme} label="Back to the rewrite" onPress={() => show("rewrite")} />
        ) : (
          <BigButton theme={theme} main label="Put original back" onPress={() => onPut("original")} />
        )}
      </Footer>
    </View>
  );
}
