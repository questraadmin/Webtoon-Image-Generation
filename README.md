# Manga Studio

A private studio for making original full-colour, vertical-scroll stories. It runs on your own computer. Every AI part is simulated today: the partner answers from prepared stories, and pictures are drawn by code on this computer. The screens say so. Nothing is sent and nothing costs money. The partner can use GPT-6 Luna or GLM-5.3-Flash once you add a key and spending limits.

What works, what doesn’t and what needs a decision: [MVP skeleton handover](docs/06_MVP_Skeleton_Handover.md).

Product direction: [Vision v2.2](docs/00_Master_Product_Vision_v2.2.md) , [Image Architecture v2.2](docs/04_Image_Generation_Architecture_and_Testing_v2.2.md) and [LLM Strategy v1.0](docs/05_LLM_Architecture_and_Creative_Intelligence_Strategy_v1.0.md). Fonts, icons and research: [public sources](docs/PUBLIC_SOURCES.md).

## Open it

1. Install [Node.js 26](https://nodejs.org/dist/v26.15.0/). On Windows choose the file ending in `x64.msi`. On a Mac choose the `.pkg` file. Keep the default options.
2. Unzip this folder somewhere permanent, such as Documents.
3. Open a command window in the folder. On Windows, click the address bar in File Explorer, type `cmd` and press Enter. On a Mac, open Terminal, type `cd ` with a space, drag the folder in and press Return.
4. Run these one at a time:

```sh
npm ci
npm run build
npm start
```

5. Open http://127.0.0.1:3000. Leave the command window open while you work. Press Ctrl+C there to stop.

Next time, open a command window in the folder, run `npm start`, then open the same address. These steps were tested on Linux, not yet on Windows or Mac.

## Connect a conversation model

Nothing is sent and nothing can be charged until every step here is done.

1. Decide the limits you are comfortable with. They cover conversation and, later, pictures together.
2. In the app folder, copy `.env.example` to a new file named `.env.local` and open it in Notepad.
3. Fill in the key, set the four limits, and change `ENABLE_LIVE_AI` to `true`. Save.
4. Stop the app with Ctrl+C and run `npm start` again.
5. Open Usage and diagnostics and press **Check connection**. This is free and sends no story text.
6. In a project, press the partner’s name and choose the model. The app asks permission for each project.

Also set a hard spending limit on the provider’s own site. The app’s limits cover only what the app sends.

**What is sent:** your message, the related story cards, recent conversation and the creative instructions. “See what’s sent” shows every word first. Artwork, notes on test cases and other projects are never sent.

**If contact is lost:** the app doesn’t retry. The highest possible cost stays on hold until you enter the real figure on the usage page.

## Compare models

Open Usage and diagnostics, then **Compare models**. Add cases by hand or import a file. Each model gets exactly the same words, and you rate the answers before seeing who wrote them. [How to write instructions and cases](instructions/README.md).

## Your work

Everything is saved in the `runtime` folder. To back up, close the app and copy that folder. When you update to a newer version, move `runtime` and `.env.local` into the new folder. The first time a newer version opens your projects it keeps an untouched copy beside them, named `studio.db.before-v3`.

## Shortcuts in Chapter

| Keys | Action |
|---|---|
| Ctrl+Z, Ctrl+Shift+Z | Undo, redo |
| Ctrl+D | Duplicate |
| Delete | Delete the selection |
| Arrows, Shift+arrows | Nudge, nudge further |
| V, H | Select, move around |
| R | Read |
| Ctrl+scroll | Zoom |

On a Mac use Cmd in place of Ctrl.

## For developers

```sh
npm run dev
npm run lint
npm run typecheck
npm test
npm run test:e2e     # after npm run build; also needs Python 3
```

Set `CHROMIUM_PATH` to use an installed browser instead of Playwright's. `node tests/check-network.mjs` (Linux, strace) confirms that the server contacts nothing outside the computer. Use the npm scripts rather than calling Next directly, because they turn off its telemetry.

Every simulated part sits behind an interface in `src/server/engine/ports.ts` or a provider list, so each can be replaced alone. `MANGA_STUDIO_PARTNER=offline` brings back the plain rule-based helper, and `MANGA_STUDIO_PICTURES=blocks` brings back grey blocks.

To add a conversation model, implement `TextProvider` in `src/server/text/types.ts` and list it in `index.ts`. Choosing context, checking answers, limits and records are shared and don’t change. To connect an image service, implement `ImageProvider` in `src/server/providers/types.ts` and register it in `index.ts`. Settings are in `.env.example`. Paid requests need founder approval first.

`web/` packs the same app into one web page for trying it on Claude: run `npm install` and `npm run build` there. The page keeps its data in the browser, and everything is simulated there too. `npx playwright test -c web --trace off`, from the main folder, runs the journey tests against it.
