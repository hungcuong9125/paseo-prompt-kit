# Template — `client/settings/sections/<name>-section.tsx`

A section is one group of rows that share a reason to exist. A choice that is complete in itself goes
to `document` and is stored at once; the rest goes to the draft of its part, with the save bar under
every row that can change it. The section keeps no settings state of its own; local state (currently testing, currently
open) is a `useState` inside the section.

```tsx
import { SettingsCard, SettingsInput, SettingsSection, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import type { SettingsDocument } from "../document.js";
import type { PartDraft } from "../draft.js";
import type { SaveBarAt } from "../ui/save-bar.js";

export interface MySectionProps {
  document: SettingsDocument;
  draft: PartDraft;
  bar: SaveBarAt;
}

/** <One sentence: what this section lets the user decide.> */
export function MySection({ document, draft, bar }: MySectionProps) {
  return (
    <SettingsSection
      title="My section"
      info="One sentence explaining what this section is for; the host renders it as a tooltip next to the title."
    >
      <SettingsCard>
        <SettingsSwitch
          label="Enable thing"
          {...document.row("myFlag", "State the effect of the current value, don't repeat the label.")}
          value={document.shown.myFlag}
          onValueChange={(myFlag) => document.choose("myFlag", () => ({ myFlag }))}
        />
        <SettingsInput
          key={`${draft.epoch}-myName`}
          label="Name"
          error={draft.values.myName === "" ? "Enter a name." : null}
          initialValue={draft.values.myName}
          disabled={draft.saving}
          onChangeText={(myName) => draft.patch("myName", { myName })}
        />
        {bar("myName")}
      </SettingsCard>
    </SettingsSection>
  );
}
```

Mount it in `settings-screen.tsx` with a display condition, if it needs one:

```tsx
{engine.values.transport === "api" ? <MySection document={document} draft={engine} bar={engineBar} /> : null}
```

Conventions:
- Words go into a row's `hint`/`error` or a section's `info` — no bare `Text` inside a section.
- A read-modify-write patch (a map, an array) uses the functional form:
  `patch(row, (current) => ({ ... }))`.
- A value with bounds ⇒ add a rule to `client/settings/validation.ts`; affects the run path ⇒
  `readiness.ts`.
</content>
