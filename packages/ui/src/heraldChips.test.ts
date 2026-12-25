import { describe, expect, it } from "vitest";

import type { HeraldLine } from "./guidance";
import en from "../../content/text/en.json";
import ru from "../../content/text/ru.json";
import { CHIP_KEYS, HERALD_VIEW, chipWords, heraldLayout, mostFewer } from "./heraldChips";

const line = (id: number): HeraldLine => ({
  id, topic: `t${String(id)}`, severity: "warning", textKey: "herald.storesEmpty", manyKey: null, count: 1, adviceKey: null, hasPlace: false, year: 1, monthKey: "calendar.month.mudfoot", day: 1,
});

describe("the few words of a chip", () => {
  it("keeps a short sentence whole, without its full stop", () => {
    expect(chipWords("The treasury is empty.")).toBe("The treasury is empty");
    expect(chipWords("  В казне пусто.  ")).toBe("В казне пусто");
  });

  it("cuts a long sentence at the end of its first clause", () => {
    expect(chipWords("The treasury is empty: nothing can be built until the Council's allowance comes.")).toBe("The treasury is empty…");
    expect(chipWords("Разлив не дошёл до наделов, и урожая на них в этом году не будет.")).toBe("Разлив не дошёл до наделов…");
    expect(chipWords("A family has left — it had neither water nor food for two months.")).toBe("A family has left…");
  });

  it("does not take a clause that says too little, nor one that is too long: then whole words up to the limit", () => {
    expect(chipWords("Fire: the potter's workshop at the north road is burning down now.")).toBe("Fire: the potter's workshop…");
    expect(chipWords("Buildings that have no road beside them stand idle, and their people wait.")).toBe("Buildings that have no road…");
    for (const text of ["Buildings that have no road beside them stand idle.", "Знаки огня появились на пяти постройках у северной дороги."]) {
      const words = chipWords(text);
      expect(words.length).toBeLessThanOrEqual(HERALD_VIEW.chipChars + 1);
      expect(words.endsWith("…")).toBe(true);
      // Whole words only: what stands before the ellipsis is the start of the sentence up to a space.
      expect(text.startsWith(`${words.slice(0, -1)} `)).toBe(true);
    }
  });

  it("does not end on a little word that belongs to the next one", () => {
    expect(chipWords("Первая семья поселилась в долине, у самой дороги к реке.")).toBe("Первая семья поселилась…");
    expect(chipWords("The first family has settled in the valley beside the road.")).toBe("The first family has settled…");
    expect(chipWords("The flood did not reach 19 plots this year, and they stay dry.")).toBe("The flood did not reach…");
  });

  it("cuts one endless word at the limit", () => {
    expect(chipWords("x".repeat(60))).toBe(`${"x".repeat(HERALD_VIEW.chipChars)}…`);
  });
});

describe("the chips of standing troubles have words of their own (round 3, first-time player D-8)", () => {
  it("each names its trouble whole in both languages, within a chip's length", () => {
    for (const catalogue of [ru, en] as Record<string, string>[]) {
      for (const [sentence, chip] of Object.entries(CHIP_KEYS)) {
        expect(catalogue[sentence], sentence).toBeDefined();
        const words = (catalogue[chip] ?? "").replace("{count}", "12");
        expect(words.length, chip).toBeGreaterThan(0);
        expect(words.length, chip).toBeLessThanOrEqual(HERALD_VIEW.chipChars);
        expect(words, chip).not.toMatch(/[{…]/u);
      }
    }
  });
});

describe("what a window draws of the Herald", () => {
  /** Tried with three cards and five chips; how many the game has is data. */
  const VIEW = { ...HERALD_VIEW, shown: { ...HERALD_VIEW.shown, full: { open: 3, chips: 5 } } };
  const cards = [line(1), line(2), line(3)];
  const chips = [line(4), line(5), line(6), line(7), line(8)];
  const ids = (lines: readonly HeraldLine[]): number[] => lines.map((found) => found.id);

  it("a full window draws every open card and every chip", () => {
    const layout = heraldLayout({ cards, chips, log: [], unread: 0 }, "full", VIEW);
    expect(ids(layout.open)).toEqual([1, 2, 3]);
    expect(ids(layout.chips)).toEqual([4, 5, 6, 7, 8]);
    expect(layout.more).toBe(0);
  });

  it("a low window draws the newest card open, the last two chips, and counts the rest", () => {
    const layout = heraldLayout({ cards, chips, log: [], unread: 0 }, "low");
    expect(ids(layout.open)).toEqual([3]);
    expect(ids(layout.chips)).toEqual([7, 8]);
    // Two open cards that have no room, and three chips.
    expect(layout.more).toBe(5);
    const few = heraldLayout({ cards: [line(1), line(2)], chips: [], log: [], unread: 0 }, "low");
    // The open card that has no room is drawn as a chip: nothing is hidden without a sign.
    expect(ids(few.open)).toEqual([2]);
    expect(ids(few.chips)).toEqual([1]);
    expect(few.more).toBe(0);
  });

  it("draws fewer where the column is low: older cards fold first, then chips go behind the count; the newest card stays", () => {
    const seen = Array.from({ length: mostFewer("full", VIEW) + 1 }, (_, fewer) => {
      const layout = heraldLayout({ cards, chips, log: [], unread: 0 }, "full", VIEW, fewer);
      // Whatever is not drawn is counted.
      expect(layout.open.length + layout.chips.length + layout.more).toBe(8);
      return [layout.open.length, layout.chips.length];
    });
    expect(seen).toEqual([[3, 5], [2, 5], [1, 5], [1, 4], [1, 3], [1, 2], [1, 1], [1, 0]]);
    expect(ids(heraldLayout({ cards, chips, log: [], unread: 0 }, "full", VIEW, 2).open)).toEqual([3]);
  });

  it("a fire stays open when newer cards have no room, and gives way to a card the player opened later", () => {
    const fire: HeraldLine = { ...line(1), holds: true };
    const only = (open: readonly HeraldLine[]): number[] => ids(heraldLayout({ cards: open, chips, log: [], unread: 0 }, "full", VIEW, 2).open);
    expect(only([fire, line(2), line(3)])).toEqual([1]);
    expect(only([fire, line(2), { ...line(3), holds: true }])).toEqual([3]);
    const layout = heraldLayout({ cards: [fire, line(2), line(3)], chips: [], log: [], unread: 0 }, "low");
    expect(ids(layout.open)).toEqual([1]);
    expect(ids(layout.chips)).toEqual([2, 3]);
    // With room for two, the newest stands beside it, and the order on the screen stays.
    expect(ids(heraldLayout({ cards: [fire, line(2), line(3)], chips: [], log: [], unread: 0 }, "full", VIEW, 1).open)).toEqual([1, 3]);
  });

  it("puts the most pressing at the top, and keeps it where not all have room", () => {
    const notice = (id: number): HeraldLine => ({ ...line(id), severity: "notice" });
    const warning = (id: number): HeraldLine => ({ ...line(id), severity: "warning" });
    const mixed = { cards: [notice(1), warning(2), notice(3)], log: [], unread: 0 };
    expect(ids(heraldLayout(mixed, "full", VIEW).open)).toEqual([2, 1, 3]);
    expect(ids(heraldLayout(mixed, "low").open)).toEqual([2]);
  });

  it("draws nothing for an empty Herald, and reads a sample without chips as one with none", () => {
    expect(heraldLayout({ cards: [], log: [], unread: 0 }, "full", VIEW)).toEqual({ open: [], chips: [], more: 0 });
    expect(ids(heraldLayout({ cards, log: [], unread: 0 }, "full", VIEW).open)).toEqual([1, 2, 3]);
  });
});
