import { describe, expect, it } from "vitest";

import { compileHints, loadHints, rawHints } from "./hints";
import { compileMessages, loadMessages, rawMessages } from "./messages";
import { textCatalogues } from "./index";

const raw = rawMessages as Record<string, unknown> & { readonly subjects: readonly Record<string, unknown>[] };
const withSubject = (patch: Record<string, unknown>): unknown => ({ ...raw, subjects: [{ ...raw.subjects[0], ...patch }, ...raw.subjects.slice(1)] });

describe("the subjects of the Herald's messages", () => {
  it("take a topic with everything under it, the longest entry first, and any other into the rest", () => {
    const { subjectOf } = loadMessages();
    expect(["care.sick", "care.worn", "council.step.2", "council.question.asked", "left.sick", "left.fell.need.food", "harvest", "harvest.first", "sign:fireRisk", "sign:noRoad"].map((topic) => subjectOf(topic).id))
      .toEqual(["health", "buildings", "purse", "council", "health", "leaving", "daily", "fields", "fire", "buildings"]);
    // "stored" covers itself and "stored.first", and not a longer word.
    expect(subjectOf("storedElsewhere").id).toBe("council");
    expect(subjectOf("something.nobody.listed").id).toBe("council");
  });
  it("have a name in both languages, and what a town can be lost by is a danger and comes as a card", () => {
    const { subjects } = loadMessages();
    for (const { id } of subjects) for (const catalogue of Object.values(textCatalogues)) expect(catalogue[`herald.subject.${id}`], id).toBeTruthy();
    expect(subjects.filter((subject) => subject.danger).map(({ id, shows }) => [id, shows])).toEqual([["fire", "card"], ["food", "card"], ["health", "card"], ["leaving", "card"]]);
  });
  it("refuse a missing note, a topic listed twice, a danger that starts silent, and a rest that is no subject", () => {
    expect(() => compileMessages({ ...raw, _note: "" })).toThrow("note");
    expect(() => compileMessages({ ...raw, more: 1 })).toThrow("more");
    expect(() => compileMessages(withSubject({ topics: ["fire", "care"] }))).toThrow("already");
    expect(() => compileMessages(withSubject({ topics: ["fire burns"] }))).toThrow("topic");
    expect(() => compileMessages(withSubject({ shows: "log" }))).toThrow("danger");
    expect(() => compileMessages(withSubject({ id: "food" }))).toThrow("once");
    expect(() => compileMessages({ ...raw, rest: "weather" })).toThrow("subject");
  });
  it("refuse a card without a time, and one of what a town can be lost by that goes sooner than another", () => {
    const { cardSeconds, pressingSeconds } = loadMessages();
    expect(pressingSeconds).toBeGreaterThan(cardSeconds);
    expect(() => compileMessages({ ...raw, cardSeconds: 0 })).toThrow("cardSeconds");
    expect(() => compileMessages({ ...raw, pressingSeconds: cardSeconds - 1 })).toThrow("pressingSeconds");
  });
});

describe("the hints", () => {
  const hints = rawHints as Record<string, unknown>;
  it("have every card once and words in both languages", () => {
    for (const id of loadHints().order) for (const catalogue of Object.values(textCatalogues)) expect(catalogue[`hint.${id}`], id).toBeTruthy();
    expect(() => compileHints({ ...hints, order: ["turn", "turn", "layers", "sheet", "press"] })).toThrow("once");
    expect(() => compileHints({ ...hints, order: ["turn", "wave"] })).toThrow("order[1]");
  });
  it("refuse a meaning that comes before the name, and a hint that is had only after it went", () => {
    expect(() => compileHints({ ...hints, tipMoreMs: 300 })).toThrow("name");
    expect(() => compileHints({ ...hints, seenSeconds: 25 })).toThrow("showSeconds");
  });
});
