// The Herald's engine (D_messages_into_the_bell): one card at a time that goes into the bell by itself, what
// holds it, what comes first, what rests, what the bell counts and marks, the log and what a save keeps of it.
import { describe, expect, it } from "vitest";

import { createHerald, type GameDay, type Herald, type HeraldMessage, type HeraldSubjects, type StandingState, type SubjectShows } from "./herald";
import { HERALD_TUNABLES } from "./tunables";

const day = (n = 1, monthKey = "calendar.month.mudfoot"): GameDay => ({ year: 1, monthKey, day: n });
const SECOND = 1000;
const { cardSeconds, pressingSeconds, restSeconds, returnSeconds, waitSeconds, pressingRestSeconds, overSeconds, readSeconds, longestCardSeconds, settleMs } = HERALD_TUNABLES;

const news = (topic: string): HeraldMessage => ({ topic, severity: "info", textKey: "herald.arrived", manyKey: "herald.arrived.many" });
const notice = (topic: string, more: Partial<HeraldMessage> = {}): HeraldMessage => ({ topic, severity: "notice", textKey: "herald.noRoad", ...more });
const warning = (topic: string, more: Partial<HeraldMessage> = {}): HeraldMessage => ({ topic, severity: "warning", textKey: "herald.storesEmpty", ...more });
const fire: HeraldMessage = warning("fire.burning", { textKey: "herald.fire.burning", standing: 1, pressing: true });
const FIRE: StandingState = { topic: "fire.burning", count: 1, pressing: true };

/** Subjects by the first word of a topic; `quiet` ones are only logged. */
const bySubject = (quiet: () => readonly string[] = () => []): HeraldSubjects => ({
  subjectOf: (topic) => topic.split(".")[0] ?? topic,
  shows: (subject): SubjectShows => (quiet().includes(subject) ? "log" : "card"),
});

/** A Herald whose time runs in frames, as in the game. */
function run(subjects?: HeraldSubjects) {
  const herald = createHerald({}, subjects);
  let now = 0;
  return {
    herald,
    now: () => now,
    post(message: HeraldMessage, on = day()): void {
      herald.post(message, now, on);
    },
    /** Lets seconds pass in steps of 50 ms. */
    wait(seconds: number): void {
      for (const end = now + seconds * SECOND; now < end; ) {
        now = Math.min(end, now + 50);
        herald.advance(now);
      }
    },
    card: (): string | null => herald.sample().card?.topic ?? null,
    log: (): string[] => herald.sample().log.map((line) => line.topic),
    line: (topic: string) => herald.sample().log.find((line) => line.topic === topic),
  };
}
const SETTLED = settleMs / SECOND;
/** Long enough for a card, the gap after it, and the next to stand. */
const ONE_CARD = cardSeconds + HERALD_TUNABLES.gapSeconds + SETTLED;

describe("the card", () => {
  it("shows a message, stands its five seconds and goes into the bell, whose number goes up only then", () => {
    const { herald, post, wait, card, log } = run();
    expect([cardSeconds, pressingSeconds]).toEqual([5, 15]);
    post(notice("noRoad", { place: { x: 4, y: 5, building: 9 } }), day(3));
    wait(SETTLED);
    const shown = herald.sample().card;
    expect(shown).toMatchObject({ topic: "noRoad", severity: "notice", count: 1, more: 0, hasPlace: true, year: 1, day: 3 });
    expect([herald.sample().unread, log()]).toEqual([0, ["noRoad"]]);
    expect(herald.placeOf(shown?.id ?? -1)).toEqual({ x: 4, y: 5, building: 9 });
    wait(cardSeconds - 0.1);
    expect(card()).toBe("noRoad");
    wait(0.1);
    expect([card(), herald.sample().unread, log()]).toEqual([null, 1, ["noRoad"]]);
  });

  it("takes what stood before the town was opened as open lines: the bell marks them, and nothing is told or counted", () => {
    const { herald, wait, card, log, line } = run();
    herald.keep(warning("fundsDebt", { standing: 1 }), day());
    herald.keep(warning("fundsDebt", { standing: 1 }), day());
    herald.keep(notice("noRoad"), day());
    wait(ONE_CARD);
    expect([card(), log(), line("fundsDebt")?.open]).toEqual([null, ["fundsDebt"], true]);
    expect(herald.sample()).toMatchObject({ unread: 0, gravest: "warning" });
    herald.recount([], 0);
    expect([line("fundsDebt")?.over, herald.sample().gravest]).toEqual([true, null]);
  });

  it("stands as long for a warning, and three times as long for what the town can be lost by", () => {
    for (const [message, seconds] of [[warning("left"), cardSeconds], [fire, pressingSeconds]] as const) {
      const { post, wait, card } = run();
      post(message);
      wait(SETTLED + seconds - 0.2);
      expect(card()).toBe(message.topic);
      wait(0.3);
      expect(card()).toBeNull();
    }
  });

  it("stands still while it is held, and has the rest of its time when it is let go", () => {
    const { herald, now, post, wait, card } = run();
    post(warning("left"));
    wait(SETTLED + 3);
    herald.hold(true, now());
    wait(60);
    expect(card()).toBe("left");
    herald.hold(false, now());
    wait(1.9);
    expect(card()).toBe("left");
    wait(0.2);
    expect(card()).toBeNull();
  });

  it("closed by hand it is read, and its line stays in the log", () => {
    const { herald, now, post, wait, card, log } = run();
    post(warning("left"));
    wait(1);
    herald.dismiss(herald.sample().card?.id ?? -1, now());
    expect([card(), herald.sample().unread, log()]).toEqual([null, 0, ["left"]]);
  });

  it("taken up by the player it is read and stays for the time of a read", () => {
    const { herald, now, post, wait, card } = run();
    post(warning("left"));
    wait(4);
    herald.takeUp(herald.sample().card?.id ?? -1, now());
    wait(readSeconds - 0.1);
    expect(card()).toBe("left");
    wait(0.2);
    expect([card(), herald.sample().unread]).toEqual([null, 0]);
  });

  it("a repeat joins it and is counted, and does not make it stay; other words do, up to the longest time", () => {
    const { herald, post, wait, card } = run();
    post(warning("left"));
    wait(SETTLED);
    for (let i = 0; i < 4; i++) {
      wait(1);
      post(warning("left"));
    }
    expect(herald.sample().card).toMatchObject({ topic: "left", count: 5 });
    wait(1.1);
    expect(card()).toBeNull();

    const other = run();
    other.post(warning("dry", { standing: 1 }));
    other.wait(SETTLED);
    for (let i = 1; i <= 6; i++) {
      other.wait(2);
      expect(other.card()).toBe(i * 2 < longestCardSeconds ? "dry" : null);
      if (i < 5) other.post(warning("dry", { standing: 1, adviceKey: `advice.${String(i)}` }));
    }
  });
});

describe("several at once", () => {
  it("shows the heaviest, of one weight the newest, and counts the others on it", () => {
    const { herald, post, wait, card } = run();
    post(news("arrived"));
    post(notice("noRoad"));
    post(warning("left.a"));
    post(warning("left.b"));
    wait(SETTLED);
    expect(herald.sample().card).toMatchObject({ topic: "left.b", more: 3 });
    // They are in the bell already.
    expect(herald.sample().unread).toBe(3);
    // The other warning has its turn; the notice and the news do not.
    wait(ONE_CARD);
    expect(herald.sample().card).toMatchObject({ topic: "left.a", more: 2 });
    wait(ONE_CARD);
    expect([card(), herald.sample().unread]).toEqual([null, 4]);
    // The place was empty: the next card counts anew.
    post(notice("full"));
    wait(SETTLED);
    expect(herald.sample().card).toMatchObject({ topic: "full", more: 0 });
  });

  it("a warning waits until the card before it was read, only what is pressing takes its place, a lighter one goes into the bell", () => {
    const { herald, post, wait, card } = run();
    post(notice("noRoad"));
    wait(1);
    post(warning("left"));
    wait(1);
    expect(card()).toBe("noRoad");
    wait(ONE_CARD - 1);
    expect(card()).toBe("left");
    post(fire);
    wait(0.05);
    expect(card()).toBe("fire.burning");
    post(notice("full"));
    wait(1);
    expect(herald.sample().card).toMatchObject({ topic: "fire.burning", more: 1 });
    wait(pressingSeconds);
    expect(card()).toBeNull();
    expect(herald.sample().unread).toBe(4);
  });

  it("a line the player followed to its place is counted no more, and its card stands out its time", () => {
    const { herald, post, wait, card } = run();
    post(warning("left"));
    wait(SETTLED);
    herald.read(herald.sample().card?.id ?? -1);
    wait(1);
    expect(card()).toBe("left");
    wait(ONE_CARD);
    expect([card(), herald.sample().unread]).toEqual([null, 0]);
  });

  it("what is pressing takes the place of a card that is held", () => {
    const { herald, now, post, wait, card } = run();
    post(warning("left"));
    wait(1);
    herald.hold(true, now());
    post(fire);
    wait(0.05);
    expect(card()).toBe("fire.burning");
  });

  it("a warning that waited too long for its place is in the bell alone", () => {
    const { herald, now, post, wait, card } = run();
    post(warning("left"));
    wait(1);
    herald.hold(true, now());
    post(warning("dry"));
    wait(waitSeconds + 1);
    herald.hold(false, now());
    wait(ONE_CARD);
    expect([card(), herald.sample().unread]).toEqual([null, 2]);
  });
});

describe("rest", () => {
  it("the notices of a subject rest after its card and tell through the bell; another subject does not", () => {
    const { herald, post, wait, card } = run(bySubject());
    post(notice("care.worn"));
    wait(ONE_CARD);
    post(notice("care.mood"));
    wait(1);
    expect([card(), herald.sample().unread]).toEqual([null, 2]);
    post(notice("own.wave"));
    wait(1);
    expect(card()).toBe("own.wave");
    wait(restSeconds);
    post(notice("care.health"));
    wait(1);
    expect(card()).toBe("care.health");
  });

  it("a warning rests by its own topic: another warning of the subject is always told", () => {
    const { post, wait, card } = run(bySubject());
    post(warning("purse.low"));
    wait(ONE_CARD);
    post(warning("purse.low"));
    wait(1);
    expect(card()).toBeNull();
    post(warning("purse.debt"));
    wait(1);
    expect(card()).toBe("purse.debt");
  });

  it("what is pressing is told again after a short rest, a notice that became a warning at once", () => {
    const { post, wait, card } = run(bySubject());
    post(fire);
    wait(SETTLED + pressingSeconds + 1);
    post(fire);
    wait(1);
    expect(card()).toBeNull();
    wait(pressingRestSeconds);
    post(fire);
    wait(0.1);
    expect(card()).toBe("fire.burning");
    const other = run(bySubject());
    other.post(notice("care.mood", { standing: 1 }));
    other.wait(ONE_CARD);
    other.post(warning("care.mood", { standing: 1 }));
    other.wait(1);
    expect(other.card()).toBe("care.mood");
  });

  it("four times speed is no flicker: a family a second for two minutes is two cards", () => {
    const { herald, post, wait } = run(bySubject());
    let cards = 0;
    let last: number | null = null;
    for (let second = 0; second < 120; second++) {
      post(news("arrived"));
      wait(1);
      const now = herald.sample().card?.id ?? null;
      if (now !== null && now !== last) cards += 1;
      last = now;
    }
    expect(cards).toBe(2);
    expect(herald.sample().log).toHaveLength(1);
    expect(herald.sample().log[0]?.count).toBe(120);
  });
});

describe("open matters", () => {
  it("a state stays open after its card went, marks the bell with its weight, and is over when nothing is left in it", () => {
    const { herald, now, post, wait, line } = run();
    post(warning("dry", { standing: 2 }));
    post(notice("full", { standing: 1 }));
    wait(ONE_CARD * 3);
    expect([line("dry")?.open, line("full")?.open, herald.sample().gravest, herald.sample().unread]).toEqual([true, true, "warning", 2]);
    herald.recount([{ topic: "dry", count: 3, place: { x: 1, y: 2, building: 7 } }, { topic: "full", count: 1 }], now());
    expect(line("dry")).toMatchObject({ count: 3, open: true, hasPlace: true });
    // Three messages about two houses are two houses.
    herald.recount([{ topic: "full", count: 1 }], now());
    expect(line("dry")).toMatchObject({ over: true });
    expect(line("dry")?.open).toBeUndefined();
    expect([herald.sample().gravest, herald.sample().unread]).toEqual(["notice", 1]);
    herald.recount([], now());
    expect([herald.sample().gravest, herald.sample().unread]).toEqual([null, 0]);
  });

  it("a fire marks the bell as a danger for as long as it burns, also when the log was read", () => {
    const { herald, now, post, wait } = run();
    post(fire);
    wait(pressingSeconds + 1);
    herald.showLog(true, now());
    herald.showLog(false, now());
    expect([herald.sample().gravest, herald.sample().unread]).toEqual(["danger", 0]);
    herald.recount([], now());
    expect(herald.sample().gravest).toBeNull();
  });

  it("the numbers of an open line are those of now", () => {
    const { herald, now, post, wait, line } = run();
    post(notice("caravan.here", { standing: 1, adviceParams: { days: 20, home: "x" } }));
    wait(1);
    expect(herald.recount([{ topic: "caravan.here", count: 1, adviceParams: { days: 9 } }], now())).toBe(true);
    expect(line("caravan.here")?.adviceParams).toEqual({ days: 9, home: "x" });
    expect(herald.recount([{ topic: "caravan.here", count: 1, adviceParams: { days: 9 } }], now())).toBe(false);
  });

  it("the card of a matter that is over says so and goes soon, not in a blink", () => {
    const { herald, now, post, wait, card } = run();
    post(warning("dry", { standing: 1 }));
    wait(1);
    herald.recount([], now());
    expect(herald.sample().card).toMatchObject({ topic: "dry", over: true });
    wait(overSeconds - 0.1);
    expect(card()).toBe("dry");
    wait(0.2);
    expect([card(), herald.sample().unread]).toEqual([null, 0]);
  });

  it("a state that is back soon opens its old line; as a notice it is no card again, later it is a new line", () => {
    const { herald, now, post, wait, card, log } = run();
    post(notice("noWorkers", { standing: 1 }));
    wait(ONE_CARD);
    herald.recount([], now());
    wait(returnSeconds / 2);
    post(notice("noWorkers", { standing: 1 }), day(5));
    wait(1);
    expect([card(), log(), herald.sample().log[0]?.open, herald.sample().unread]).toEqual([null, ["noWorkers"], true, 1]);
    herald.recount([], now());
    wait(restSeconds);
    post(notice("noWorkers", { standing: 1 }), day(9));
    wait(1);
    expect([card(), log()]).toEqual(["noWorkers", ["noWorkers", "noWorkers"]]);
  });

  it("retract ends a topic with what is under it, and the card of a happening goes at once", () => {
    const { herald, now, post, wait, card, line } = run();
    post(warning("falling.need.water", { standing: 1 }));
    post(warning("fallingElse", { standing: 1 }));
    wait(1);
    expect(herald.retract("falling", now())).toBe(true);
    expect([line("falling.need.water")?.over, line("fallingElse")?.open]).toEqual([true, true]);
    expect(herald.retract("falling", now())).toBe(false);
    const other = run();
    other.post(notice("speed"));
    other.wait(1);
    other.herald.retract("speed", other.now());
    expect([other.card(), other.herald.sample().unread]).toEqual([null, 0]);
    expect(card()).toBe("fallingElse");
  });
});

describe("happenings", () => {
  it("a line takes the repeats of its own month only: a town that grew by four has no 25 new families", () => {
    const { herald, post, wait } = run();
    for (const month of ["a", "b"]) {
      for (let i = 1; i <= 3; i++) {
        post(news("arrived"), day(i, month));
        wait(2);
      }
    }
    expect(herald.sample().log.map((line) => [line.count, line.monthKey])).toEqual([[3, "b"], [3, "a"]]);
  });
});

describe("the log and the bell", () => {
  it("opened, the log reads everything and marks what was news; while it lies open there is no card and nothing is counted", () => {
    const { herald, now, post, wait, card, line } = run();
    post(warning("left"));
    wait(ONE_CARD);
    post(notice("noRoad"));
    wait(1);
    herald.showLog(true, now());
    expect([card(), herald.sample().unread, line("left")?.fresh, line("noRoad")?.fresh]).toEqual([null, 0, true, true]);
    post(fire);
    wait(1);
    expect([card(), herald.sample().unread, line("fire.burning")?.fresh, herald.sample().gravest]).toEqual([null, 0, true, "danger"]);
    herald.showLog(false, now());
    expect(line("left")?.fresh).toBeUndefined();
    post(warning("dry"));
    wait(1);
    expect(card()).toBe("dry");
  });

  it("keeps the last messages only, never drops one that is open, and hands on a page and every open line", () => {
    const herald = createHerald({ logSize: 5, logShown: 2 });
    herald.post(warning("dry", { standing: 1 }), 0, day());
    for (let i = 0; i < 8; i++) herald.post(notice(`n${String(i)}`), i, day());
    expect(herald.snapshot().log.map((line) => line.topic)).toEqual(["dry", "n4", "n5", "n6", "n7"]);
    expect(herald.sample().log.map((line) => line.topic)).toEqual(["n7", "n6", "dry"]);
  });

  it("what the voice says stands in the log with its day and is no card, no news, and takes no place from the messages", () => {
    const herald = createHerald({ logShown: 1 });
    herald.post(notice("noRoad"), 0, day());
    herald.note("town.hunger.1", "voice.town.hunger.1", day(7));
    const { card, log, unread } = herald.sample();
    expect([card, unread]).toEqual([null, 1]);
    expect(log.map((line) => [line.topic, line.said === true, line.day])).toEqual([["voice.town.hunger.1", true, 7], ["noRoad", false, 1]]);
  });

  it("one happening is not told twice at once: news the voice has begun to say has no card, a warning keeps its own", () => {
    const { herald, now, post, wait, card } = run();
    post(notice("flood.came"));
    herald.spoken(["flood.came"], now());
    wait(1);
    expect([card(), herald.sample().unread]).toEqual([null, 1]);
    // The voice came late: the card makes way.
    post(notice("harvest.first"));
    wait(1);
    expect(card()).toBe("harvest.first");
    herald.spoken(["harvest"], now());
    expect(card()).toBeNull();
    post(warning("storesEmpty"));
    herald.spoken(["storesEmpty"], now());
    wait(1);
    expect(card()).toBe("storesEmpty");
  });
});

describe("the player's setting", () => {
  it("a subject that is only logged has no card and is no news, but its warnings count and mark the bell", () => {
    const { herald, post, wait, card, line } = run(bySubject(() => ["daily", "food"]));
    post(news("daily.arrived"));
    post(notice("daily.stored", { standing: 1 }));
    wait(1);
    expect([card(), herald.sample().unread, herald.sample().gravest]).toEqual([null, 0, null]);
    post(warning("food.famine", { standing: 1, pressing: true }));
    wait(1);
    expect([card(), herald.sample().unread, herald.sample().gravest, line("food.famine")?.quiet]).toEqual([null, 1, "danger", true]);
  });

  it("follows a change at once", () => {
    let quiet: string[] = [];
    const { herald, now, post, wait, card } = run(bySubject(() => quiet));
    post(notice("care.worn"));
    wait(1);
    quiet = ["care"];
    herald.settle(now());
    expect([card(), herald.sample().unread]).toEqual([null, 0]);
  });
});

describe("in a save", () => {
  const through = (herald: Herald): unknown => JSON.parse(JSON.stringify(herald.snapshot())) as unknown;

  it("the log, what was not read and what is open come back, without cards; the sentence about a sign too", () => {
    const { herald, now, post, wait } = run();
    post(warning("dry", { standing: 2, noteKey: "sign.first.noWay" }));
    post(notice("full", { standing: 1 }));
    post(notice("old"));
    wait(30);
    herald.dismiss(herald.sample().card?.id ?? -1, now());
    const again = createHerald();
    again.restore(through(herald), 0);
    again.recount([{ topic: "dry", count: 1 }], 0);
    again.advance(SECOND);
    const { card, log, unread, gravest } = again.sample();
    expect([card, unread, gravest]).toEqual([null, 2, "warning"]);
    expect(log.map((line) => [line.topic, line.count, line.open === true, line.over === true])).toEqual([["old", 1, false, false], ["full", 1, false, true], ["dry", 1, true, false]]);
    expect(log[2]?.noteKey).toBe("sign.first.noWay");
    again.post(notice("new"), 0, day());
    expect(new Set(again.sample().log.map((line) => line.id)).size).toBe(4);
  });

  it("what the town can be lost by has its card again after a load", () => {
    const { herald, post, wait } = run();
    post(fire);
    wait(60);
    const again = createHerald();
    again.restore(through(herald), 0);
    again.recount([FIRE], 0);
    again.advance(SECOND);
    expect(again.sample()).toMatchObject({ card: { topic: "fire.burning", pressing: true }, gravest: "danger" });
  });

  it("a save from before the one card opens: cards and chips are not read, and the lines of what still stands are open, one for a topic", () => {
    const old = (id: number, topic: string, standing: boolean) => ({
      id, topic, severity: "warning", textKey: "herald.houseDry", textParams: null, manyKey: null, adviceKey: null, adviceParams: null, place: null, count: 2, standing, year: 1, monthKey: "m", day: id,
    });
    const herald = createHerald();
    herald.restore({ version: 1, nextId: 9, log: [old(1, "houseDry", true), old(2, "houseDry", true), old(3, "fundsDebt", false), old(4, "fire.risk", true)], shown: [2, 4], folded: [4], unread: 67, unreadIds: [4] }, 0);
    herald.recount([{ topic: "houseDry", count: 1 }, { topic: "fundsDebt", count: 1 }], 0);
    herald.advance(SECOND);
    const { card, log, unread } = herald.sample();
    expect([card, unread]).toEqual([null, 0]);
    expect(log.map((line) => [line.id, line.open === true])).toEqual([[4, false], [3, true], [2, true], [1, false]]);
  });

  it("ignores what is not a snapshot", () => {
    const herald = createHerald();
    herald.post(notice("noRoad"), 0, day());
    for (const saved of [null, 5, "x", {}, { version: 2, log: [] }, { version: 1, log: [{ id: "a" }] }, { version: 1, log: 3 }]) herald.restore(saved, 0);
    expect(herald.sample().log.map((line) => line.topic)).toEqual(["noRoad"]);
  });
});
