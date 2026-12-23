import assert from "node:assert/strict";
import test from "node:test";
import { asks, buildPlan, newPlan, nextQuestion, planProgress } from "../src/domain/planning.ts";

test("a vague idea is asked everything, a detailed one only what it leaves open", () => {
  assert.deepEqual(asks("A girl and a radio."), ["hero", "want", "world", "trouble", "look", "opening"]);
  const some = asks("A girl named Mina wants to find her brother on an island, but the ferry never comes.");
  assert.deepEqual(some, ["look", "opening"]);
  const long = Array.from({ length: 70 }, () => "word").join(" ");
  assert.deepEqual(asks(long), ["look", "opening"]);
});

test("questions come one at a time and skips count as dealt with", () => {
  const plan = newPlan("A girl and a radio.");
  assert.equal(nextQuestion(plan)!.key, "hero");
  plan.answers.hero = "Quiet"; plan.skipped.push("want");
  assert.equal(nextQuestion(plan)!.key, "world");
  assert.deepEqual(planProgress(plan), { total: 6, done: 2 });
});

test("the board is built only from the idea and the answers", () => {
  const plan = newPlan("A girl and a radio.");
  assert.deepEqual(buildPlan(plan).cards.map(c => c.kind), ["premise"]);
  Object.assign(plan.answers, { hero: "Quiet", want: "To be heard", opening: "A storm", world: "An island" });
  const built = buildPlan(plan);
  assert.deepEqual(built.cards.map(c => c.key), ["premise", "hero", "opening", "world"]);
  assert.equal(built.cards[1].body, "Quiet\nWants: To be heard");
  assert.deepEqual(built.links.map(l => l[2]), ["opens here", "set here"]);
  assert.equal(built.zones[0].label, "Chapter 1");
});
