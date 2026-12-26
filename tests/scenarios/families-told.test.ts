// What the player is told of families and ages (D_families_and_ages): the Herald's watch and the first page of the
// town's sheet over a real town. The offer once, its card gone with the yes, the first child once, and at the turn of
// the year one quiet line each, never a number.
import { describe, expect, it } from "vitest";
import type { HeraldMessage } from "../../apps/game/src/herald/herald";
import { createTownWatch } from "../../apps/game/src/herald/watch";
import type { TownWatch } from "../../apps/game/src/herald/watch";
import { missingTextKeys, textCatalogues } from "../../packages/content/src/index";
import type { ContentDb } from "../../packages/content/src/index";
import { fillGranary, purseTown, quiet2, shipped2 } from "./purse-town";
import { TICKS_PER_MONTH, TICKS_PER_YEAR, tierIndex } from "./town";
import type { Town } from "./town";

const soon: ContentDb = { ...quiet2, missions: [{ ...shipped2, families: { from: "offer", afterYears: 1 } }] };

function listened(town: Town, watch: TownWatch): { told: HeraldMessage[]; over: string[]; play: (ticks: number) => void } {
  const [told, over]: [HeraldMessage[], string[]] = [[], []];
  const play = (ticks: number): void => {
    for (let i = 0; i < ticks; i++) {
      if (town.view.tick % TICKS_PER_MONTH === 0) fillGranary(town);
      told.push(...watch.events(town.sim.step().events), ...watch.look());
      over.push(...watch.over());
    }
  };
  return { told, over, play };
}
const about = (told: readonly HeraldMessage[]): string[] => told.map(({ topic }) => topic).filter((topic) => topic.startsWith("families"));

describe("the Herald and people who are born here", () => {
  const town = purseTown({ maxHousingTier: tierIndex("mud_hut") }, {}, 11, soon);
  const watch = createTownWatch({ view: town.view, content: soon });
  const { told, over, play } = listened(town, watch);
  play(TICKS_PER_YEAR + TICKS_PER_MONTH);

  it("tells the offer once in the town's life, also after a save", () => {
    expect(about(told)).toEqual(["families.offer"]);
    expect(told.find(({ topic }) => topic === "families.offer")?.textKey).toBe("herald.families.offer.years");
    const loaded = town.fork();
    const again = createTownWatch({ view: loaded.view, content: soon });
    again.remember(watch.memory());
    again.prime();
    const later = listened(loaded, again);
    later.play(TICKS_PER_MONTH);
    expect(about(later.told)).toEqual([]);
  });

  it("takes its card away with the yes, tells the first child with its house, and every year in quiet lines", () => {
    told.length = 0;
    town.sim.enqueue({ kind: "raiseFamilies" });
    told.push(...watch.events(town.sim.applyCommands().events));
    over.push(...watch.over());
    play(4 * TICKS_PER_YEAR);
    expect(over).toContain("families.offer");
    const topics = about(told);
    expect(topics[0]).toBe("families.began");
    expect(topics.filter((topic) => topic === "families.first")).toHaveLength(1);
    expect(told.find(({ topic }) => topic === "families.first")?.place).toBeDefined();
    for (const yearly of ["families.grown", "families.gone", "families.farewell"]) expect(topics.filter((topic) => topic === yearly).length).toBeLessThanOrEqual(4);
    expect(topics).toContain("families.farewell");
    expect(topics).toContain("families.grown");
  });

  it("tells once that the family chose the name, when nobody answered", () => {
    const first = town.view.families()?.first;
    expect(told.filter(({ textKey }) => textKey === "herald.families.name.namedByFamily")).toHaveLength(1);
    expect(first?.offered).toEqual([]);
    expect(soon.families?.firstNames).toContain(first?.nameKey);
  });

  it("has every line in both languages, and no number in any of them", () => {
    const keys = Object.keys(textCatalogues.ru).filter((key) => key.startsWith("herald.families"));
    expect(keys.length).toBeGreaterThanOrEqual(10);
    expect(missingTextKeys(textCatalogues.en, keys)).toEqual([]);
    for (const catalogue of [textCatalogues.ru, textCatalogues.en]) for (const key of keys) expect((catalogue as Readonly<Record<string, string>>)[key]?.replace("{name}", "")).not.toMatch(/[\d{]/);
  });
});
