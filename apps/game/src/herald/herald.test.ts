// The Herald's engine: merging of repeats, the limits that keep it from flooding the screen,
// how long cards stay, the log and what a save keeps of it.
import { describe, expect, it } from "vitest";

import { createHerald, type GameDay, type HeraldMessage } from "./herald";
import { HERALD_TUNABLES } from "./tunables";

const day = (n = 1): GameDay => ({ year: 1, monthKey: "calendar.month.mudfoot", day: n });
const SECOND = 1000;

const arrived: HeraldMessage = { topic: "arrived", severity: "info", textKey: "herald.arrived", manyKey: "herald.arrived.many", place: { x: 4, y: 5, building: 9 } };
const left: HeraldMessage = { topic: "left.noWaterNoFood", severity: "warning", textKey: "herald.left.noWaterNoFood", manyKey: "herald.left.noWaterNoFood.many", adviceKey: "herald.advice.noWaterNoFood" };
const notice = (topic: string): HeraldMessage => ({ topic, severity: "notice", textKey: "herald.noRoad", textParams: { building: { key: "building.granary.name" } } });

describe("Herald cards", () => {
  it("shows a message as a card and writes it to the log", () => {
    const herald = createHerald();
    herald.post(arrived, 0, day(3));
    const { cards, log, unread } = herald.sample();
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ topic: "arrived", severity: "info", textKey: "herald.arrived", count: 1, hasPlace: true, year: 1, day: 3, monthKey: "calendar.month.mudfoot" });
    expect(log.map((line) => line.id)).toEqual([cards[0]?.id]);
    expect(unread).toBe(0);
    expect(herald.placeOf(cards[0]?.id ?? -1)).toEqual({ x: 4, y: 5, building: 9 });
  });

  it("takes an info card away after 6 s, a notice after 12 s, and keeps a warning until it is dismissed (PRD 9.4)", () => {
    const herald = createHerald();
    herald.post(arrived, 0, day());
    herald.post(notice("noRoad"), 0, day());
    herald.post(left, 0, day());
    herald.advance(HERALD_TUNABLES.infoSeconds * SECOND - 1);
    expect(herald.sample().cards.map((card) => card.topic)).toEqual(["arrived", "noRoad", "left.noWaterNoFood"]);
    expect(herald.advance(HERALD_TUNABLES.infoSeconds * SECOND)).toBe(true);
    expect(herald.sample().cards.map((card) => card.topic)).toEqual(["noRoad", "left.noWaterNoFood"]);
    herald.advance(HERALD_TUNABLES.noticeSeconds * SECOND);
    expect(herald.sample().cards.map((card) => card.topic)).toEqual(["left.noWaterNoFood"]);
    herald.advance(3600 * SECOND);
    const warning = herald.sample().cards[0];
    expect(warning?.topic).toBe("left.noWaterNoFood");
    herald.dismiss(warning?.id ?? -1, 3600 * SECOND);
    expect(herald.sample().cards).toEqual([]);
    // Every one of them is still in the log, newest first.
    expect(herald.sample().log.map((line) => line.topic)).toEqual(["left.noWaterNoFood", "noRoad", "arrived"]);
  });
});

describe("merging of repeats (FR-UI-13)", () => {
  it("merges a repeat into the card that is shown: one card, one log line, a count", () => {
    const herald = createHerald();
    herald.post(arrived, 0, day(1));
    herald.post({ ...arrived, place: { x: 7, y: 7, building: 12 } }, 2 * SECOND, day(2));
    herald.post(arrived, 3 * SECOND, day(3));
    const { cards, log } = herald.sample();
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ count: 3, manyKey: "herald.arrived.many", day: 3 });
    expect(log).toHaveLength(1);
    // "Show me" leads to the newest place that was given.
    expect(herald.placeOf(cards[0]?.id ?? -1)).toEqual({ x: 4, y: 5, building: 9 });
  });

  it("does not merge different topics", () => {
    const herald = createHerald();
    herald.post(notice("noRoad"), 0, day());
    herald.post(notice("noWorkers"), 0, day());
    expect(herald.sample().cards.map((card) => card.count)).toEqual([1, 1]);
  });

  it("lets a card that keeps merging stay longer, but never past the longest time", () => {
    const herald = createHerald();
    // A family a second, as at 4x.
    for (let second = 0; second <= 60; second++) herald.post(arrived, second * SECOND, day());
    const lines = herald.sample().log;
    // In a minute of arrivals the player saw two cards, not sixty-one.
    expect(lines.length).toBeLessThanOrEqual(2);
    expect(lines.reduce((sum, line) => sum + line.count, 0)).toBe(61);
  });
});

describe("limits", () => {
  it("lets a topic rest after its card went, and then shows what came meanwhile as one card", () => {
    const herald = createHerald();
    herald.post(left, 0, day(1));
    const first = herald.sample().cards[0]?.id ?? -1;
    herald.dismiss(first, 1 * SECOND);
    // Three more families leave while the topic rests: no card.
    herald.post(left, 2 * SECOND, day(2));
    herald.post(left, 3 * SECOND, day(2));
    herald.post(left, 4 * SECOND, day(3));
    expect(herald.sample().cards).toEqual([]);
    // They are in the log at once, as one line.
    expect(herald.sample().log.map((line) => line.count)).toEqual([3, 1]);
    expect(herald.sample().unread).toBe(4);
    const restOver = (1 + HERALD_TUNABLES.warningCooldownSeconds) * SECOND;
    expect(herald.advance(restOver - 1)).toBe(false);
    expect(herald.advance(restOver)).toBe(true);
    expect(herald.sample().cards).toHaveLength(1);
    expect(herald.sample().cards[0]).toMatchObject({ topic: "left.noWaterNoFood", count: 3 });
  });

  it("never shows more than three cards; the rest wait for a free place", () => {
    const herald = createHerald();
    for (const topic of ["a", "b", "c", "d", "e"]) herald.post(notice(topic), 0, day());
    expect(herald.sample().cards.map((card) => card.topic)).toEqual(["a", "b", "c"]);
    expect(herald.sample().log).toHaveLength(5);
    herald.advance(HERALD_TUNABLES.noticeSeconds * SECOND);
    expect(herald.sample().cards.map((card) => card.topic)).toEqual(["d", "e"]);
  });

  it("gives a warning the place of the oldest card that is not a warning", () => {
    const herald = createHerald();
    for (const topic of ["a", "b", "c"]) herald.post(notice(topic), 0, day());
    herald.post(left, 1 * SECOND, day());
    expect(herald.sample().cards.map((card) => card.topic)).toEqual(["b", "c", "left.noWaterNoFood"]);
  });

  it("makes a warning wait when three warnings are already shown", () => {
    const herald = createHerald();
    for (const topic of ["w1", "w2", "w3", "w4"]) herald.post({ ...left, topic }, 0, day());
    expect(herald.sample().cards.map((card) => card.topic)).toEqual(["w1", "w2", "w3"]);
    herald.dismiss(herald.sample().cards[0]?.id ?? -1, 5 * SECOND);
    expect(herald.sample().cards.map((card) => card.topic)).toEqual(["w2", "w3", "w4"]);
  });
});

describe("a trouble that is over", () => {
  it("takes its card from the screen, keeps the line in the log, and lets the trouble be told at once if it returns", () => {
    const herald = createHerald();
    const dry: HeraldMessage = { topic: "houseDry", severity: "warning", textKey: "herald.houseDry" };
    herald.post(dry, 0, day());
    herald.post({ ...dry, topic: "houseFalling.need.water" }, 0, day());
    herald.post(left, 0, day());
    expect(herald.retract("houseDry", 1 * SECOND)).toBe(true);
    expect(herald.sample().cards.map((card) => card.topic)).toEqual(["houseFalling.need.water", "left.noWaterNoFood"]);
    // A topic covers its sub-topics.
    expect(herald.retract("houseFalling", 1 * SECOND)).toBe(true);
    expect(herald.retract("houseFalling", 1 * SECOND)).toBe(false);
    expect(herald.sample().cards.map((card) => card.topic)).toEqual(["left.noWaterNoFood"]);
    expect(herald.sample().log).toHaveLength(3);
    herald.post(dry, 2 * SECOND, day(2));
    expect(herald.sample().cards.map((card) => card.topic)).toEqual(["left.noWaterNoFood", "houseDry"]);
  });
});

describe("the log (FR-UI-15)", () => {
  it("counts the warnings that came since it was last read", () => {
    const herald = createHerald();
    herald.post(left, 0, day());
    herald.post(left, 1, day());
    herald.post(arrived, 2, day());
    expect(herald.sample().unread).toBe(2);
    herald.markRead();
    expect(herald.sample().unread).toBe(0);
  });

  it("keeps the last messages only, and never drops one that is still shown", () => {
    const herald = createHerald({ logSize: 5, logShown: 50 });
    herald.post({ ...left, topic: "kept" }, 0, day());
    for (let n = 0; n < 12; n++) {
      herald.post(notice(`n${String(n)}`), n * 60 * SECOND, day());
    }
    const topics = herald.sample().log.map((line) => line.topic);
    expect(topics).toHaveLength(5);
    expect(topics).toContain("kept");
    expect(topics[0]).toBe("n11");
  });

  it("hands the interface the newest lines first, a page of them", () => {
    const herald = createHerald({ logShown: 3 });
    for (let n = 0; n < 6; n++) herald.post(notice(`n${String(n)}`), n * 60 * SECOND, day(n + 1));
    expect(herald.sample().log.map((line) => line.topic)).toEqual(["n5", "n4", "n3"]);
  });
});

describe("what a save keeps", () => {
  it("restores the log, the warnings that were shown and the count, through JSON", () => {
    const herald = createHerald();
    herald.post(arrived, 0, day(1));
    herald.post(left, 1 * SECOND, day(2));
    herald.post(left, 2 * SECOND, day(3));
    const saved: unknown = JSON.parse(JSON.stringify(herald.snapshot()));

    const next = createHerald();
    next.restore(saved, 500 * SECOND);
    const sample = next.sample();
    expect(sample.log.map((line) => [line.topic, line.count, line.day])).toEqual([["left.noWaterNoFood", 2, 3], ["arrived", 1, 1]]);
    // The warning is on screen again; the info card of an earlier session is not.
    expect(sample.cards.map((card) => card.topic)).toEqual(["left.noWaterNoFood"]);
    expect(sample.unread).toBe(2);
    // New messages get new ids.
    next.post(notice("noRoad"), 501 * SECOND, day(4));
    const ids = next.sample().log.map((line) => line.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("ignores what is not a snapshot", () => {
    const herald = createHerald();
    herald.post(arrived, 0, day());
    for (const junk of [null, 7, "log", {}, { version: 2, log: [] }, { version: 1, log: [{ id: "x" }] }, { version: 1, log: [{ id: 1, topic: "t", severity: "loud", textKey: "k", count: 1, year: 1, day: 1, monthKey: "m", manyKey: null, adviceKey: null }] }]) {
      herald.restore(junk, 0);
      expect(herald.sample().log).toHaveLength(1);
    }
  });
});

describe("lines about a state that lasts (first-time player D-3, breaker D-5)", () => {
  const dry = (standing: number, building: number): HeraldMessage => ({
    topic: "houseDry", severity: "warning", textKey: "herald.houseDry", manyKey: "herald.houseDry.many", standing, place: { x: building, y: 1, building },
  });

  it("the old way added up every house that was ever dry: three messages about two houses read 3", () => {
    const herald = createHerald();
    const happening: HeraldMessage = { topic: "houseDry", severity: "warning", textKey: "herald.houseDry", manyKey: "herald.houseDry.many" };
    for (let i = 0; i < 3; i++) herald.post(happening, i, day());
    expect(herald.sample().cards[0]?.count).toBe(3);
  });

  it("a standing message sets the count to what stands now, however many messages came", () => {
    const herald = createHerald();
    herald.post(dry(1, 11), 0, day());
    herald.post(dry(2, 12), 10, day());
    // The first house got water and lost it again: a third message about the same two houses.
    herald.post(dry(2, 11), 20, day());
    const card = herald.sample().cards[0];
    expect(herald.sample().cards).toHaveLength(1);
    expect(card).toMatchObject({ topic: "houseDry", count: 2, standing: true });
  });

  it("recount keeps the count true while the card is shown, moves 'show me' to a house that is still in that state, and takes the card away at none", () => {
    const herald = createHerald();
    herald.post(dry(3, 13), 0, day());
    const id = herald.sample().cards[0]?.id ?? -1;
    expect(herald.recount([{ topic: "houseDry", count: 3 }], 100)).toBe(false);
    expect(herald.recount([{ topic: "houseDry", count: 1, place: { x: 7, y: 7, building: 12 } }], 200)).toBe(true);
    expect(herald.sample().cards[0]).toMatchObject({ id, count: 1 });
    expect(herald.placeOf(id)).toEqual({ x: 7, y: 7, building: 12 });
    // Nothing is in that state any more: the card goes, the line stays in the log.
    expect(herald.recount([], 300)).toBe(true);
    expect(herald.sample().cards).toEqual([]);
    expect(herald.sample().log.map((line) => line.topic)).toEqual(["houseDry"]);
    // And the trouble that comes back is told at once: the topic does not rest.
    herald.post(dry(1, 11), 400, day());
    expect(herald.sample().cards.map((card) => [card.topic, card.count])).toEqual([["houseDry", 1]]);
  });

  it("recount leaves lines about happenings alone, and reaches a line that waits", () => {
    const herald = createHerald({ maxCards: 1 });
    herald.post(left, 0, day());
    herald.post(left, 1, day());
    herald.post(dry(4, 11), 2, day());
    expect(herald.sample().cards.map((card) => [card.topic, card.count])).toEqual([["left.noWaterNoFood", 2]]);
    expect(herald.recount([{ topic: "houseDry", count: 2 }], 3)).toBe(true);
    expect(herald.sample().cards.map((card) => [card.topic, card.count])).toEqual([["left.noWaterNoFood", 2]]);
    herald.dismiss(herald.sample().cards[0]?.id ?? -1, 4);
    expect(herald.sample().cards.map((card) => [card.topic, card.count])).toEqual([["houseDry", 2]]);
  });

  it("a save keeps which lines are about a state, so that a loaded card can be counted again", () => {
    const herald = createHerald();
    herald.post(dry(5, 11), 0, day());
    const again = createHerald();
    again.restore(JSON.parse(JSON.stringify(herald.snapshot())), 0);
    expect(again.sample().cards[0]).toMatchObject({ count: 5, standing: true });
    again.recount([{ topic: "houseDry", count: 2 }], 1);
    expect(again.sample().cards[0]?.count).toBe(2);
  });
});

describe("the log counts what happened in a month (browser round 1, efficiency player D-6)", () => {
  const month = (monthKey: string, n: number, year = 1): GameDay => ({ year, monthKey, day: n });
  const warning = (topic: string): HeraldMessage => ({ topic, severity: "warning", textKey: "herald.houseDry" });

  it("a line that waits for a place does not go on adding up the arrivals of later months", () => {
    const herald = createHerald();
    // Three warnings hold every place, so no card about arrivals can be shown.
    for (const topic of ["a", "b", "c"]) herald.post(warning(topic), 0, month("calendar.month.sprout", 1));
    for (let n = 1; n <= 3; n++) herald.post(arrived, n * SECOND, month("calendar.month.sprout", n));
    for (let n = 1; n <= 2; n++) herald.post(arrived, (10 + n) * SECOND, month("calendar.month.stalk", n));
    herald.post(arrived, 20 * SECOND, month("calendar.month.sprout", 5, 2));
    const lines = herald.sample().log.filter((line) => line.topic === "arrived").map((line) => [line.year, line.monthKey, line.count]);
    expect(lines).toEqual([[2, "calendar.month.sprout", 1], [1, "calendar.month.stalk", 2], [1, "calendar.month.sprout", 3]]);
  });

  it("a card that is shown takes the repeats of its own month only; the next month starts a new line", () => {
    const herald = createHerald();
    herald.post(arrived, 0, month("calendar.month.sprout", 23));
    herald.post(arrived, SECOND, month("calendar.month.sprout", 24));
    herald.post(arrived, 2 * SECOND, month("calendar.month.stalk", 1));
    const lines = herald.sample().log.filter((line) => line.topic === "arrived").map((line) => [line.monthKey, line.count]);
    expect(lines).toEqual([["calendar.month.stalk", 1], ["calendar.month.sprout", 2]]);
    // Never two cards of one topic at once.
    expect(herald.sample().cards.filter((card) => card.topic === "arrived").length).toBeLessThanOrEqual(1);
  });

  it("a line about a state that lasts is one line across months: its count is a count of now", () => {
    const herald = createHerald();
    herald.post({ ...warning("houseDry"), standing: 2 }, 0, month("calendar.month.sprout", 1));
    herald.post({ ...warning("houseDry"), standing: 3 }, SECOND, month("calendar.month.stalk", 1));
    expect(herald.sample().log.map((line) => [line.topic, line.count])).toEqual([["houseDry", 3]]);
  });
});

describe("a warning that cannot wait (browser round 1, efficiency player D-1)", () => {
  const warning = (topic: string): HeraldMessage => ({ topic, severity: "warning", textKey: "herald.storesEmpty" });
  const fire: HeraldMessage = { topic: "fire.burning", severity: "warning", textKey: "herald.fire.burning", standing: 1, pressing: true };

  it("takes the place of the oldest warning that can wait when three warnings hold the places, and that one comes back when the fire is out", () => {
    const herald = createHerald();
    for (const topic of ["storesEmpty", "housesDry", "fundsLow"]) herald.post(warning(topic), 0, day());
    // An ordinary fourth warning waits, as before.
    herald.post(warning("idle"), 0, day());
    expect(herald.sample().cards.map((card) => card.topic)).toEqual(["storesEmpty", "housesDry", "fundsLow"]);
    herald.post(fire, 1, day());
    expect(herald.sample().cards.map((card) => card.topic)).toEqual(["housesDry", "fundsLow", "fire.burning"]);
    // The fire is out: the card goes, and the warning that gave way is shown again, ahead of the one that waited longer behind it.
    herald.recount([{ topic: "fire.burning", count: 0 }], 2);
    herald.advance(3);
    expect(herald.sample().cards.map((card) => card.topic)).toEqual(["housesDry", "fundsLow", "storesEmpty"]);
    // Nothing was lost from the log (newest first).
    expect(herald.sample().log.map((line) => line.topic)).toEqual(["fire.burning", "idle", "fundsLow", "housesDry", "storesEmpty"]);
  });

  it("does not push aside another warning that cannot wait, nor anything while a place is free", () => {
    const herald = createHerald();
    herald.post(warning("storesEmpty"), 0, day());
    herald.post(fire, 0, day());
    expect(herald.sample().cards.map((card) => card.topic)).toEqual(["storesEmpty", "fire.burning"]);
    const three = createHerald();
    for (const topic of ["a", "b", "c"]) three.post({ ...fire, topic }, 0, day());
    three.post(fire, 0, day());
    expect(three.sample().cards.map((card) => card.topic)).toEqual(["a", "b", "c"]);
  });
});
