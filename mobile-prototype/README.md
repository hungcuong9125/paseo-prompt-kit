# PromptKit on a phone: design prototype

A clickable, phone-sized prototype of the whole rewrite experience in the Paseo app. It shows the look and
the behaviour for approval; it is not the plugin. All text is invented.

## Open it

No build step and no dependencies. Serve this folder and open `index.html`:

```bash
python3 -m http.server 47613 --bind 127.0.0.1 --directory mobile-prototype
```

- `http://127.0.0.1:47613/index.html`: the clickable prototype. On a computer the phone sits beside a
  demo panel (journey, light/dark, small/large, one or six actions, the next rewrite's outcome, events).
  On a phone it fills the screen; the small **Demo** button at the top opens the same panel.
- `http://127.0.0.1:47613/states.html`: every state pinned side by side, dark and light, at either size.
- `index.html?shot=1&state=<id>&theme=dark|light`: one state, frozen (used for screenshots).

Opening `index.html` straight from disk also works in most browsers.

## What is Paseo's and what is PromptKit's

Paseo draws the app bar, transcript, the pill track above the Composer, the Composer, the model sheet
with its Model, Mode and Thinking rows, sheet chrome and toasts. Its own controls here are drawn to look
like Paseo (theme tokens from `packages/app/src/styles/theme.ts`), not copied from its code. PromptKit
owns the pill's label and icon, the contents of the PromptKit sheet, and the PromptKit card at the
bottom of the model sheet.

## Files

- `index.html`: the page.
- `styles.css`: the look, using Paseo's light and dark tokens.
- `app.js`: the behaviour: one rewrite record per Composer, drawn by every surface that shows it.
- `content.js`: invented sample prompts and rewrites.
- `icons.js`: Lucide-style icons.
- `states.html`: every state in a grid.
