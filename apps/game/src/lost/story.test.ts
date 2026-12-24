// The choice of months for the story of a lost town (story.ts), on the annals of a measured run
// and on towns made up for one question each.
import { loadBaseContent } from "@rc/content";
import type { AnnalMonth } from "@rc/sim-core";
import { setLanguage, t, takeMissingKeys, type LostMoment, type LostTown } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { LEAVE_CAUSES, STORY_MONTHS, lostStory, type StoryFacts } from "./story";
import { BURNT_TOWN, month } from "./testSupport";

const content = loadBaseContent();
const COSTS = { post: 30, stall: 40, well: 25, store: 80, plot: 27 } as const;
const facts = (months: readonly AnnalMonth[], change: Partial<StoryFacts> = {}): StoryFacts => ({
  townKey: "mission.m01_first_furrow.town", months: months.map((row, i) => (row.month === 0 ? { ...row, month: 3 + i } : row)), monthKeys: content.calendar.months.map((one) => one.nameKey),
  fewResidents: 20, famineSharePercent: 33, thirstSharePercent: 33, rebuildPercent: 50, landFree: true, won: false,
  price: (remedy) => ({ cost: COSTS[remedy], floor: remedy === "post" ? 0 : -100 }),
  ...change,
});
const story = (months: readonly AnnalMonth[], change: Partial<StoryFacts> = {}): LostTown => lostStory(facts(months, change));
/** The last months of a town that is lost whatever came before. */
const END = [month({ residents: 18, fed: 0, food: 0 }), ...Array.from({ length: 4 }, () => month({ residents: 6, fed: 0, food: 0 }))];
const short = (moment: LostMoment): string => moment.textKey.replace("ui.lost.moment.", "");
const helpOf = (moment: LostMoment | undefined): string | undefined => moment?.helpKey?.replace("ui.lost.moment.", "");
const said = (town: LostTown, key: string): LostMoment | undefined => town.moments.find((moment) => short(moment) === key);
const read = (town: LostTown): string[] => town.moments.map((moment) => `${t(moment.textKey, moment.params)}${moment.helpKey === undefined ? "" : ` | ${t(moment.helpKey, moment.helpParams)}`}`);

describe("the story of a town that burnt (a measured run)", () => {
  it("seven months, from the first sign of fire to the end, with the first fork at the sign", () => {
    const town = story(BURNT_TOWN, { won: true });
    expect(town.moments.map((moment) => [moment.year, moment.month, short(moment), helpOf(moment)])).toEqual([
      [2, 14, "marks", "marks.help"],
      [4, 29, "housesBurnt", undefined],
      [4, 31, "storeBurnt.houses", "storeBurnt.help"],
      [4, 34, "noStore", "noStore.help"],
      [5, 38, "hunger", "noStore.help"],
      [6, 47, "hardlyAnyone", "hardlyAnyone.help.store"],
      [6, 51, "end", undefined],
    ]);
    expect([town.wordsKey, town.won, town.residents.length]).toEqual(["ui.lost.words.fireHunger", true, BURNT_TOWN.length]);
  });

  it("reads as whole sentences in both languages", () => {
    takeMissingKeys();
    for (const language of ["ru", "en"] as const) {
      setLanguage(language);
      for (const line of read(story(BURNT_TOWN))) expect(line).not.toMatch(/[{}]|ui\.lost/);
    }
    setLanguage("ru");
    expect(read(story(BURNT_TOWN))[0]).toBe("Построек со знаком опасности пожара: 4. Дозорной вышки в городе нет. | Помогла бы дозорная вышка рядом с ними. Она стоит 30 колец.");
    expect(read(story(BURNT_TOWN)).at(-1)).toBe("Город почти пуст уже 5 месяцев. Последние семьи собирают вещи.");
    expect(takeMissingKeys()).toEqual([]);
  });
});

describe("what would have helped is named only when it was true and could be paid", () => {
  const hungry = (change: Partial<AnnalMonth>): LostTown => story([month(), month({ fed: 10, ...change }), month({ residents: 60, fed: 0, leftHunger: 40, ...change }), ...END]);

  it("fire: no act in a month in which the purse was empty; another post where one stood", () => {
    const burnt = (change: Partial<AnnalMonth>): LostMoment | undefined =>
      story([month(), month({ marked: 3, ...change }), month({ residents: 60, fires: 2, burntHouses: 5, leftFire: 40 }), ...END]).moments[0];
    expect(helpOf(burnt({ posts: 0 }))).toBe("marks.help");
    expect(helpOf(burnt({ posts: 0, funds: 30 }))).toBe("marks.help");
    expect(burnt({ posts: 0, funds: 29 })).toMatchObject({ textKey: "ui.lost.moment.marks" });
    expect(helpOf(burnt({ posts: 0, funds: 29 }))).toBeUndefined();
    expect(helpOf(burnt({ posts: 1 }))).toBe("marks.post.help");
  });

  it("a famine: a stall when there is grain, a granary when the crop lies on the plots, plots when the plain has room", () => {
    const helped = (change: Partial<AnnalMonth>, more: Partial<StoryFacts> = {}): string | undefined =>
      helpOf(said(story([month(), month({ fed: 10, ...change }), month({ residents: 60, fed: 0, leftHunger: 40, ...change }), ...END], more), "hunger"));
    expect(helped({ stalls: 0, food: 50 })).toBe("hunger.help.stall");
    expect(helped({ stalls: 1, food: 50 })).toBeUndefined();
    expect(helped({ stores: 0, food: 0, harvestLying: 90 })).toBe("noStore.help");
    expect(helped({ stores: 0, food: 0 })).toBeUndefined();
    expect(helped({ food: 0 })).toBe("hunger.help.fields");
    expect(helped({ food: 0 }, { landFree: false })).toBeUndefined();
    expect(helped({ food: 0, funds: -80 })).toBeUndefined();
    // What the Council lends for may be bought on debt, down to the limit.
    expect(helped({ stalls: 0, food: 50, funds: -60 })).toBe("hunger.help.stall");
    expect(said(hungry({ stalls: 0 }), "hunger")?.params).toEqual({ share: 10 });
  });

  it("thirst: a well, from the first dry month on and not from the first family lost", () => {
    const town = story([month(), month({ watered: 0, wells: 0 }), month({ watered: 0, wells: 0 }), month({ residents: 70, watered: 0, wells: 0, leftThirst: 30 }), ...END.map((row) => ({ ...row, wells: 0, watered: 0 }))]);
    expect(said(town, "thirst")).toMatchObject({ month: 1, params: { share: 0 }, helpKey: "ui.lost.moment.thirst.help" });
    expect(town.wordsKey).toBe("ui.lost.words.thirst");
  });

  it("nothing at all is claimed when no condition held", () => {
    const town = story([month(), month({ residents: 40, leftCleared: 60 }), ...END]);
    expect(town.moments.every((moment) => moment.helpKey === undefined)).toBe(true);
    expect(town.moments.map(short)).toEqual(["worst.leftCleared", "hardlyAnyone", "end"]);
    expect(town.wordsKey).toBe("ui.lost.words.quiet");
  });
});

describe("which months are told", () => {
  it("a trouble that took fewer than a tenth of those who left is not told", () => {
    const town = story([month({ marked: 1, posts: 0 }), month({ burntHouses: 1, leftFire: 4 }), month({ residents: 40, fed: 0, leftHunger: 60 }), ...END]);
    expect(town.moments.map(short)).toEqual(["hunger", "hardlyAnyone", "end"]);
  });

  it("never more than seven, never two of one month, always in order, and the end is always there", () => {
    // Whatever the rows hold: every field from a small fixed sequence.
    let seed = 7;
    const next = (below: number): number => (seed = (seed * 1103 + 12345) % 65521) % below;
    for (let run = 0; run < 200; run++) {
      const months = Array.from({ length: 1 + next(40) }, () => {
        const residents = next(120);
        return month({
          residents, fed: next(residents + 1), watered: next(residents + 1), food: next(3) * 20, posts: next(2), stalls: next(2), wells: next(2), stores: next(2), funds: next(300) - 100,
          marked: next(3), fires: next(3), burntHouses: next(3), burntStores: next(6) === 0 ? 1 : 0, harvestLying: next(2) * 50, ...Object.fromEntries(LEAVE_CAUSES.map((cause) => [cause, next(12)])),
        });
      });
      const { moments } = story(months);
      expect(moments.length).toBeLessThanOrEqual(STORY_MONTHS);
      const order = moments.map((moment) => moment.month);
      expect(order).toEqual([...new Set(order)].sort((a, b) => a - b));
      expect(moments.at(-1)).toMatchObject({ month: months.length - 1, textKey: "ui.lost.moment.end" });
    }
    expect(takeMissingKeys()).toEqual([]);
  });
});
