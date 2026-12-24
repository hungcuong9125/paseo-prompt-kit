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

The video at the top of the README is filmed the same way: after a change to the pills or to the icon beside the
model, run `node docs/pictures/film.mjs <path to Chromium>`. It takes about a minute, needs `ffmpeg`, and writes
`docs/images/promptkit-rewrite-in-place.mp4` and `.gif`. What happens and when is in `docs/pictures/promo.tsx`: its
pointer really presses the plugin's controls, and filming stops with an error if it misses one or if PromptKit
would refuse the rewrite. The look, with a place for one while a rewrite runs, is in `docs/pictures/promo-stage.tsx`.
GitHub caches pictures by name, so give a new version of the video a new name in `film.mjs` and in the README.

After any change: `npm run gate` green, then `paseo plugin reload prompt-kit` and check on a
real host.
</content>
