import assert from "node:assert/strict";
import test from "node:test";
import { cropRect, duplicatePanel, emptyStrip, layoutStrip, letterOrigin, movePanel, newLetter, newPanel, newSequence, parseStrip,
  removePanel, reorderPanel, setBeside, sliceStrip } from "../src/domain/strip.ts";
import { beatsToSequence, planBeats, shortTitle } from "../src/domain/plan.ts";

const strip = () => ({ ...emptyStrip(), sequences: [
  newSequence({ id: "s1", end: 100, panels: [newPanel({ id: "a", gap: 0, h: 500 }), newPanel({ id: "b", gap: 50, h: 300 }), newPanel({ id: "c", gap: 20, h: 200 })],
    letters: [newLetter({ id: "l", panelId: "b", x: 10, y: 20 })] }),
  newSequence({ id: "s2", panels: [newPanel({ id: "d", gap: 0 })] })] });
const ys = (s: ReturnType<typeof strip>) => { const l = layoutStrip(s); return Object.fromEntries(s.sequences.flatMap(q => q.panels.map(p => [p.id, l.sequences[q.id].y + l.sequences[q.id].panels[p.id].y]))); };

test("pictures and sequences stack with their own spacing", () => {
  assert.deepEqual(ys(strip()), { a: 0, b: 550, c: 870, d: 1170 });
});
test("moving a picture leaves every other picture where it was", () => {
  const moved = movePanel(strip(), "b", 40, -30);
  assert.deepEqual(ys(moved), { a: 0, b: 520, c: 870, d: 1170 });
  assert.equal(moved.sequences[0].panels[1].x, 40);
});
test("lettering follows its picture and leaves with it", () => {
  const moved = movePanel(strip(), "b", 40, 0), seq = moved.sequences[0];
  assert.deepEqual(letterOrigin(seq.letters[0], layoutStrip(moved).sequences.s1.panels), { x: 50, y: 570 });
  assert.equal(removePanel(strip(), "b").sequences[0].letters.length, 0);
  assert.equal(duplicatePanel(strip(), "b").strip.sequences[0].letters.length, 2);
});
test("side by side pictures share a row and the next one clears both", () => {
  const s = setBeside(strip(), "b"), y = ys(s);
  assert.equal(y.a, y.b);
  assert.ok(y.c >= 500);
});
test("reordering keeps the rhythm of the spacing", () => {
  const s = reorderPanel(strip(), "b", -1).sequences[0].panels;
  assert.deepEqual(s.map(p => [p.id, p.gap]), [["b", 0], ["a", 50], ["c", 20]]);
});
test("crop always stays inside the picture", () => {
  const r = cropRect(1000, 500, 200, 200, { zoom: 2, x: 1, y: 1 });
  assert.deepEqual(r, { x: 750, y: 250, w: 250, h: 250 });
});
test("export slices cover the strip exactly and avoid cutting art", () => {
  const cuts = sliceStrip(3000, 1000, [{ y: 100, h: 700 }, { y: 900, h: 400 }]);
  assert.equal(cuts[0].h, 900);
  assert.equal(cuts.reduce((n, c) => n + c.h, 0), 3000);
  assert.ok(cuts.every((c, i) => c.h <= 1000 && c.y === (i ? cuts[i - 1].y + cuts[i - 1].h : 0)));
  assert.equal(sliceStrip(2000, 1000, [{ y: 0, h: 2000 }])[0].clean, false);
});
test("a saved strip survives validation unchanged, and bad ones are refused", () => {
  assert.deepEqual(parseStrip(JSON.parse(JSON.stringify(strip()))), strip());
  assert.throws(() => parseStrip({ sequences: [{ ...strip().sequences[0], background: "url(x)" }] }));
  const twice = strip(); twice.sequences[1].panels[0].id = "a";
  assert.throws(() => parseStrip(twice), /Repeated/);
});
test("a written scene becomes picture beats with its dialogue", () => {
  const beats = planBeats("Rain falls on the empty station. A girl waits under the clock.\n“You came back.”\nSuddenly the lights go out!");
  assert.equal(beats.length, 3);
  assert.deepEqual(beats[1].says, [{ text: "You came back.", kind: "speech" }]);
  assert.equal(beats[2].size, "tall");
  const seq = beatsToSequence(beats, "Station", null);
  assert.ok(seq.panels[2].gap > seq.panels[1].gap);
  assert.equal(seq.letters[0].panelId, seq.panels[1].id);
  assert.deepEqual(planBeats("  \n "), []);
});

test("an attribution stays with the picture before it, and titles never dangle", () => {
  const beats = planBeats("She holds her breath.\n“Fifty-nine.” Ines thinks.");
  assert.deepEqual(beats.map(b => [b.brief, b.says]), [["She holds her breath.", [{ text: "Fifty-nine.", kind: "thought" }]]]);
  assert.equal(shortTitle("The lamp in the workshop is a character too."), "The lamp in the workshop");
  assert.equal(shortTitle("A quiet town."), "A quiet town");
});
