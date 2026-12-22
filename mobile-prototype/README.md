# PromptKit on a phone: prototype

A clickable proposal for look and behaviour. It is not the plugin, calls no model, and all its text is invented.

- `index.html`: open it in a browser. On a desktop the phone sits beside a list of every state and a few switches. On a real phone it fills the screen, with **All states** at the top.
- `states.html`: every state side by side. Options in the address: `?theme=dark`, `?size=small`, `?owners`.
- `check.html`: taps through the journeys and measures every state. It needs a local server, for example `python3 -m http.server --directory mobile-prototype`.

There is no build step.

The switch **Outline: What PromptKit draws** marks the plugin's own parts. Everything else is Paseo's or the phone's, redrawn from Paseo 0.22.3.
