# Public internet sources

Everything this app uses that came from the public internet. `npm ci` downloads the packages; the app contacts the internet only if you connect a conversation model.

## Used in the app

| What | Package | Licence |
|---|---|---|
| Inter, the interface font | `@fontsource-variable/inter` | OFL-1.1 |
| Comic Neue, for speech and thoughts | `@fontsource/comic-neue` | OFL-1.1 |
| Bangers, for sound effects | `@fontsource/bangers` | OFL-1.1 |
| Tabler icons, as a font | `@tabler/icons-webfont` | MIT |
| App framework | `next`, `react`, `react-dom` | MIT |
| Pressure-sensitive stroke outlines for the offline sketch pad | [`perfect-freehand`](https://github.com/steveruizok/perfect-freehand) | MIT |

`package.json` lists the developer tools, and `package-lock.json` lists every exact version.

The web version in `web/` also uses `sql.js` (MIT), `@noble/hashes` (MIT), `buffer` (MIT) and `esbuild` (MIT).

## Conversation models

Read on 22 and 23 December 2026. Check again before spending anything. Prices are US dollars per million tokens.

| Model | In | Reused | Out | Notes |
|---|---|---|---|---|
| GPT-6 Luna, from OpenAI | 0.10 | 0.01 | 0.50 | Storing text for reuse costs 0.125 |
| GLM-5.3-Flash, from Together AI | 0.15 | 0.03 | 0.50 | Always thinks first, which uses output tokens |

- OpenAI says API content isn’t used for training unless you opt in. Abuse-monitoring logs last up to 30 days.
- Together AI says new accounts don’t store prompts. It disclosed on 21 November 2026 that stored prompt samples from June and July were downloaded by an outsider. They came from three other models, not GLM-5.3-Flash.

Pages:

- https://developers.openai.com/api/docs/models/gpt-6-luna
- https://www.together.ai/models/glm-5-3-flash
- https://www.together.ai/blog/security-event-prompt-leakage-for-requests-in-june-and-july-of-2026

## Read for research, not connected

OpenAI's public documentation, read on 22 December 2026. Check it again before spending anything.

- Image models listed: `gpt-image-2.6-sunburst` and `gpt-image-2.6-flare`, at $30 per million output tokens.
- OpenAI's guide has a cost calculator. Its example shows 824 output tokens, about $0.025 a picture, before the cost of references. Real costs still need measuring.

Pages:

- https://developers.openai.com/api/docs/guides/image-generation
- https://developers.openai.com/api/docs/pricing
- https://developers.openai.com/api/reference/resources/images/methods/edit/
