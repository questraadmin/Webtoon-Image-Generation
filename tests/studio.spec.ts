import { execFileSync } from "node:child_process";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { picture } from "./fixture.ts";

const problems: string[] = [];
test.beforeEach(async ({ page, baseURL }) => {
  // These journeys were written against the tidy list. The board has its own test below.
  await page.addInitScript(() => localStorage.setItem("ms-map", "list"));
  problems.length = 0;
  page.on("pageerror", e => problems.push(e.message));
  page.on("console", m => { if (m.type() === "error" && !/40[0-9]/.test(m.text())) problems.push(m.text()); });
  await page.route("**/*", r => { const u = new URL(r.request().url()); if (u.origin === baseURL || u.protocol === "blob:") return r.continue(); problems.push("Left this computer: " + u.origin); return r.abort(); });
});
test.afterEach(() => { expect(problems).toEqual([]); });

const button = (page: Page | Locator, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const saved = (page: Page) => expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();
const file = (name: string, w = 800, h = 1000) => ({ name, mimeType: "image/png", buffer: picture(w, h) });
async function choose(page: Page, click: () => Promise<void>, files: ReturnType<typeof file>[]) { const wait = page.waitForEvent("filechooser"); await click(); await (await wait).setFiles(files); }
const item = (page: Page, name: RegExp) => page.locator(".panel-hit").and(page.getByRole("group", { name }));

test("the whole creator journey", async ({ page }, info) => {
  const shot = (name: string) => page.screenshot({ path: info.outputPath(name + ".png") });
  await page.goto("/");
  await shot("01-first-visit");
  // 1. Create an original project from an idea
  await page.getByLabel("Your story idea").fill("A clockmaker finds a door that only opens at 3:07 in the morning.");
  await button(page, "Start").click();
  await button(page, "Skip the questions").click();

  // 2, 4. Develop the story with the partner; suggestions wait for approval
  const partner = page.getByRole("region", { name: "Creative partner" });
  await expect(partner.getByText("Offline helper")).toBeVisible();
  await expect(page.locator(".tile")).toHaveCount(0);
  await partner.getByRole("button", { name: "Keep", exact: true }).click();
  await expect(page.locator(".tile")).toHaveCount(1);
  const say = async (text: string) => { await partner.getByRole("textbox", { name: "Message" }).fill(text); await partner.getByRole("textbox", { name: "Message" }).press("Enter"); await expect(partner.getByRole("textbox", { name: "Message" })).toHaveValue(""); };
  await say("The hero is a quiet clockmaker named Ines. She counts seconds when she is afraid.");
  await partner.getByRole("button", { name: "Keep", exact: true }).click();
  const ines = page.getByRole("region", { name: "Characters" }).locator(".tile");
  await ines.getByRole("button", { name: "Options for Ines" }).click();
  await page.getByRole("menuitem", { name: "Make canon" }).click();
  await expect(ines.getByText("Canon")).toBeVisible();

  // 5. Develop a scene and connect it to canon
  await button(page, "Add scene").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("The door at 3:07");
  await dialog.getByLabel(/What happens/).fill("Rain runs down the window of a narrow workshop. Ines winds the last clock.\n“One more minute.”\nThe second hand stops.\nSuddenly a door opens in the bare wall!");
  await dialog.getByRole("button", { name: "Save" }).click();
  const scene = page.locator(".tile").filter({ hasText: "The door at 3:07" });
  await scene.getByRole("button", { name: /^Open/ }).click();
  await dialog.getByLabel("Connect to").selectOption({ label: "Ines" });
  await dialog.getByLabel("Relationship").fill("appears in");
  await dialog.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(dialog.getByText(", appears in")).toBeVisible();
  await button(page, "Close").click();
  // Changing canon flags the scene and leaves its words alone
  await ines.getByRole("button", { name: /^Open/ }).click();
  await dialog.getByLabel(/Who they are/).fill("A quiet clockmaker who counts seconds aloud when she is afraid.");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(scene.getByText("Check this")).toBeVisible();
  await shot("02-story-map");

  // 3. References: import, approve, replace, recover
  await page.getByRole("navigation", { name: "Project" }).getByRole("button", { name: "References" }).click();
  const owner = page.locator(".ref-owner").filter({ hasText: "Ines" });
  await choose(page, () => owner.getByRole("button", { name: "Add pictures" }).click(), [file("Ines front.png", 400, 600)]);
  await owner.getByRole("button", { name: "Open Ines front" }).click();
  await dialog.getByRole("button", { name: "Approve" }).click();
  await expect(dialog.getByRole("button", { name: "Remove approval" })).toBeVisible();
  await expect(dialog.getByLabel(/May be sent/)).not.toBeChecked();
  await choose(page, () => dialog.getByRole("button", { name: "Replace" }).click(), [file("Ines v2.png", 500, 600)]);
  await expect(owner.getByText("Not approved")).toBeVisible();
  await owner.getByRole("button", { name: "Open Ines front" }).click();
  await expect(dialog.getByText("Earlier pictures")).toBeVisible();
  await dialog.getByRole("button", { name: "Approve" }).click();
  await shot("03-reference");
  await button(page, "Close").click();

  // 6. Scene to visual sequence
  await page.getByRole("navigation", { name: "Project" }).getByRole("button", { name: "Story Map" }).click();
  await scene.getByRole("button", { name: "Split into pictures" }).click();
  await expect(page.locator(".panel-hit")).toHaveCount(4);
  await expect(page.locator(".letter-hit")).toHaveCount(1);
  await saved(page);

  // 7, 8. Draw placeholder takes, compare, use, approve, reject
  await item(page, /^Picture 1/).click();
  await page.getByRole("tab", { name: "Draw" }).click();
  await expect(page.getByText("No image service is connected yet")).toBeVisible();
  await expect(page.getByText("Sharing 1 picture and 1 fact")).toBeVisible();
  await button(page, "Draw 2 takes").click();
  await expect(page.locator(".job").getByText("Drawing…")).toBeVisible();
  await expect(page.locator(".takes li")).toHaveCount(2);
  await button(page, "Preview Take 2").click();
  await expect(page.getByText("Previewing a take")).toBeVisible();
  await page.locator(".takes li").nth(1).getByRole("button", { name: "Use" }).click();
  await page.locator(".takes li").nth(1).getByRole("button", { name: "Approve" }).click();
  await page.locator(".takes li").nth(0).getByRole("button", { name: "Reject" }).click();
  await expect(item(page, /approved$/)).toHaveCount(1);
  await shot("04-workshop-draw");
  // Import real artwork into the second picture
  await item(page, /^Picture 2/).click();
  await choose(page, () => page.getByRole("toolbar", { name: "Picture" }).getByRole("button", { name: "Import" }).click(), [file("winding.png")]);
  await expect(item(page, /^Picture 2/).locator("img")).toBeVisible();
  await expect(page.locator(".takes li")).toHaveCount(1);
  // Mark an area: it becomes the next request, and the picture in use is untouched
  await page.getByRole("toolbar", { name: "Picture" }).getByRole("button", { name: "Mark area" }).click();
  const second = item(page, /^Picture 2/), area = (await second.boundingBox())!;
  await page.mouse.move(area.x + 40, area.y + 60); await page.mouse.down(); await page.mouse.move(area.x + 160, area.y + 160, { steps: 4 }); await page.mouse.up();
  await expect(page.getByText("Change the marked area")).toBeVisible();
  await button(page, "Draw 2 takes").click();
  await expect(page.locator(".takes li")).toHaveCount(3);
  await expect(second.locator("img")).toBeVisible();

  // 9. Dialogue and inner thought
  const speech = page.locator(".letter-hit").first();
  await speech.dblclick();
  await page.getByLabel("Lettering text").fill("Just one more minute.");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("group", { name: "Lettering: Just one more minute." })).toBeVisible();
  await item(page, /^Picture 3/).click();
  await button(page, "Lettering").click();
  await page.getByRole("menuitem", { name: "Inner thought" }).click();
  await page.getByLabel("Lettering text").fill("Fifty-eight. Fifty-nine.");
  await page.keyboard.press("Escape");

  // 10. Move, resize, space, undo
  await item(page, /^Picture 3/).click();
  await page.getByRole("tab", { name: "Edit" }).click();
  const space = page.getByLabel("Space above", { exact: true }), before = await space.inputValue();
  const grip = (await page.getByRole("button", { name: /^Space above,/ }).boundingBox())!;
  await page.mouse.move(grip.x + 10, grip.y + 8); await page.mouse.down(); await page.mouse.move(grip.x + 10, grip.y + 68, { steps: 6 }); await page.mouse.up();
  expect(Number(await space.inputValue())).toBeGreaterThan(Number(before) + 60);
  await page.keyboard.press("Control+z");
  await expect(space).toHaveValue(before);
  await page.keyboard.press("Control+Shift+z");
  await expect(space).not.toHaveValue(before);
  const third = item(page, /^Picture 3/), height = page.getByLabel("Height", { exact: true }), was = Number(await height.inputValue());
  await third.locator(".grip.s").scrollIntoViewIfNeeded();
  const edge = (await third.locator(".grip.s").boundingBox())!;
  await page.mouse.move(edge.x + 5, edge.y + 5); await page.mouse.down(); await page.mouse.move(edge.x + 5, edge.y + 50, { steps: 4 }); await page.mouse.up();
  expect(Number(await height.inputValue())).toBeGreaterThan(was + 40);
  await page.getByLabel("Effect").selectOption("speed");
  await saved(page);
  await shot("05-workshop-edit");

  // 13. Named version, damage, recovery
  await button(page, "Chapter options").click(); await page.getByRole("menuitem", { name: "Versions" }).click();
  await dialog.getByLabel("Version name").fill("Good pacing"); await button(page, "Save version").click();
  await expect(dialog.getByText("Good pacing")).toBeVisible();
  await button(page, "Close").click();
  await item(page, /^Picture 2/).click(); await page.keyboard.press("Delete");
  await expect(page.locator(".panel-hit")).toHaveCount(3);
  await saved(page);
  await button(page, "Chapter options").click(); await page.getByRole("menuitem", { name: "Versions" }).click();
  await dialog.locator("li").filter({ hasText: "Good pacing" }).getByRole("button", { name: "Restore" }).click();
  await expect(page.locator(".panel-hit")).toHaveCount(4);

  // 11. Read on a phone screen, then come back to the same place
  await page.getByRole("navigation", { name: "Project" }).getByRole("button", { name: "Read" }).click();
  const phone = page.getByRole("region", { name: "Chapter preview" });
  await expect.poll(async () => (await phone.boundingBox())!.width).toBe(390);
  await expect(phone.getByRole("img", { name: "Just one more minute." })).toBeAttached();
  await expect(phone.locator(".grip,.picture-note,.panel-hit")).toHaveCount(0);
  await phone.evaluate(e => { e.scrollTop = 420; });
  await shot("06-reader");
  await button(page, "Edit this part").click();
  await expect(page.locator(".panel-hit.on")).toHaveCount(1);

  // 12. Save, close and reopen
  await page.reload();
  await expect(page.locator(".panel-hit")).toHaveCount(4);
  await expect(page.getByRole("group", { name: "Lettering: Fifty-eight. Fifty-nine." })).toBeVisible();

  // 15. Export, and check the files are real
  await button(page, "Chapter options").click(); await page.getByRole("menuitem", { name: "Export" }).click();
  await expect(dialog.getByText(/still grey blocks/)).toBeVisible();
  await shot("07-export");
  const wait = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Export", exact: true }).click();
  const zip = info.outputPath("export.zip");
  await (await wait).saveAs(zip);
  const listing = execFileSync("python3", ["-c", "import zipfile,sys,json,struct\nz=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None\nm=json.loads(z.read('contents.json'));t=0\nfor i in m['images']:\n b=z.read(i['file']);w,h=struct.unpack('>II',b[16:24]);assert (w,h)==(800,i['height']) and i['top']==t and h<=1280;t+=h\nprint(len(m['images']),m['placeholders'])", zip], { encoding: "utf8" });
  expect(listing.trim()).toMatch(/^\d+ 3$/);
  await button(page, "Close").click();

  // 14. Usage
  await page.getByRole("link", { name: "Home" }).click();
  await expect(page.getByText("Pick up where you left off")).toBeVisible();
  await shot("08-home");
  await page.getByRole("link", { name: "Usage and diagnostics" }).click();
  await expect(page.getByText("nothing has been charged")).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await button(page, "Details").first().click();
  await expect(page.getByText('"method": "region"')).toBeVisible();
  await shot("09-usage");
  await button(page, "Fail").click();
  await expect(button(page, "Fail")).toHaveAttribute("aria-pressed", "true");

  // A failure is explained and can be retried
  await page.goto("/"); await page.getByRole("link", { name: /^Continue in/ }).click();
  await item(page, /^Picture 4/).click();
  await page.getByRole("tab", { name: "Draw" }).click();
  await button(page, "Draw 2 takes").click();
  await expect(page.getByText(/Nothing was drawn/)).toBeVisible();
  await button(page, "Try again").click();
  await expect(page.locator(".takes li")).toHaveCount(2);
});

test("projects can be imported, renamed, copied, archived and deleted safely", async ({ page }) => {
  await page.goto("/");
  await choose(page, () => button(page, "Import artwork").click(), [file("Harbour 1.png"), file("Harbour 2.png", 800, 500)]);
  await expect(page.locator(".panel-hit img")).toHaveCount(2);
  await page.getByLabel("Project title").fill("Harbour"); await page.getByLabel("Project title").press("Enter");
  await expect(page.getByLabel("Project title")).toHaveValue("Harbour");
  await page.getByRole("link", { name: "Home" }).click();
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Library" }).click();
  const book = (name: string) => page.locator(".book").filter({ has: page.getByRole("link", { name, exact: true }) });
  const option = async (name: string, action: string) => { await book(name).getByRole("button", { name: `Options for ${name}` }).click(); await page.getByRole("menuitem", { name: action }).click(); };
  // A cover is the creator's own picture; without one the plain placeholder stays.
  await expect(book("Harbour").locator(".cover-art")).toHaveCount(0);
  await choose(page, () => option("Harbour", "Choose a cover"), [file("cover.png", 600, 800)]);
  await expect(book("Harbour").locator(".cover-art")).toBeVisible();
  await option("Harbour", "Remove the cover"); await expect(book("Harbour").locator(".cover-art")).toHaveCount(0);
  await button(page, "Undo").click(); await expect(book("Harbour").locator(".cover-art")).toBeVisible();
  await option("Harbour", "Duplicate"); await expect(book("Harbour (copy)")).toBeVisible();
  await option("Harbour", "Archive"); await expect(book("Harbour")).toHaveCount(0);
  await button(page, "Undo").click(); await expect(book("Harbour")).toBeVisible();
  await option("Harbour", "Move to Trash");
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: /Library/ }).click();
  await page.getByRole("navigation", { name: "Projects" }).getByRole("button", { name: /Trash/ }).click();
  await option("Harbour", "Delete forever");
  await expect(page.getByRole("dialog").getByRole("button", { name: "Delete forever" })).toBeDisabled();
  await page.getByLabel("Type the title to confirm").fill("Harbour");
  await page.getByRole("dialog").getByRole("button", { name: "Delete forever" }).click();
  await expect(book("Harbour")).toHaveCount(0);
  await page.getByRole("navigation", { name: "Projects" }).getByRole("button", { name: /Projects/ }).click();
  await book("Harbour (copy)").getByRole("link", { name: "Harbour (copy)", exact: true }).click();
  await expect(page.locator(".panel-hit img")).toHaveCount(2);
  expect(await page.locator(".panel-hit img").first().evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(800);
});

test("a blank sheet lets the creator draft, sketch, and read without AI", async ({ page }, info) => {
  const generation: string[] = [];
  page.on("request", request => { if (/\/(messages|jobs)$/.test(new URL(request.url()).pathname)) generation.push(request.url()); });
  await page.goto("/");
  await button(page, "Blank project").click();
  await expect(page.getByRole("heading", { name: "Blank sheet" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("blank-sheet.png") });
  await button(page, /^Write a scene/).click();
  const draft = page.getByRole("dialog", { name: "Write a scene" });
  const writing = "A bicycle rolls past the gate.\n“I thought you’d left.”\nA light comes on upstairs.";
  await draft.getByRole("textbox", { name: "Your scene" }).fill(writing);
  const preview = draft.getByRole("region", { name: "Scroll preview" });
  await expect(preview.getByText("A light comes on upstairs.")).toBeVisible();
  await expect(preview.getByRole("img", { name: "I thought you’d left." })).toBeAttached();
  await draft.getByRole("button", { name: "Slow reveal" }).click();
  await page.screenshot({ path: info.outputPath("scene-draft.png") });
  await draft.getByRole("button", { name: "Add to chapter" }).click();
  await expect(page.locator(".panel-hit")).toHaveCount(2);
  const project = new URL(page.url());
  const read = async (path: string) => (await page.request.get(project.origin + "/api/projects/" + project.pathname.split("/").at(-1) + path)).json();
  await saved(page);
  const snap = await read("");
  const { doc } = await read("/chapters/" + snap.project.chapterId);
  expect(snap.cards[0].body).toBe(writing);
  expect(doc.sequences[0].sceneId).toBe(snap.cards[0].id);
  expect(doc.sequences[0].panels[1].gap).toBe(380);

  await button(page, "Picture").click();
  await page.getByRole("menuitem", { name: "Sketch a picture" }).click();
  const sketch = page.getByRole("dialog", { name: "Sketch a picture" });
  const paper = sketch.getByLabel("Drawing area");
  const bounds = (await paper.boundingBox())!;
  await page.mouse.move(bounds.x + 70, bounds.y + 75); await page.mouse.down();
  await page.mouse.move(bounds.x + 125, bounds.y + 140, { steps: 8 }); await page.mouse.up();
  await sketch.getByRole("button", { name: "Undo stroke" }).click();
  await expect(sketch.getByRole("button", { name: "Add sketch to chapter" })).toBeDisabled();
  await sketch.getByRole("button", { name: "Blue" }).click();
  await page.mouse.move(bounds.x + 80, bounds.y + 100); await page.mouse.down();
  await page.mouse.move(bounds.x + 180, bounds.y + 140, { steps: 8 }); await page.mouse.up();
  await page.screenshot({ path: info.outputPath("sketch.png") });
  await sketch.getByRole("button", { name: "Add sketch to chapter" }).click();
  await expect(page.locator(".panel-hit")).toHaveCount(3);
  await expect(page.getByRole("img", { name: "Hand-drawn sketch" })).toBeVisible();
  await saved(page);
  await page.reload();
  await expect(page.getByRole("img", { name: "Hand-drawn sketch" })).toBeVisible();
  await page.getByRole("navigation", { name: "Project" }).getByRole("button", { name: "Read" }).click();
  await expect(page.getByRole("img", { name: "I thought you’d left." })).toBeAttached();
  expect(generation).toEqual([]);
});

test("the Story Map is quick to fill by hand, with questions and a next step", async ({ page }) => {
  const generation: string[] = [];
  page.on("request", request => { if (/\/(messages|jobs)$/.test(new URL(request.url()).pathname)) generation.push(request.url()); });
  await page.goto("/");
  await button(page, "Blank project").click();
  await page.getByRole("navigation", { name: "Project" }).getByRole("button", { name: "Story Map" }).click();
  const map = page.getByRole("main", { name: "Story Map" }), jot = map.getByLabel("Jot an idea"), kinds = map.getByRole("group", { name: "Kind of idea" });

  // Jot without opening anything: Enter adds the card and keeps the cursor ready for the next one.
  await jot.fill("Rin: a night courier");
  await jot.press("Enter");
  await expect(button(map, "Open Rin")).toBeVisible();
  await expect(jot).toBeFocused();
  await expect(jot).toHaveValue("");
  await button(kinds, "Scene").click();
  await jot.fill("Rin stops at the gate. “It was locked last night.” A light comes on upstairs.");
  await jot.press("Enter");
  await expect(button(map, "Open Rin stops at the gate")).toBeVisible();

  // The next step follows the story, and another is always on offer.
  const next = map.getByRole("region", { name: "Next step" });
  await expect(next).toContainText("Say what this story is about");
  await button(next, "Something else").click();
  await expect(next).toContainText("Rin is still a sketch");
  await button(next, "Work on Rin").click();

  // The card opens with the question written in. Closing without typing asks nothing.
  const card = page.getByRole("dialog", { name: "Character" }), writing = card.getByRole("textbox", { name: /Who they are/ });
  await expect(writing).toHaveValue("a night courier\n\nWhat do they want that they would never say out loud?\n");
  await button(card, "Close").click();
  await expect(card).toBeHidden();
  await button(map, "Open Rin").click();
  await expect(writing).toHaveValue("a night courier");

  // A question becomes part of the writing, and typing carries straight on.
  const question = await card.locator(".spark-q").innerText();
  await button(card, "Another").click();
  await expect(card.locator(".spark-q")).not.toHaveText(question);
  const asked = await card.locator(".spark-q").innerText();
  await button(card, "Answer this").click();
  await expect(writing).toBeFocused();
  await page.keyboard.type("To stop taking jobs from people she fears.");
  await expect(writing).toHaveValue(`a night courier\n\n${asked}\nTo stop taking jobs from people she fears.`);

  // Sketch the character by hand, straight onto the card.
  await button(card, "Sketch one").click();
  const pad = page.getByRole("dialog", { name: "Sketch a reference" }), paper = await pad.getByLabel("Drawing area").boundingBox();
  await page.mouse.move(paper!.x + 60, paper!.y + 60); await page.mouse.down(); await page.mouse.move(paper!.x + 160, paper!.y + 180, { steps: 6 }); await page.mouse.up();
  await button(pad, "Add as reference").click();
  // Saving a full-size drawing can take a few seconds on a busy machine.
  await expect(pad).toBeHidden({ timeout: 15000 });
  await expect(card.getByRole("button", { name: "Open Hand-drawn sketch" })).toBeVisible();
  await button(card, "Save").click();
  await expect(map.getByRole("img", { name: "Hand-drawn sketch" })).toBeVisible();

  // A scene shows its pictures while it is written.
  await button(map, "Open Rin stops at the gate").click();
  const scene = page.getByRole("dialog", { name: "Scene" }), pictures = scene.getByRole("region", { name: "Scene as pictures" });
  await expect(pictures.getByText("A light comes on upstairs.")).toBeVisible();
  await expect(scene.getByText("2 pictures · 1 line of dialogue")).toBeVisible();
  await button(scene, "Close").click();

  await page.reload();
  await expect(button(map, "Open Rin")).toBeVisible();
  expect(generation).toEqual([]);
});

test("the Story Map board is a free canvas to think on, typed straight onto the cards", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ms-map", "board"));
  const generation: string[] = [];
  page.on("request", request => { if (/\/(messages|jobs)$/.test(new URL(request.url()).pathname)) generation.push(request.url()); });
  await page.goto("/");
  await button(page, "Blank project").click();
  await page.getByRole("navigation", { name: "Project" }).getByRole("button", { name: "Story Map" }).click();
  const board = page.getByRole("main", { name: "Story Map" });

  // An empty board offers places to start. Typing there makes the card; nothing opens.
  await board.getByRole("button", { name: /Who is it about/ }).click();
  await page.keyboard.type("Rin: a night courier");
  await page.keyboard.press("Enter");
  const rin = board.getByRole("article", { name: "Character: Rin" });
  await expect(rin).toContainText("a night courier");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Double-click anywhere for a sticky note.
  await board.dblclick({ position: { x: 760, y: 200 } });
  await page.keyboard.type("fog every night, nobody asks why");
  await board.click({ position: { x: 760, y: 620 } });
  const note = board.getByRole("article", { name: /^Note: fog every night/ });
  await expect(note).toBeVisible();

  // Click the words to change them where they sit.
  await rin.getByText("a night courier").click();
  await rin.getByLabel("Text").pressSequentially(" who hates mornings");
  await rin.getByLabel("Title").fill("Rin Okabe");
  await board.click({ position: { x: 760, y: 620 } });
  const okabe = board.getByRole("article", { name: "Character: Rin Okabe" });
  await expect(okabe).toContainText("a night courier who hates mornings");

  // A question is one click away, written into the card to answer.
  await okabe.getByRole("heading").click();
  await page.getByRole("button", { name: "Ask me a question" }).click();
  await expect(okabe.getByLabel("Text")).toHaveValue(/a night courier who hates mornings\n\n.+\?\n$/);
  await okabe.getByLabel("Text").pressSequentially("Being first.");
  await board.click({ position: { x: 760, y: 620 } });
  await expect(okabe).toContainText("Being first.");

  // Colour it, turn the note into a place, and connect the two with a label.
  await okabe.getByRole("heading").click();
  await page.getByRole("button", { name: "Colour: Rose" }).click();
  await expect(okabe).toHaveClass(/tint-rose/);
  await note.click();
  await board.click({ position: { x: 760, y: 620 } });
  await note.click();
  await page.getByRole("button", { name: "Note", exact: true }).first().click();
  await page.getByRole("menuitem", { name: "Turn into world" }).click();
  const fog = board.getByRole("article", { name: /^World: fog every night/ });
  await expect(fog).toBeVisible();
  await okabe.getByRole("heading").click();
  await board.click({ position: { x: 760, y: 620 } });
  await okabe.getByRole("heading").click();
  await page.getByRole("button", { name: "Connect to another card" }).click();
  await fog.click();
  await page.getByLabel("What connects them").fill("works in");
  await page.keyboard.press("Enter");
  await expect(board.getByRole("button", { name: "Connection: works in" })).toBeVisible();

  // Drag a card. It stays where it was put, even after the page is opened again.
  const before = (await okabe.boundingBox())!;
  await page.mouse.move(before.x + 30, before.y + 12);
  await page.mouse.down();
  await page.mouse.move(before.x + 150, before.y + 132, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await okabe.boundingBox())!.x - before.x)).toBe(120);
  await board.getByRole("button", { name: "Group" }).click();
  await expect(board.getByRole("region", { name: "Group: New group" })).toBeVisible();
  await page.reload();
  await expect(okabe).toBeVisible();
  expect(Math.round((await okabe.boundingBox())!.x - before.x)).toBe(120);
  await expect(board.getByRole("button", { name: "Connection: works in" })).toBeVisible();

  // The list is the same story in tidy sections.
  await page.getByRole("group", { name: "Story Map view" }).getByRole("radio", { name: "List" }).click().catch(() => button(page, "List").click());
  await expect(page.getByRole("region", { name: "Characters" }).getByRole("button", { name: "Open Rin Okabe" })).toBeVisible();
  await expect(page.getByRole("region", { name: "World and lore" })).toContainText("fog every night");
  expect(generation).toEqual([]);
});

test("a second window cannot overwrite newer work", async ({ page, context }) => {
  await page.goto("/"); await button(page, "Blank project").click();
  await page.getByRole("navigation", { name: "Project" }).getByRole("button", { name: "Workshop" }).click();
  await button(page, "Blank picture").click(); await saved(page);
  const other = await context.newPage(); await other.goto(page.url());
  await expect(other.locator(".panel-hit")).toHaveCount(1);
  await page.keyboard.press("Control+d"); await expect(page.locator(".panel-hit")).toHaveCount(2); await saved(page);
  await other.locator(".panel-hit").click(); await other.keyboard.press("Delete");
  await expect(other.getByText("changed in another window")).toBeVisible();
  await button(other, "Load the newer copy").click();
  await expect(other.locator(".panel-hit")).toHaveCount(2);
});

test("home and reader fit a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await fits();
  await button(page, "Blank project").click();
  for (const view of ["References", "Workshop", "Read", "Story Map"]) { await page.getByRole("navigation", { name: "Project" }).getByRole("button", { name: view }).click(); await fits(); }
  await expect(page.getByRole("heading", { name: "Where does this story begin?" })).toBeVisible();
  // No vector images anywhere.
  expect(await page.locator("svg").count()).toBe(0);
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 720 } });
  test("the sketch pad fits a phone and accepts a touch stroke", async ({ page, context }) => {
    await page.goto("/");
    await button(page, "Blank project").tap();
    await button(page, /^Sketch a picture/).tap();
    const sketch = page.getByRole("dialog", { name: "Sketch a picture" });
    const paper = await sketch.getByLabel("Drawing area").boundingBox();
    expect(paper).toBeTruthy();
    expect(paper!.x).toBeGreaterThanOrEqual(0);
    expect(paper!.x + paper!.width).toBeLessThanOrEqual(375);
    const touch = await context.newCDPSession(page), x = paper!.x + 35, y = paper!.y + 45;
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + 80, y: y + 40 }] });
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(sketch.getByRole("button", { name: "Add sketch to chapter" })).toBeEnabled();
    await sketch.getByRole("button", { name: "Add sketch to chapter" }).tap();
    await expect(page.getByRole("img", { name: "Hand-drawn sketch" })).toBeVisible();
    await saved(page);
  });
  test("a swipe scrolls, a tap selects, and controls are big enough", async ({ page, context }) => {
    await page.goto("/");
    await button(page, "Blank project").tap();
    await page.getByRole("navigation", { name: "Project" }).getByRole("button", { name: "Workshop" }).tap();
    await button(page, "Blank picture").tap(); await saved(page);
    await button(page, "Picture").tap(); await page.getByRole("menuitem", { name: "Blank picture" }).tap();
    await expect(page.locator(".panel-hit")).toHaveCount(2); await saved(page);
    await page.reload(); await expect(page.locator(".panel-hit")).toHaveCount(2);
    const box = (await page.locator(".scroll").boundingBox())!, touch = await context.newCDPSession(page), x = box.x + 120, y = box.y + box.height * .6;
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 10; i++) { await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - i * 15 }] }); await page.waitForTimeout(16); }
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(() => page.locator(".scroll").evaluate(e => e.scrollTop)).toBeGreaterThan(60);
    await expect(button(page, "Undo")).toBeDisabled();
    await expect(page.locator(".panel-hit.on")).toHaveCount(0);
    await page.locator(".panel-hit").first().tap();
    await expect(page.locator(".panel-hit.on")).toHaveCount(1);
    await button(page, "More for this picture").tap();
    const menu = (await page.getByRole("menu").boundingBox())!;
    expect(menu.x).toBeGreaterThanOrEqual(0); expect(menu.x + menu.width).toBeLessThanOrEqual(375);
    await page.keyboard.press("Escape");
    const small = await page.locator("button:visible").evaluateAll(all => all.filter(e => !e.closest(".panel-hit")).map(e => [e.textContent, e.getBoundingClientRect().height] as const).filter(([, h]) => h < 40));
    expect(small).toEqual([]);
  });
});

test("choosing a partner, checking what is sent, and comparing answers", async ({ page }, info) => {
  await page.goto("/");
  await page.getByLabel("Your story idea").fill("A girl repairs radios on an island.");
  await button(page, "Start").click();
  await button(page, "Skip the questions").click();
  const partner = page.getByRole("region", { name: "Creative partner" });
  await partner.getByRole("button", { name: "Keep", exact: true }).click();
  await partner.getByRole("button", { name: /^Change partner/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: /GPT-6 Luna/ }).check();
  await expect(dialog.getByText("Needs an OpenAI key")).toBeVisible();
  await expect(dialog.getByRole("button", { name: /GPT-6 Luna/ })).toBeDisabled();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await partner.getByRole("textbox", { name: "Message" }).fill("What does the girl find in a radio?");
  await button(page, "See what’s sent").click();
  await expect(dialog.getByText(/1 story card/)).toBeVisible();
  await dialog.getByText("Read every word").click();
  await expect(dialog.getByText("What does the girl find in a radio?")).toBeVisible();
  await page.screenshot({ path: info.outputPath("sent.png") });
  await button(page, "Close").click();
  await page.goto("/compare");
  await button(page, "Add case").first().click();
  await dialog.getByLabel("Name").fill("Opening");
  await dialog.getByLabel("Message to the model").fill("Rain falls on the harbour. Mira finds a radio.");
  await dialog.getByRole("button", { name: "Add a story fact" }).click();
  await dialog.getByLabel("Fact title").fill("Mira"); await dialog.getByLabel("Fact text").fill("Repairs radios.");
  await dialog.getByRole("button", { name: "Add case" }).click();
  await button(page, "Run").click();
  const answer = page.locator(".answer");
  await expect(answer.getByText("Answer A")).toBeVisible();
  await expect(answer.getByText("Offline helper")).toHaveCount(0);
  await answer.getByRole("button", { name: "Creative quality: 3" }).click();
  await answer.getByRole("button", { name: "Yes", exact: true }).click();
  await answer.getByRole("button", { name: "Save rating" }).click();
  await expect(answer.getByText("Offline helper")).toBeVisible();
  await page.screenshot({ path: info.outputPath("compare.png") });
  await button(page, "Totals").click();
  await expect(page.getByRole("row", { name: /Creative quality/ })).toContainText("3.0");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("home rolls an idea into the prompt and Explore has example stories that open as a ready board", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ms-map", "board"));
  await page.goto("/");
  const idea = page.getByLabel("Your story idea");
  // The left menu folds to icons and opens again.
  await button(page, "Collapse the menu").click();
  await expect(page.getByText("Manga Studio", { exact: true })).toBeHidden();
  await button(page, "Open the menu").click();
  await expect(page.getByText("Manga Studio", { exact: true })).toBeVisible();
  await button(page, "Roll an idea").click();
  await expect(idea).not.toHaveValue("");
  const first = await idea.inputValue();
  await button(page, "Roll an idea").click();
  await expect(idea).not.toHaveValue(first);

  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Explore" }).click();
  await page.getByRole("region", { name: "Start from an example" }).getByRole("button", { name: /Second Bell/ }).click();
  const board = page.getByRole("main", { name: "Story Map" });
  await expect(board.getByRole("article", { name: "Character: Mio" })).toBeVisible();
  await expect(board.getByRole("article", { name: "Character: Kai" })).toBeVisible();
  await expect(board.getByRole("button", { name: "Connection: by night" })).toBeVisible();
  // It is the creator's own copy: changing it leaves the example as it was.
  await board.getByRole("article", { name: "Character: Mio" }).getByRole("heading").click();
  await board.getByLabel("Title").fill("Mio Tan");
  await page.keyboard.press("Escape");
  await expect(board.getByRole("article", { name: "Character: Mio Tan" })).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("link", { name: /^Continue in Story Map: Second Bell/ })).toBeVisible();
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Explore" }).click();
  await expect(page.getByRole("region", { name: "Start from an example" }).getByRole("button", { name: /Second Bell/ })).toBeVisible();
});

test("an idea is planned with questions before the board is built", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Your story idea").fill("A girl repairs radios on an island.");
  await button(page, "Start").click();
  // The idea names a place, so the partner does not ask about the world.
  const plan = page.getByRole("main", { name: "Story plan" }), partner = page.getByRole("complementary", { name: "Creative partner" });
  await expect(plan.getByText("Already in your idea")).toBeVisible();
  await expect(partner.getByText("Question 1 of 5")).toBeVisible();
  // A picture choice, an answer in your own words, a skip, and letting the partner decide.
  await partner.getByRole("button", { name: /^Quiet and watchful/ }).click();
  await expect(plan.getByText("Quiet and watchful. Notices what everyone else walks past.")).toBeVisible();
  await partner.getByRole("textbox", { name: "Something else they want" }).fill("To hear her mother's voice on the air again");
  await partner.getByRole("button", { name: "Use this" }).click();
  await button(page, "Skip for now").click();
  await expect(plan.getByText("Left for later")).toBeVisible();
  await button(page, "You decide").click();
  await partner.getByRole("button", { name: /^A quiet ordinary day/ }).click();
  // An answer can be changed from the plan before anything is built.
  await expect(partner.getByRole("heading", { name: "Ready to see it unfold?" })).toBeVisible();
  await plan.getByRole("button", { name: /^Main character/ }).click();
  await partner.getByRole("button", { name: /^Loud and kind/ }).click();
  await expect(plan.getByText("Loud and kind. Says too much, means all of it, helps anyway.")).toBeVisible();
  await button(page, "See it unfold").click();
  // The answers become cards on the board, in the creator's own words.
  await expect(page.locator(".tile", { hasText: "To hear her mother's voice on the air again" })).toBeVisible();
  await expect(page.locator(".tile")).toHaveCount(4);
  // List cards show their text in full height, not as thin strips.
  expect((await page.locator(".tile", { hasText: "Look and feel" }).boundingBox())!.height).toBeGreaterThan(60);
  await expect(page.getByRole("navigation", { name: "Project" })).toBeVisible();
});
