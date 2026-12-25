// The Herald's engine: merging of repeats, the limits that keep it from flooding the screen,
// how long cards stay, the log and what a save keeps of it.
import { describe, expect, it } from "vitest";

import { createHerald as makeHerald, type GameDay, type Herald, type HeraldMessage, type HeraldSubjects, type SubjectShows } from "./herald";
import { HERALD_TUNABLES, type HeraldTunables } from "./tunables";

/** The rules of places are tried with three cards and five chips; how many the game has is data. */
const PLACES = { maxCards: 3, maxChips: 5 };
const createHerald = (tunables: Partial<HeraldTunables> = {}, subjects?: HeraldSubjects): Herald => makeHerald({ ...PLACES, ...tunables }, subjects);

const day = (n = 1): GameDay => ({ year: 1, monthKey: "calendar.month.mudfoot", day: n });
const SECOND = 1000;

const arrived: HeraldMessage = { topic: "arrived", severity: "info", textKey: "herald.arrived", manyKey: "herald.arrived.many", place: { x: 4, y: 5, building: 9 } };
const left: HeraldMessage = { topic: "left.noWaterNoFood", severity: "warning", textKey: "herald.left.noWaterNoFood", manyKey: "herald.left.noWaterNoFood.many", adviceKey: "herald.advice.noWaterNoFood" };
/** The topics of the open cards and of the chips, in their order on the screen. */
const topics = (herald: Herald): { cards: string[]; chips: string[] } => {
  const sample = herald.sample();
  return { cards: sample.cards.map((card) => card.topic), chips: (sample.chips ?? []).map((chip) => chip.topic) };
};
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

  it("folds an info card after 6 s, a notice after 12 s and a warning after 20 s: none hangs open, and each is a chip after it", () => {
    const herald = createHerald();
    herald.post(arrived, 0, day());
    herald.post(notice("noRoad"), 0, day());
    herald.post(left, 0, day());
    herald.advance(HERALD_TUNABLES.infoSeconds * SECOND - 1);
    expect(topics(herald)).toEqual({ cards: ["arrived", "noRoad", "left.noWaterNoFood"], chips: [] });
    expect(herald.advance(HERALD_TUNABLES.infoSeconds * SECOND)).toBe(true);
    expect(topics(herald)).toEqual({ cards: ["noRoad", "left.noWaterNoFood"], chips: ["arrived"] });
    herald.advance(HERALD_TUNABLES.noticeSeconds * SECOND);
    expect(topics(herald)).toEqual({ cards: ["left.noWaterNoFood"], chips: ["arrived", "noRoad"] });
    herald.advance(HERALD_TUNABLES.warningSeconds * SECOND - 1);
    expect(topics(herald).cards).toEqual(["left.noWaterNoFood"]);
    expect(herald.advance(HERALD_TUNABLES.warningSeconds * SECOND)).toBe(true);
    expect(topics(herald)).toEqual({ cards: [], chips: ["arrived", "noRoad", "left.noWaterNoFood"] });
    // Shown open, each was before the player: nothing is unread.
    expect(herald.sample().unread).toBe(0);
  });

  it("a chip leaves the screen after its own time, the lighter the sooner; the chip of a state that lasts stays", () => {
    const herald = createHerald();
    herald.post(arrived, 0, day());
    herald.post(notice("noRoad"), 0, day());
    herald.post(left, 0, day());
    herald.post({ ...left, topic: "housesDry", standing: 2 }, 0, day());
    herald.advance(30 * SECOND);
    // The fourth waited for a place and was shown when the first card folded (at 6 s).
    expect(topics(herald)).toEqual({ cards: [], chips: ["arrived", "noRoad", "left.noWaterNoFood", "housesDry"] });
    herald.advance((HERALD_TUNABLES.infoSeconds + HERALD_TUNABLES.infoChipSeconds) * SECOND);
    expect(topics(herald).chips).toEqual(["noRoad", "left.noWaterNoFood", "housesDry"]);
    herald.advance((HERALD_TUNABLES.noticeSeconds + HERALD_TUNABLES.noticeChipSeconds) * SECOND);
    expect(topics(herald).chips).toEqual(["left.noWaterNoFood", "housesDry"]);
    herald.advance((HERALD_TUNABLES.warningSeconds + HERALD_TUNABLES.warningChipSeconds) * SECOND);
    expect(topics(herald).chips).toEqual(["housesDry"]);
    herald.advance(24 * 3600 * SECOND);
    expect(topics(herald).chips).toEqual(["housesDry"]);
    // The state is over: its chip goes.
    herald.recount([], 24 * 3600 * SECOND);
    expect(topics(herald)).toEqual({ cards: [], chips: [] });
    // Every one of them is still in the log, newest first.
    expect(herald.sample().log.map((line) => line.topic)).toEqual(["housesDry", "left.noWaterNoFood", "noRoad", "arrived"]);
  });

  it("a card about a building that burns stays open three times as long, and folds too", () => {
    const herald = createHerald();
    herald.post({ topic: "fire.burning", severity: "warning", textKey: "herald.fire.burning", standing: 1, pressing: true }, 0, day());
    herald.advance(HERALD_TUNABLES.pressingSeconds * SECOND - 1);
    expect(topics(herald)).toEqual({ cards: ["fire.burning"], chips: [] });
    herald.advance(HERALD_TUNABLES.pressingSeconds * SECOND);
    expect(topics(herald)).toEqual({ cards: [], chips: ["fire.burning"] });
  });

  it("the cross takes a card, and a chip, from the screen into the log", () => {
    const herald = createHerald();
    herald.post(left, 0, day());
    herald.post(notice("noRoad"), 0, day());
    herald.dismiss(herald.sample().cards[0]?.id ?? -1, SECOND);
    expect(topics(herald)).toEqual({ cards: ["noRoad"], chips: [] });
    herald.advance(HERALD_TUNABLES.noticeSeconds * SECOND);
    herald.dismiss(herald.sample().chips?.[0]?.id ?? -1, 13 * SECOND);
    expect(topics(herald)).toEqual({ cards: [], chips: [] });
    expect(herald.sample().log.map((line) => line.topic)).toEqual(["noRoad", "left.noWaterNoFood"]);
  });
});

describe("folding and opening by hand (D_hands_free_and_folding_notices)", () => {
  const warning = (topic: string): HeraldMessage => ({ topic, severity: "warning", textKey: "herald.storesEmpty" });

  it("folds one card or all of them, and opens a chip again as the newest card for the time of a read", () => {
    const herald = createHerald();
    for (const topic of ["a", "b", "c"]) herald.post(warning(topic), 0, day());
    const id = (topic: string): number => herald.sample().log.find((line) => line.topic === topic)?.id ?? -1;
    herald.fold(id("b"), SECOND);
    expect(topics(herald)).toEqual({ cards: ["a", "c"], chips: ["b"] });
    herald.fold("all", 2 * SECOND);
    expect(topics(herald)).toEqual({ cards: [], chips: ["b", "a", "c"] });
    herald.open(id("a"), 3 * SECOND);
    expect(topics(herald)).toEqual({ cards: ["a"], chips: ["b", "c"] });
    // Opened by the player it stays for the time of a read, not for a warning's 20 s; forgotten, it folds all the same.
    herald.advance((3 + HERALD_TUNABLES.readSeconds) * SECOND - 1);
    expect(topics(herald).cards).toEqual(["a"]);
    herald.advance((3 + HERALD_TUNABLES.readSeconds) * SECOND);
    expect(topics(herald)).toEqual({ cards: [], chips: ["b", "c", "a"] });
  });

  it("opens all: as many as there are places, the weightiest first; the others stay chips", () => {
    const herald = createHerald({ maxChips: 6 });
    herald.post(arrived, 0, day());
    herald.post(notice("noRoad"), 0, day());
    herald.post(warning("w1"), 0, day());
    herald.fold("all", SECOND);
    herald.post(warning("w2"), 2 * SECOND, day());
    herald.post({ ...warning("fire.burning"), standing: 1, pressing: true }, 2 * SECOND, day());
    herald.fold("all", 3 * SECOND);
    expect(topics(herald)).toEqual({ cards: [], chips: ["arrived", "noRoad", "w1", "w2", "fire.burning"] });
    herald.open("all", 4 * SECOND);
    expect(topics(herald)).toEqual({ cards: ["w1", "w2", "fire.burning"], chips: ["arrived", "noRoad"] });
    // With every place taken, opening all changes nothing; one chip opened by hand folds the oldest open card.
    herald.open("all", 5 * SECOND);
    expect(topics(herald).cards).toEqual(["w1", "w2", "fire.burning"]);
    herald.open(herald.sample().chips?.[0]?.id ?? -1, 6 * SECOND);
    expect(topics(herald)).toEqual({ cards: ["w2", "fire.burning", "arrived"], chips: ["noRoad", "w1"] });
  });

  it("a repeat that joins a chip leaves it folded and marks it; only the opened card is news no more", () => {
    const herald = createHerald();
    herald.post(left, 0, day(1));
    const id = herald.sample().cards[0]?.id ?? -1;
    const told = herald.sample().cards[0]?.news;
    herald.fold(id, SECOND);
    expect(herald.sample().chips?.[0]).toMatchObject({ id, count: 1, news: told });
    expect(herald.sample().chips?.[0]?.fresh).toBeUndefined();
    herald.post(left, 2 * SECOND, day(2));
    const chip = herald.sample().chips?.[0];
    expect(chip).toMatchObject({ id, count: 2, fresh: true });
    expect(chip?.news).not.toBe(told);
    expect(herald.sample().cards).toEqual([]);
    // Opening it is no news: the stamp the interface announces by stays as it was.
    herald.open(id, 3 * SECOND);
    expect(herald.sample().cards[0]).toMatchObject({ id, count: 2, news: chip?.news });
    expect(herald.sample().cards[0]?.fresh).toBeUndefined();
    // The repeat renewed the chip's time: it is counted from the repeat, not from the fold.
    herald.fold(id, 4 * SECOND);
    herald.post(left, 300 * SECOND, day(3));
    herald.advance((4 + HERALD_TUNABLES.warningChipSeconds) * SECOND);
    expect(topics(herald).chips).toEqual(["left.noWaterNoFood"]);
    herald.advance((300 + HERALD_TUNABLES.warningChipSeconds) * SECOND);
    expect(topics(herald).chips).toEqual([]);
  });

  it("news that cannot wait opens a chip that folded by itself, and leaves alone one the player folded", () => {
    const fire: HeraldMessage = { topic: "fire.burning", severity: "warning", textKey: "herald.fire.burning", standing: 1, pressing: true };
    const herald = createHerald();
    herald.post(fire, 0, day());
    herald.advance(HERALD_TUNABLES.pressingSeconds * SECOND);
    expect(topics(herald)).toEqual({ cards: [], chips: ["fire.burning"] });
    herald.post({ ...fire, standing: 2 }, 100 * SECOND, day());
    expect(topics(herald)).toEqual({ cards: ["fire.burning"], chips: [] });
    herald.fold("all", 101 * SECOND);
    herald.post({ ...fire, standing: 3 }, 102 * SECOND, day());
    expect(topics(herald)).toEqual({ cards: [], chips: ["fire.burning"] });
    expect(herald.sample().chips?.[0]).toMatchObject({ count: 3, fresh: true });
  });

  it("keeps at most five chips: one too many, and the oldest of the least weight leaves for the log", () => {
    const herald = createHerald();
    herald.post(arrived, 0, day());
    herald.post(notice("n1"), 0, day());
    herald.post(warning("w1"), 0, day());
    herald.fold("all", SECOND);
    herald.post(notice("n2"), 2 * SECOND, day());
    herald.post(warning("w2"), 2 * SECOND, day());
    herald.fold("all", 3 * SECOND);
    expect(topics(herald).chips).toEqual(["arrived", "n1", "w1", "n2", "w2"]);
    herald.post(warning("w3"), 4 * SECOND, day());
    herald.fold("all", 5 * SECOND);
    expect(topics(herald).chips).toEqual(["n1", "w1", "n2", "w2", "w3"]);
    herald.post(warning("w4"), 6 * SECOND, day());
    herald.fold("all", 7 * SECOND);
    expect(topics(herald).chips).toEqual(["w1", "n2", "w2", "w3", "w4"]);
    expect(herald.sample().log).toHaveLength(7);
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
    // They are in the log at once, as one line, and the Bell counts that line once: it has not been before the player.
    expect(herald.sample().log.map((line) => line.count)).toEqual([3, 1]);
    expect(herald.sample().unread).toBe(1);
    const restOver = (1 + HERALD_TUNABLES.warningCooldownSeconds) * SECOND;
    expect(herald.advance(restOver - 1)).toBe(false);
    expect(herald.advance(restOver)).toBe(true);
    expect(herald.sample().cards).toHaveLength(1);
    expect(herald.sample().cards[0]).toMatchObject({ topic: "left.noWaterNoFood", count: 3 });
    // Shown open, it is read.
    expect(herald.sample().unread).toBe(0);
  });

  it("never shows more than three cards; the rest wait for a free place", () => {
    const herald = createHerald();
    for (const topic of ["a", "b", "c", "d", "e"]) herald.post(notice(topic), 0, day());
    expect(herald.sample().cards.map((card) => card.topic)).toEqual(["a", "b", "c"]);
    expect(herald.sample().log).toHaveLength(5);
    herald.advance(HERALD_TUNABLES.noticeSeconds * SECOND);
    expect(topics(herald)).toEqual({ cards: ["d", "e"], chips: ["a", "b", "c"] });
  });

  it("gives a warning the place of the oldest card that is not a warning", () => {
    const herald = createHerald();
    for (const topic of ["a", "b", "c"]) herald.post(notice(topic), 0, day());
    herald.post(left, 1 * SECOND, day());
    // The notice that gave way is folded, not gone.
    expect(topics(herald)).toEqual({ cards: ["b", "c", "left.noWaterNoFood"], chips: ["a"] });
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
  it("the old way counted every repeat of a warning since the log was last opened: 67 in a town with three troubles", () => {
    // What the Bell said before: one for every message. Kept here as the number the new count is measured against.
    const herald = createHerald();
    let messages = 0;
    for (let n = 0; n < 67; n++) {
      herald.post(left, n * 30 * SECOND, day());
      messages += 1;
    }
    expect(messages).toBe(67);
    expect(herald.sample().unread).toBeLessThanOrEqual(1);
  });

  it("counts the warnings whose news the player has not had open: lines, not repeats", () => {
    const warning = (topic: string): HeraldMessage => ({ topic, severity: "warning", textKey: "herald.storesEmpty" });
    const herald = createHerald();
    // Shown open: read. A repeat while it is open: still read.
    herald.post(left, 0, day());
    herald.post(left, 1, day());
    herald.post(arrived, 2, day());
    expect(herald.sample().unread).toBe(0);
    // Folded, then joined by two repeats: one line is unread, not two.
    herald.fold("all", SECOND);
    herald.post(left, 2 * SECOND, day());
    herald.post(left, 3 * SECOND, day());
    expect(herald.sample().unread).toBe(1);
    // News and notices never count.
    herald.post(arrived, 4 * SECOND, day());
    expect(herald.sample().unread).toBe(1);
    // Opening the card reads it.
    herald.open(herald.sample().chips?.find((chip) => chip.topic === left.topic)?.id ?? -1, 5 * SECOND);
    expect(herald.sample().unread).toBe(0);
    // A warning that finds no place waits, unread, until it is shown.
    for (const topic of ["w1", "w2", "w3"]) herald.post(warning(topic), 6 * SECOND, day());
    expect(herald.sample().unread).toBe(1);
    herald.fold("all", 7 * SECOND);
    expect(herald.sample().unread).toBe(0);
    // Opening the log reads everything, and takes the marks off the chips.
    herald.post(warning("w1"), 8 * SECOND, day());
    herald.post(warning("w2"), 8 * SECOND, day());
    expect(herald.sample().unread).toBe(2);
    expect(herald.sample().chips?.filter((chip) => chip.fresh === true).map((chip) => chip.topic)).toEqual(["arrived", "w1", "w2"]);
    herald.markRead();
    expect(herald.sample().unread).toBe(0);
    expect(herald.sample().chips?.filter((chip) => chip.fresh === true)).toHaveLength(0);
  });

  it("stops counting a trouble that is over, and a warning whose line the log no longer holds", () => {
    const herald = createHerald({ logSize: 3 });
    const dry: HeraldMessage = { ...left, topic: "housesDry", standing: 2 };
    herald.post(dry, 0, day());
    herald.fold("all", SECOND);
    herald.post({ ...dry, standing: 3 }, 2 * SECOND, day());
    expect(herald.sample().unread).toBe(1);
    herald.recount([], 3 * SECOND);
    expect(herald.sample().unread).toBe(0);
    herald.post(left, 4 * SECOND, day());
    herald.fold("all", 5 * SECOND);
    herald.post(left, 6 * SECOND, day());
    expect(herald.sample().unread).toBe(1);
    herald.retract("left", 7 * SECOND);
    expect(herald.sample().unread).toBe(0);
  });

  it("keeps the last messages only, and never drops one that is still shown", () => {
    const herald = createHerald({ logSize: 5, logShown: 50 });
    // A state that lasts: its chip stays on the screen for as long as it does.
    herald.post({ ...left, topic: "kept", standing: 1 }, 0, day());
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

describe("what the voice says is written down (D_upright_one_line)", () => {
  const WORDS = "voice.m01.well.first";

  it("stands in the log with its day and opens nothing: no card, no chip, no count of the Bell", () => {
    const herald = createHerald();
    herald.note("m01.well.first", WORDS, day(4));
    const { cards, chips, log, unread } = herald.sample();
    expect([cards, chips, unread]).toEqual([[], [], 0]);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ topic: "voice.m01.well.first", textKey: WORDS, said: true, day: 4, count: 1, hasPlace: false });
    // Said again it is a line again: these are words, not a trouble that grows.
    herald.note("m01.well.first", WORDS, day(5));
    expect(herald.sample().log.map((line) => line.count)).toEqual([1, 1]);
  });

  it("takes no place from the town's messages in the page of the log, and comes back from a save through JSON", () => {
    const herald = createHerald({ logShown: 3 });
    for (let n = 1; n <= 4; n++) {
      herald.post(notice(`t${String(n)}`), n * SECOND, day(n));
      herald.note(`line${String(n)}`, WORDS, day(n));
    }
    const shown = ["voice.line4", "t4", "voice.line3", "t3", "voice.line2", "t2", "voice.line1"];
    expect(herald.sample().log.map((line) => line.topic)).toEqual(shown);
    const loaded = createHerald({ logShown: 3 });
    loaded.restore(JSON.parse(JSON.stringify(herald.snapshot())), 0);
    expect(loaded.sample().log.map((line) => [line.topic, line.said === true])).toEqual(shown.map((topic) => [topic, topic.startsWith("voice.")]));
  });

  it("never pushes a message that is still shown out of the log", () => {
    const herald = createHerald({ logSize: 3 });
    herald.post(left, 0, day());
    for (let n = 0; n < 5; n++) herald.note(`line${String(n)}`, WORDS, day());
    expect(herald.sample().log.map((line) => line.topic)).toEqual(["voice.line4", "voice.line3", "left.noWaterNoFood"]);
  });

  it("tells the interface which open card cannot wait, which the player opened, and which line of the log was not read", () => {
    const herald = createHerald();
    herald.post({ topic: "fire.burning", severity: "warning", textKey: "herald.fire.burning", pressing: true }, 0, day());
    herald.post(left, 0, day());
    herald.fold("all", SECOND);
    herald.open(herald.sample().chips?.find((chip) => chip.topic === left.topic)?.id ?? -1, 2 * SECOND);
    expect(herald.sample().cards.map((card) => [card.topic, card.pressing === true, card.asked === true])).toEqual([["left.noWaterNoFood", false, true]]);
    for (const topic of ["w1", "w2", "w3", "w4"]) herald.post({ ...left, topic }, 3 * SECOND, day());
    const waiting = herald.sample().log.filter((line) => line.unread === true).map((line) => line.topic);
    expect(waiting).toHaveLength(herald.sample().unread);
    expect(waiting).toContain("w4");
  });
});

describe("what a save keeps", () => {
  it("restores the log, the warnings that were on the screen, open or folded, and what was not read, through JSON", () => {
    const herald = createHerald();
    herald.post(arrived, 0, day(1));
    herald.post(left, 1 * SECOND, day(2));
    herald.post(left, 2 * SECOND, day(3));
    herald.post({ ...left, topic: "storesEmpty" }, 3 * SECOND, day(3));
    herald.fold(herald.sample().cards.find((card) => card.topic === "storesEmpty")?.id ?? -1, 4 * SECOND);
    herald.post({ ...left, topic: "storesEmpty" }, 5 * SECOND, day(3));
    expect(herald.sample().unread).toBe(1);
    const saved: unknown = JSON.parse(JSON.stringify(herald.snapshot()));
    // The stamp that tells news from a card opened again is not a thing of the save.
    expect(JSON.stringify(saved)).not.toContain("news");

    const next = createHerald();
    next.restore(saved, 500 * SECOND);
    const sample = next.sample();
    expect(sample.log.map((line) => [line.topic, line.count, line.day])).toEqual([["storesEmpty", 2, 3], ["left.noWaterNoFood", 2, 3], ["arrived", 1, 1]]);
    // The open warning is open again and the folded one is a chip; the info card of an earlier session is not there.
    expect(topics(next)).toEqual({ cards: ["left.noWaterNoFood"], chips: ["storesEmpty"] });
    expect(sample.unread).toBe(1);
    // The card that came back open folds after a warning's time, as a new one does.
    next.advance((500 + HERALD_TUNABLES.warningSeconds) * SECOND);
    expect(topics(next)).toEqual({ cards: [], chips: ["storesEmpty", "left.noWaterNoFood"] });
    // New messages get new ids.
    next.post(notice("noRoad"), 501 * SECOND, day(4));
    const ids = next.sample().log.map((line) => line.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keeps the sentence about a sign with its line, when the trouble is told again and in a save", () => {
    const herald = createHerald();
    herald.post({ ...left, noteKey: "herald.sign.noHands" }, 0, day(1));
    herald.post(left, 1 * SECOND, day(2));
    expect(herald.sample().cards[0]).toMatchObject({ count: 2, noteKey: "herald.sign.noHands" });
    const next = createHerald();
    next.restore(JSON.parse(JSON.stringify(herald.snapshot())), 0);
    expect(next.sample().log[0]?.noteKey).toBe("herald.sign.noHands");
    next.post(arrived, 0, day(3));
    expect(next.sample().log[0]).not.toHaveProperty("noteKey");
  });

  it("reads a save of before the folding: its warnings come back open, at most three, and its count of repeats is not taken over", () => {
    const line = (id: number, topic: string): Record<string, unknown> => ({
      id, topic, severity: "warning", textKey: "herald.storesEmpty", textParams: null, manyKey: null, adviceKey: null, adviceParams: null, place: null,
      count: 1, standing: false, year: 1, monthKey: "calendar.month.mudfoot", day: 1,
    });
    const old = { version: 1, nextId: 9, log: [line(1, "a"), line(2, "b"), line(3, "c"), line(4, "d")], shown: [1, 2, 3, 4], unread: 67 };
    const herald = createHerald();
    herald.restore(JSON.parse(JSON.stringify(old)), 0);
    expect(topics(herald)).toEqual({ cards: ["a", "b", "c"], chips: ["d"] });
    expect(herald.sample().unread).toBe(0);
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

  it("takes the place of the oldest warning that can wait when three warnings hold the places, and that one folds into a chip", () => {
    const herald = createHerald();
    for (const topic of ["storesEmpty", "housesDry", "fundsLow"]) herald.post(warning(topic), 0, day());
    // An ordinary fourth warning waits, as before.
    herald.post(warning("idle"), 0, day());
    expect(herald.sample().cards.map((card) => card.topic)).toEqual(["storesEmpty", "housesDry", "fundsLow"]);
    herald.post(fire, 1, day());
    // The warning that gave way is folded: its chip is on the screen, one press from open.
    expect(topics(herald)).toEqual({ cards: ["housesDry", "fundsLow", "fire.burning"], chips: ["storesEmpty"] });
    // The fire is out: the card goes, and the warning that waited takes the free place.
    herald.recount([{ topic: "fire.burning", count: 0 }], 2);
    herald.advance(3);
    expect(topics(herald)).toEqual({ cards: ["housesDry", "fundsLow", "idle"], chips: ["storesEmpty"] });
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
  it("says which open cards hold their place where not all have room: a fire, and what the player opened, for as long as it is open", () => {
    const holding = (herald: ReturnType<typeof createHerald>): string[] => herald.sample().cards.filter((card) => card.holds === true).map((card) => card.topic);
    const herald = createHerald();
    herald.post(warning("idle"), 0, day());
    herald.post(fire, 1, day());
    expect(holding(herald)).toEqual(["fire.burning"]);
    const idle = herald.sample().cards.find((card) => card.topic === "idle")?.id ?? -1;
    herald.fold(idle, 2);
    herald.open(idle, 3);
    expect(holding(herald)).toEqual(["fire.burning", "idle"]);
    herald.fold(idle, 4);
    herald.open("all", 5);
    expect(holding(herald)).toEqual(["fire.burning"]);
  });
});

describe("one card for a subject (D_hints_and_topics)", () => {
  let shows: SubjectShows = "card";
  const subjects: HeraldSubjects = { subjectOf: (topic) => topic.split(".")[0] ?? topic, shows: () => shows };
  const grouped = (tunables: Partial<HeraldTunables> = {}, as: SubjectShows = "card"): Herald => {
    shows = as;
    return createHerald(tunables, subjects);
  };
  const warning = (topic: string, more: Partial<HeraldMessage> = {}): HeraldMessage => ({ topic, severity: "warning", textKey: "herald.houseDry", ...more });
  /** The first line of each card or chip with the topics of the others behind it. */
  const shown = (herald: Herald, where: "cards" | "chips"): string[] =>
    (herald.sample()[where] ?? []).map((card) => [card.topic, ...(card.others ?? []).map((line) => line.topic)].join(" > "));

  it("puts the lines of a subject on one card, the weightiest first and then the newest", () => {
    const herald = grouped();
    herald.post(notice("care.worn"), 0, day());
    herald.post(warning("care.sick"), 1, day());
    herald.post(notice("care.health"), 2, day());
    herald.post(notice("purse.low"), 3, day());
    expect(shown(herald, "cards")).toEqual(["care.sick > care.health > care.worn", "purse.low"]);
    expect(herald.sample().cards.map((card) => card.subject)).toEqual(["care", "purse"]);
    expect(herald.sample().log).toHaveLength(4);
  });
  it("lets a new line join a chip in silence, marked as news; a warning it has not said yet opens it, the repeat of one does not", () => {
    const herald = grouped();
    herald.post(notice("care.worn"), 0, day());
    herald.advance(30 * SECOND);
    herald.post(notice("care.health"), 31 * SECOND, day());
    expect(shown(herald, "cards")).toEqual([]);
    expect(herald.sample().chips?.[0]).toMatchObject({ topic: "care.health", fresh: true });
    herald.post(warning("care.sick"), 32 * SECOND, day());
    expect(shown(herald, "cards")).toEqual(["care.sick > care.health > care.worn"]);
    herald.advance(80 * SECOND);
    herald.post(warning("care.sick"), 81 * SECOND, day());
    expect(shown(herald, "cards")).toEqual([]);
    expect(herald.sample().unread).toBe(1);
    herald.post(warning("care.fell"), 82 * SECOND, day());
    expect(shown(herald, "cards")).toEqual(["care.fell > care.sick > care.health > care.worn"]);
  });
  it("does not open for a second warning of a subject that is no danger", () => {
    const herald = createHerald({}, { ...subjects, danger: () => false });
    shows = "card";
    herald.post(warning("crown.slipping"), 0, day());
    herald.advance(30 * SECOND);
    herald.post(warning("crown.loose"), 31 * SECOND, day());
    expect(shown(herald, "cards")).toEqual([]);
    expect(herald.sample()).toMatchObject({ unread: 1, chips: [{ topic: "crown.loose", fresh: true }] });
  });
  it("leaves what the player folded a chip, but for something heavier than all that was folded", () => {
    const herald = grouped();
    herald.post(notice("fire.risk"), 0, day());
    herald.fold("all", 1);
    herald.post(notice("fire.post"), 2, day());
    expect(shown(herald, "chips")).toEqual(["fire.post > fire.risk"]);
    herald.post(warning("fire.burning", { pressing: true, standing: 1 }), 3, day());
    expect(shown(herald, "cards")).toEqual(["fire.burning > fire.post > fire.risk"]);
    herald.fold("all", 4);
    herald.post(warning("fire.burning", { pressing: true, standing: 2 }), 5, day());
    expect(shown(herald, "cards")).toEqual([]);
    expect(herald.sample().unread).toBe(1);
  });
  it("takes a line away when its state is over, and the card with the last of them", () => {
    const herald = grouped();
    herald.post(warning("care.sick", { standing: 2 }), 0, day());
    herald.post(notice("care.health"), 1, day());
    herald.recount([], 2);
    expect(shown(herald, "cards")).toEqual(["care.health"]);
    herald.retract("care.health", 3);
    expect(shown(herald, "cards")).toEqual([]);
  });
  it("lets each line of a chip go after its own time; a state that lasts stays", () => {
    const herald = grouped();
    herald.post(notice("care.health"), 0, day());
    herald.post({ ...notice("care.sick"), standing: 1 }, 0, day());
    herald.post({ ...arrived, topic: "care.well" }, 0, day());
    herald.advance(30 * SECOND);
    expect(shown(herald, "chips")[0]).toContain("care.well");
    herald.advance((30 + HERALD_TUNABLES.infoChipSeconds) * SECOND);
    expect(shown(herald, "chips")[0]).not.toContain("care.well");
    expect(shown(herald, "chips")[0]).toContain("care.sick");
  });
  it("brings a notice whose state was over a moment ago back as a chip, and a warning as a card", () => {
    const herald = grouped({ returnSeconds: 60 });
    const idle = { ...notice("hands.none"), standing: 1 };
    const dry = warning("water.dry", { standing: 1 });
    for (const message of [idle, dry]) herald.post(message, 0, day());
    herald.recount([], 5 * SECOND);
    for (const message of [idle, dry]) herald.post(message, 10 * SECOND, day());
    expect(shown(herald, "cards")).toEqual(["water.dry"]);
    expect(herald.sample().chips).toMatchObject([{ topic: "hands.none", fresh: true }]);
    herald.recount([], 20 * SECOND);
    herald.post(idle, 90 * SECOND, day());
    expect(shown(herald, "cards")).toEqual(["hands.none"]);
  });
  it("folds, opens and puts away a card by any of its lines", () => {
    const herald = grouped();
    herald.post(warning("care.sick"), 0, day());
    herald.post(notice("care.worn"), 1, day());
    const behind = herald.sample().cards[0]?.others?.[0]?.id ?? -1;
    herald.fold(behind, 2);
    expect(shown(herald, "chips")).toHaveLength(1);
    herald.open(behind, 3);
    expect(shown(herald, "cards")).toHaveLength(1);
    herald.dismiss(behind, 4);
    expect([...shown(herald, "cards"), ...shown(herald, "chips")]).toEqual([]);
  });
  it("lets a subject rest after its card was put away, but not from something heavier", () => {
    const herald = grouped();
    herald.post(notice("care.worn"), 0, day());
    herald.dismiss(herald.sample().cards[0]?.id ?? -1, 1);
    herald.post(notice("care.health"), 2, day());
    expect(shown(herald, "cards")).toEqual([]);
    herald.post(warning("care.sick"), 3, day());
    expect(shown(herald, "cards")).toEqual(["care.sick > care.health"]);
  });
  it("shows the weightiest of what waits first, and leaves a happening that waited too long to the log", () => {
    const herald = grouped({ maxCards: 1, waitSeconds: 30 });
    herald.post(warning("a.x"), 0, day());
    herald.post({ ...arrived, topic: "b.x" }, 1, day());
    herald.post(notice("c.x"), 2, day());
    herald.advance(20 * SECOND);
    expect(shown(herald, "cards")).toEqual(["c.x"]);
    herald.advance(40 * SECOND);
    expect(shown(herald, "cards")).toEqual([]);
    expect(herald.sample().log.map((line) => line.topic)).toContain("b.x");
  });
  it("only logs a subject the player set so: repeats of a month are one line, and a warning is still counted", () => {
    const herald = grouped({}, "log");
    herald.post({ ...arrived, topic: "daily.arrived" }, 0, day(1));
    herald.post({ ...arrived, topic: "daily.arrived" }, 1, day(2));
    expect(herald.sample()).toMatchObject({ cards: [], chips: [], unread: 0, log: [{ count: 2, quiet: true }] });
    herald.post(warning("purse.debt"), 2, day());
    expect(herald.sample()).toMatchObject({ cards: [], chips: [], unread: 1 });
  });
  it("never silences a danger: quiet, it stands as a chip that does not open by itself, and the Bell counts it", () => {
    const herald = grouped({}, "chip");
    herald.post(warning("fire.risk", { standing: 1 }), 0, day());
    herald.post(warning("fire.burning", { pressing: true, standing: 1 }), 1, day());
    expect(shown(herald, "cards")).toEqual([]);
    expect(shown(herald, "chips")).toEqual(["fire.burning > fire.risk"]);
    expect(herald.sample().unread).toBe(2);
    herald.recount([{ topic: "fire.burning", count: 1 }], 1000 * SECOND);
    expect(shown(herald, "chips")).toEqual(["fire.burning"]);
  });
  it("follows a change of the setting at once", () => {
    const herald = grouped();
    herald.post(warning("fire.risk"), 0, day());
    shows = "chip";
    herald.settle(1);
    expect(shown(herald, "chips")).toEqual(["fire.risk"]);
    shows = "log";
    herald.settle(2);
    expect(shown(herald, "chips")).toEqual([]);
  });
  it("brings the warnings of one subject back from a save on one card", () => {
    const herald = grouped();
    herald.post(warning("care.sick"), 0, day());
    herald.post(warning("care.fell"), 1, day());
    const next = grouped();
    next.restore(JSON.parse(JSON.stringify(herald.snapshot())), 0);
    expect(shown(next, "cards")).toEqual(["care.fell > care.sick"]);
  });
});
