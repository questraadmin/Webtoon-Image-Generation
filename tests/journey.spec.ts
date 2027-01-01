import { expect, test, type Page } from "@playwright/test";
import { picture } from "./fixture.ts";

// The journey a new creator takes with every service simulated: one sentence to a chapter someone could read.
const problems: string[] = [];
test.beforeEach(async ({ page, baseURL }) => {
  problems.length = 0;
  page.on("pageerror", e => problems.push(e.message));
  page.on("console", m => { if (m.type() === "error" && !/40[0-9]/.test(m.text())) problems.push(m.text()); });
  await page.route("**/*", r => { const u = new URL(r.request().url()); if (u.origin === baseURL || u.protocol === "blob:") return r.continue(); problems.push("Left this computer: " + u.origin); return r.abort(); });
});
test.afterEach(() => { expect(problems).toEqual([]); });

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const go = (page: Page, name: string) => page.getByRole("navigation", { name: /^Project/ }).getByRole("button", { name }).click();
const saved = (page: Page) => expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();
const item = (page: Page, name: RegExp) => page.locator(".panel-hit").and(page.getByRole("group", { name }));
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

async function begin(page: Page, idea: string) {
  await page.goto("/");
  await page.getByLabel("Your story idea").fill(idea);
  await button(page, "Start").click();
  // Lead, rival, place, look, opening scene, layout.
  for (let i = 1; i <= 6; i++) {
    const open = page.getByRole("group", { name: "Pick an answer" }).last();
    await open.locator("button:enabled").first().click();
    if (i < 6) await expect(page.getByRole("group", { name: "Pick an answer" })).toHaveCount(i + 1);
  }
  await button(page, "Add to chapter").click();
  await expect(page.locator(".panel-hit")).toHaveCount(6);
}
/** Opens Draw or Edit: a side panel on a computer, a sheet on a phone. */
async function panel(page: Page, name: "Draw" | "Edit", phone = false) {
  if (!phone) { await page.getByRole("tab", { name }).click(); return; }
  await button(page, "Done").filter({ visible: true }).first().click();
  await page.getByRole("toolbar", { name: "Picture" }).getByRole("button", { name }).click();
}
/** Draws everything that is described and still empty. */
async function drawAll(page: Page, phone = false) {
  if (phone) await button(page, "Draw all").click(); else await panel(page, "Draw");
  await button(page, /^Draw \d+ pictures$/).click();
  await expect(page.locator(".panel-hit img")).toHaveCount(6, { timeout: 25000 });
  await saved(page);
}

for (const phone of [false, true]) test.describe(phone ? "on a phone" : "on a computer", () => {
  if (phone) test.use({ viewport: { width: 390, height: 640 }, isMobile: true, hasTouch: true });
  test("one sentence becomes a published chapter, and it is still there afterwards", async ({ page }, info) => {
    test.setTimeout(90000);
    const shot = (name: string) => page.screenshot({ path: info.outputPath(name + ".png") });
    // 1, 2, 3, 6. A project, a premise from the conversation, and a chapter laid out in scenes
    await begin(page, "A thief who only steals bad memories");
    await expect(button(page, "Simulated AI")).toBeVisible();
    await fits(page);

    // 4. The cast: change how someone looks, draw their sheet, keep it
    await go(page, "Cast");
    await button(page, "Open Mara Quill").click();
    const builder = page.getByRole("dialog");
    await builder.getByRole("button", { name: /^Hair/ }).click();
    await builder.getByRole("group", { name: "Style" }).getByRole("button", { name: "Ponytail" }).click();
    await builder.getByLabel("Or just say it").fill("make her older"); await builder.getByLabel("Or just say it").press("Enter");
    await shot("builder");
    await button(page, /^Draw her/).click();
    await expect(builder.locator(".slots .slot img").first()).toBeVisible({ timeout: 15000 });
    await expect(button(page, "Save and use")).toBeEnabled({ timeout: 15000 });
    await button(page, "Draw these").click();
    await expect(builder.locator(".slot img")).toHaveCount(9, { timeout: 15000 });
    await shot("sheet");
    await button(page, "Save and use").click();
    await expect(page.getByText("will look like this from now on")).toBeVisible();
    await button(page, "Close").first().click();

    // 5. The look: a style, and a picture of the creator's own
    await go(page, "Look");
    await expect(page.getByRole("main").getByRole("button", { name: /^City neon/ })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("main").getByRole("button", { name: /^Golden film/ }).click();
    await expect(page.getByRole("main").getByRole("button", { name: /^Golden film/ })).toHaveAttribute("aria-pressed", "true");
    await fits(page);

    // 7. Pictures arrive, unapproved
    await go(page, "Chapter");
    await drawAll(page, phone);
    await expect(item(page, /approved$/)).toHaveCount(0);
    await shot("drawn");

    // 8. Revise, reject, accept
    await item(page, /^Picture 2/).click({ position: { x: 14, y: 40 } });
    if (phone) await page.getByRole("toolbar", { name: "Picture" }).getByRole("button", { name: "Draw" }).click();
    const takes = page.locator(".takes li"), take = (n: number) => page.locator(`.takes li[data-take="Take ${n}"]`);
    await expect(takes).toHaveCount(1);
    await take(1).getByRole("button", { name: "Change it" }).click();
    await take(1).getByLabel("What should change").fill("move closer"); await take(1).getByLabel("What should change").press("Enter");
    await expect(take(2)).toBeVisible({ timeout: 15000 });
    await expect(take(2).getByText("In use")).toBeVisible();
    await expect(take(2).getByText("“move closer”")).toBeVisible();
    // A note the artist can't follow is admitted, not passed off as done
    await take(2).getByRole("button", { name: "Change it" }).click();
    await take(2).getByLabel("What should change").fill("give it more soul"); await take(2).getByLabel("What should change").press("Enter");
    await expect(take(3).getByText("didn’t understand that note")).toBeVisible({ timeout: 15000 });
    await take(2).getByRole("button", { name: "Use" }).click();
    await take(1).getByRole("button", { name: "Reject" }).click();
    await expect(take(1).getByText("Rejected")).toBeVisible();
    await take(2).getByRole("button", { name: "Approve" }).click();
    await expect(item(page, /approved$/)).toHaveCount(1);
    await shot("revised");

    // 9. Layout and words, apart from the artwork
    await panel(page, "Edit", phone);
    await page.getByLabel("Space above", { exact: true }).fill("220"); await page.getByLabel("Space above", { exact: true }).press("Enter");
    if (phone) await button(page, "Done").first().click();
    await page.locator(".letter-hit").filter({ visible: true }).first()[phone ? "click" : "dblclick"]();
    if (phone) await page.getByRole("toolbar", { name: "Lettering" }).getByRole("button", { name: "Write" }).click();
    await page.getByLabel("Lettering text").fill("One last memory."); await page.keyboard.press("Escape");
    await saved(page);
    // While something is picked its actions stand in for the tabs, until Done
    if (phone) await button(page, "Done").click();

    // 10. As a reader, on a phone-sized page with nothing around it
    await go(page, "Read");
    await expect(page.getByRole("region", { name: "Chapter preview" })).toBeVisible();
    await button(page, "Creator").click();
    await expect(page.locator(".creator-tag").first()).toBeVisible();
    await shot("creator");
    await button(page, "Share").click();
    const share = page.getByRole("dialog");
    await share.getByLabel(/One line/).fill("She steals bad memories. Then she finds her own.");
    await share.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(share.getByText(/^Published/)).toBeVisible();
    await shot("published");
    await share.getByRole("link", { name: "Open the series page" }).click();
    await expect(page.getByText("She steals bad memories. Then she finds her own.")).toBeVisible();
    await button(page, "Start reading").click();
    const reading = page.getByRole("main", { name: "Chapter 1" });
    await expect(reading.getByRole("img", { name: "One last memory." })).toBeAttached();
    await expect(reading.locator(".panel-hit,.creator-tag,.grip")).toHaveCount(0);
    await reading.evaluate(e => { e.scrollTop = 900; });
    await expect(page.locator(".reading.calm")).toBeVisible();
    await page.locator(".tap").nth(1).focus(); await page.keyboard.press("Enter");
    const zoom = page.getByRole("dialog", { name: "Picture" });
    await zoom.locator("img").dblclick();
    await expect(zoom.locator("img")).toHaveAttribute("data-zoom", "2.50");
    await shot("zoom");
    await page.keyboard.press("Escape"); await expect(zoom).toHaveCount(0);
    await fits(page);

    // 11. Closed and opened again: same place, same work
    await page.goto("/");
    await expect(page.getByText("Pick up where you left off")).toBeVisible();
    await page.getByRole("link", { name: /^Continue in/ }).click();
    await go(page, "Chapter");
    await expect(page.locator(".panel-hit img")).toHaveCount(6);
    await expect(page.getByRole("group", { name: "Lettering: One last memory." })).toBeAttached();
    await expect(item(page, /approved$/)).toHaveCount(1);
    // Taking it down makes it private again
    await button(page, "Share").click();
    await share.getByRole("button", { name: "Take down" }).click();
    await expect(share.getByText("Taken down")).toBeVisible();
  });
});

test("a refusal and a failure are explained, and trying again works", async ({ page }) => {
  await begin(page, "Two rival bakers share one oven");
  for (const [next, says] of [["Be refused", /wouldn’t draw this description/], ["Fail", /rehearsed failure/]] as const) {
    const back = page.url();
    await page.goto("/usage"); await button(page, next).click(); await expect(button(page, next)).toHaveAttribute("aria-pressed", "true");
    await page.goto(back);
    await item(page, /^Picture 1/).click({ position: { x: 14, y: 40 } });
    await page.getByRole("tab", { name: "Draw" }).click();
    await button(page, "Draw 2 takes").click();
    await expect(page.locator(".job").getByText(says)).toBeVisible({ timeout: 10000 });
    await expect(page.locator(".takes li")).toHaveCount(0);
  }
  await button(page, "Try again").click();
  await expect(page.locator(".takes li")).toHaveCount(2, { timeout: 10000 });
});

test("layouts, a figure outside its frame, pacing notes and the library", async ({ page }) => {
  test.setTimeout(60000);
  await begin(page, "A courier who finds a small dragon in a parcel");
  await drawAll(page);
  // The figure and its background are separate pictures, and undo puts the flat one back
  await item(page, /^Picture 2/).click({ position: { x: 14, y: 40 } });
  await page.getByRole("tab", { name: "Edit" }).click();
  await page.getByText("Let the figure step out of the frame").click();
  await expect(item(page, /^Picture 2/).locator(".front img")).toBeVisible();
  await page.keyboard.press("Control+z");
  await expect(page.locator(".front img")).toHaveCount(0);
  // A template adds empty pictures or rearranges the ones there
  await button(page, "Picture").click(); await page.getByRole("menuitem", { name: "Choose a layout" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /^Side by side/ }).click();
  await dialog.getByRole("button", { name: "Arrange 2 pictures from here" }).click();
  await expect(page.locator(".panel-hit")).toHaveCount(6);
  await button(page, "Picture").click(); await page.getByRole("menuitem", { name: "Choose a layout" }).click();
  await dialog.getByRole("button", { name: /^Three beats/ }).click();
  await dialog.getByRole("button", { name: "Add 3 empty pictures" }).click();
  await expect(page.locator(".panel-hit")).toHaveCount(9);
  await button(page, "Check the pacing").click();
  await expect(dialog.getByText("The director read the chapter")).toBeVisible();
  await expect(dialog.getByRole("status")).toHaveCount(0);
  await button(page, "Close").click();
  // The library says where everything came from, and won't share what isn't cleared
  await go(page, "Look");
  await page.getByRole("group", { name: "Look sections" }).getByRole("button", { name: "Library" }).click();
  await expect(page.locator(".lib-list button").first()).toBeVisible({ timeout: 20000 });
  await button(page, "Add a reference").click();
  await dialog.getByLabel("Title").fill("Wet alley");
  const wait = page.waitForEvent("filechooser"); await button(page, "Choose a picture").click();
  await (await wait).setFiles([{ name: "alley.png", mimeType: "image/png", buffer: picture(400, 300) }]);
  await expect(dialog.getByText("Until this is cleared")).toBeVisible();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".lib-card").filter({ hasText: "Wet alley" }).getByText("Not cleared")).toBeVisible();
  await page.locator(".lib-card").filter({ hasText: "Wet alley" }).click();
  await expect(button(page, "Use in this project")).toBeDisabled();
  await dialog.getByLabel("Are we allowed to use it?").selectOption("own");
  await dialog.getByRole("button", { name: "Save" }).click();
  await page.locator(".lib-card").filter({ hasText: "Wet alley" }).click();
  await button(page, "Use in this project").click();
  await expect(page.getByText("Added to this project’s moodboard.")).toBeVisible();
});
