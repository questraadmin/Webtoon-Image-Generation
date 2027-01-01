# MVP skeleton: handover for independent review

31 December 2026. Branch `claude/zealous-lamport-2u6urt`. Follows Vision v2.2, Image Architecture v2.2 and LLM Strategy v1.0, which still take precedence over this record.

One creator journey works from start to finish and survives closing the app: one sentence, a conversation, a cast, a look, a laid-out chapter, drawn and revised pictures, edited words, a phone reading, and a rehearsed publication. **Every AI part is simulated. No paid request was made and no key was used.**

## Try it

`npm ci`, `npm run build`, `npm start`, then open http://127.0.0.1:3000. Type an idea, or press the dice.

To see a failure or a refusal, open Usage and diagnostics, choose what the next drawing should do, and draw something.

Screenshots at desktop and phone size are in [screenshots](screenshots/).

**Phones have their own structure.** Story is split into Chat and Board, each full screen. An Ask button opens the partner on the other pages. In a chapter the artwork fills the width; picking a picture swaps the tabs for Draw, Edit, Crop, Approve, More and Done, and each opens a sheet. A finger always scrolls the strip, so moving a picture is done from Edit or More. The change is in `usePhone` (ui.tsx) and the phone blocks at the end of globals.css.

## Acceptance criteria

`tests/journey.spec.ts` walks these in a real browser, once at 1440 px and once on a 390 px touch screen.

| | Criterion | How it is met |
|---|---|---|
| 1 | Open the app | Home asks “What’s the story?” |
| 2 | Create a project | From a sentence, blank, or imported artwork |
| 3 | Develop the premise by talking | Prepared questions with answers to pick, or type your own. Each accepted answer becomes an editable card with Undo |
| 4 | Create and manage characters | Builder, words, locks, front, side, back and six faces. Also places, creatures and objects |
| 5 | Set the look from references | Six styles, a moodboard that can suggest a style, and the reference library |
| 6 | Organise chapter and scenes | A scene is split into pictures with the words placed |
| 7 | Receive illustrations | One picture or a whole scene, with waiting, drawing, failed and refused states |
| 8 | Accept, reject, revise | Per take, with a quality check and a “change it” request in plain words |
| 9 | Edit layout, dialogue, narration | Lettering is always separate from artwork. Undo, named versions, eight layouts, figures that step out of the frame |
| 10 | Read as a phone chapter | Preview as reader or creator, and a full-screen reading page with zoom |
| 11 | Reopen with everything kept | SQLite and image files in `runtime/`. The last project and page come back |

## Simulated, partial and not built

**Simulated, and labelled so on screen**

| Part | What it really does |
|---|---|
| Creative Partner | Matches the idea to one of five prepared stories. Outside those questions it recognises a few kinds of request |
| Visual Director | Rules on the words in a picture’s description. Suggests staging and pacing |
| Character and scene pictures | Vector drawings made by code. Simple cartoon art, not the target art quality |
| Style reading | Compares a moodboard’s main colours with the six styles |
| Reference retrieval | Matches words and tags |
| Revision | Understands distance, time, weather, mood, energy and “match the sheet”. Says so when it doesn’t understand |
| Quality check | Compares a picture’s drawing instructions with the request. It does not look at the image, so it can’t judge real artwork |
| Publishing | Freezes a copy on this computer. Nobody else can open it |

**Partial**
- Equipment is one carried item per character. There is no wardrobe of outfits.
- Only simulated pictures can step out of their frame. Imported artwork would need its background removed.
- The library has its shelves, metadata, permissions and search, and a few samples drawn by this app. Its real contents are yours to develop.
- Chapters can be created, renamed, moved up and deleted. There is no drag to reorder.

**Not built:** accounts, sharing between people, community, real publishing, payments, live image generation, model training, 3D.

## Known defects
- Simulated drawings can miss details in the words. “A jar under one arm” while running shows no jar.
- Characters in prepared stories don’t always suit the idea. A “courier” may be offered a knight.
- Pictures added while a chapter is open in two windows still need the “load the newer copy” step.
- Installing was tested on Linux only. Windows and Mac are untested.
- The phone layout was tested in Chromium’s phone emulation, not on a real iPhone or Android phone. Pinch zoom in the chapter has a touch test; in the reader it was tested only through double-click and keyboard.

## Test results

| Check | Result |
|---|---|
| Type check and lint | Clean |
| Server and domain tests (`npm test`) | 41 of 41 pass |
| Browser tests (`npm run test:e2e -- --trace off`) | 10 of 10 pass |
| Same journeys in the one-page build | 3 of 3 pass |
| Known vulnerabilities in installed packages (`npm audit --omit=dev`) | None |
| Off-computer traffic from the server | None seen during build, development and normal running (`tests/check-network.mjs`) |

Two expectations in older tests changed on purpose: page names (Story Map, References and Workshop are now Story, Look and Chapter), and project titles, which now keep up to eight words. The older browser suite runs with the offline helper and grey blocks, so both remain covered.

## Architecture decisions

| | Decision | Why |
|---|---|---|
| A1 | Memory, director, retrieval, style reading and critic each have an interface in `src/server/engine/ports.ts`. Partner and pictures keep their provider lists | Each can be replaced alone. `index.ts` is the only place that chooses |
| A2 | Simulated parts go through the same queue, approval, cost and failure code as paid ones would | Connecting a real service should need an adapter, not new screens |
| A3 | The simulated artist stores drawing instructions with each take | Makes revision and checking honest and repeatable |
| A4 | Direction, note and character sheet travel in the drawing request | A real image service receives structured intent, not one long prompt |
| A5 | A take is never placed over a picture the creator chose. It fills an empty frame, unapproved, or replaces the take it revised | Creator approval stays in charge |
| A6 | A published chapter is a frozen copy | Later edits stay private until published again |
| A7 | References that aren’t cleared can’t be suggested or used | Protects against unlicensed artwork |
| A8 | `sharp` was added, used only in `src/server/raster.ts` | Turns vector drawings into picture files |
| A9 | Opening an older database makes a copy first (`studio.db.before-v3`) | The upgrade can be undone |

## Decisions for the founder
1. **Partner’s role on screen.** The conversation leads a new project, then moves beside the story. Keep this, or keep it full width for longer?
2. **Automatic placing.** Finished takes fill empty frames without asking, unapproved. Is that right once drawings cost money?
3. **Publishing with unapproved pictures** is allowed with a warning. Should it be blocked?
4. **First live service.** Which image service to connect, and with what spending limits? Nothing is connected until you decide.
5. **Reference library contents.** Who clears permissions, and what counts as proof?

## What comes next
1. Independent review of this branch.
2. The first image adapter, tested on one approved character with a fixed budget.
3. A critic that looks at the image itself, needed before real pictures can be checked.
4. Live conversation through the existing model adapters, compared with the prepared stories.
5. Testing on real phones, Windows and Mac.

## For the reviewer
Start with `src/server/engine/ports.ts`, then `src/server/jobs.ts`, `src/components/Draw.tsx` and `tests/journey.spec.ts`. Useful questions:
- Is anything simulated that isn’t labelled?
- Could any path spend money without confirmation and limits?
- Would a real image service fit `ImageProvider` without changing the screens?

To continue the work, check out the branch and run the checks above. Nothing is left half-finished in the code.
