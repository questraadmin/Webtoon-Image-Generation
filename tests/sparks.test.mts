import assert from "node:assert/strict";
import test from "node:test";
import { askInBody, nextSpark, nextSteps, SPARKS, splitCapture } from "../src/domain/sparks.ts";
import { CARD_KINDS, type Card, type CardKind } from "../src/domain/types.ts";

const card = (kind: CardKind, title: string, body = ""): Card => ({ id: title, projectId: "p", kind, title, body, status: "idea", sort: 0, rev: 1, needsReview: false, source: "you", updatedAt: 0, secret: false });

test("every kind of card has questions, and they cycle without running out", () => {
  for (const kind of CARD_KINDS) {
    assert.ok(SPARKS[kind].length >= 4, kind);
    assert.equal(new Set(SPARKS[kind]).size, SPARKS[kind].length, kind + " repeats a question");
    let i = -1; const seen = new Set<number>();
    for (let n = 0; n < SPARKS[kind].length * 2; n++) { i = nextSpark(kind, i); seen.add(i); }
    assert.equal(seen.size, SPARKS[kind].length);
  }
});

test("a question joins the writing once and leaves the creator's words alone", () => {
  const q = SPARKS.character[0];
  assert.equal(askInBody("", q), q + "\n");
  const once = askInBody("She fixes clocks.  \n", q);
  assert.equal(once, "She fixes clocks.\n\n" + q + "\n");
  assert.equal(askInBody(once, q), once);
});

test("a jotted line becomes a card in the creator's own words", () => {
  assert.deepEqual(splitCapture("Rin: a night courier who hates mornings", "character"), { title: "Rin", body: "a night courier who hates mornings" });
  assert.deepEqual(splitCapture("Rin, a night courier", "character"), { title: "Rin", body: "a night courier" });
  assert.deepEqual(splitCapture("The harbour - fog every night", "world"), { title: "The harbour", body: "fog every night" });
  assert.deepEqual(splitCapture("  Rin  ", "character"), { title: "Rin", body: "" });
  assert.deepEqual(splitCapture("A courier finds the road has been moved. Again.", "premise"), { title: "Premise", body: "A courier finds the road has been moved. Again." });
  // A scene keeps every word, colons and commas included, so it can be split into pictures later.
  const scene = splitCapture("Rin stops at the gate. “It was locked, wasn’t it?”", "scene");
  assert.equal(scene.body, "Rin stops at the gate. “It was locked, wasn’t it?”");
  assert.equal(scene.title, "Rin stops at the gate");
  // Hyphenated names are not split.
  assert.equal(splitCapture("Mary-Anne runs the night-market stall by the old bridge", "character").title, "Mary-Anne runs the night-market stall by");
});

test("the next step follows what the story already has", () => {
  const ids = (cards: Card[], links = [] as { id: string; fromId: string; toId: string; label: string }[], drawn: string[] = []) => nextSteps(cards, links, drawn).map(s => s.id);
  assert.deepEqual(ids([]), ["premise", "character"]);
  const rin = card("character", "Rin", "A night courier"), long = card("character", "Oda", "Runs the gatehouse and has kept its ledger honest for thirty years"), premise = card("premise", "Premise", "x");
  assert.deepEqual(ids([premise, rin]), ["deepen-Rin", "scene"]);
  const deepen = nextSteps([premise, rin], [], [])[0];
  assert.ok(deepen.do === "open" && deepen.ask === SPARKS.character[0]);
  const gate = card("scene", "The gate", "Rin stops.");
  assert.deepEqual(ids([premise, long, gate]), ["split-The gate", "world", "style"]);
  assert.deepEqual(ids([premise, long, { ...long, id: "b", title: "Bo" }, gate, card("world", "Harbour"), card("style", "Ink")], [], ["The gate"]), ["connect", "workshop"]);
  assert.deepEqual(ids([premise, long, { ...long, id: "b", title: "Bo" }], [{ id: "l", fromId: "Oda", toId: "b", label: "rivals" }]), ["scene"]);
});
