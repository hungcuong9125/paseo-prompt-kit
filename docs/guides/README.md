# PromptKit extension guides

Each page is a follow-along recipe with a matching template in `docs/templates/`.
Architecture and module boundaries: `docs/CORE.md`. Overview of every extension point:
`docs/EXTENDING.md`.

| Want to | Read | Template | Touches TypeScript? |
|---|---|---|---|
| Add a prompt option (Action) | [action-packs.md](action-packs.md) | `action-pack.template.json` | No — one JSON + one barrel line |
| Add an output language to Settings | [output-languages.md](output-languages.md) | `output-language.template.json` | No — one JSON + one barrel line |
| Store API keys for endpoints whose Key source is `secrets.json` | [../API-KEYS.md](../API-KEYS.md) | `secrets.template.json` | No — copy, fill in, `chmod 600` |
| Add an API protocol, CLI family, or settings field | `../EXTENDING.md` §2–4 | `api-protocol.template.ts.md`, `cli-family.template.ts.md`, `settings-section.template.tsx.md` | Yes |

The pictures of screens in the README, `docs/SETTINGS.md` and the changelog are drawn from the plugin's own code: after a change to a
screen, run `node docs/pictures/render.mjs <path to Chromium>` and look at every file it writes.
What each picture shows is in `docs/pictures/shots.tsx`; use invented text only. The icon and banners of the
plugin directory page are in `docs/pictures/listing.tsx`; copy a new icon to `assets/icon.png`. A folder named
after a version holds the pictures of that version's changelog and is not drawn again.

After any change: `npm run gate` green, then `paseo plugin reload prompt-kit` and check on a
real host.
</content>
