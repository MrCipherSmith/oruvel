// The guide of a town that pays its own way (mission 2; apps/game/src/guide/townSteps.ts), on
// towns of the real rules: the steps after a hamlet's six, how many fields its people need, and
// that nothing of it reaches mission 1.
import { describe, expect, it } from "vitest";

import { stepWord } from "../../apps/game/src/guide/councilSteps.js";
import { missionGuide } from "../../apps/game/src/guide/guide.js";
import { townFacts } from "../../apps/game/src/guide/townFacts.js";
import { TOWN_STEPS, fieldFacts } from "../../apps/game/src/guide/townSteps.js";
import { stepWaitsForRings } from "../../apps/game/src/guide/waiting.js";
import { createTownCards } from "../../apps/game/src/herald/townCards.js";
import { WATCH_TUNABLES } from "../../apps/game/src/herald/tunables.js";
import { textCatalogues } from "../../packages/content/src/index.js";
import { content2, playMonths, purseTown, shipped2 } from "./purse-town.js";
import type { Town } from "./town.js";

const guideOf = (town: Town, residents = town.view.city().population) => {
  const facts = townFacts(town.view, content2);
  return missionGuide({ town: facts, lotReach: 2, wellReach: 5, harvestMonth: "calendar.month.sickle", own: { content: content2, fields: fieldFacts(facts, residents, 600) } }, false);
};
const step = (town: Town, id: string) => guideOf(town).steps.find((found) => found.id === id);

describe("the guide of mission 2", () => {
  const town = purseTown({}, { hall: false, reckoner: false });

  it("has the hamlet's six steps and four of its own, each building of which the mission allows", () => {
    expect(guideOf(town).steps.map(({ id }) => id)).toEqual(["road", "lots", "well", "plot", "store", "post", "craft", "purse", "care", "yard"]);
    const allowed = shipped2.allowedBuildings.map((index) => content2.buildings[index]?.id);
    for (const { kinds } of TOWN_STEPS) for (const { id } of kinds) expect(allowed).toContain(id);
  });

  it("asks for the baskets once the hamlet stands, then names what is still missing by its purpose", () => {
    expect(guideOf(town)).toMatchObject({ current: "craft", lineKey: "guide.step.craft", category: "materials_workshops" });
    // The scenario's valley has no backwater for the reed camp: the facts are told that it stands.
    const facts = townFacts(town.view, content2);
    const begun = { ...facts, standing: new Map([...facts.standing, ["reed_camp", 1]]) };
    const guide = missionGuide({ town: begun, lotReach: 2, wellReach: 5, harvestMonth: null, own: { content: content2, fields: fieldFacts(begun, 0, 600) } }, false);
    expect(guide).toMatchObject({ lineKey: "guide.step.next", lineParams: { building: { key: "building.basket_weaver.name" }, purpose: { key: "building.basket_weaver.purpose" } } });
  });

  it("a building without a road is not done: its line asks for the road", () => {
    const facts = townFacts(town.view, content2);
    const cut = { ...facts, standing: new Map([["reed_camp", 1], ["basket_weaver", 1], ["goods_yard", 1]]), offRoad: new Map([["goods_yard", 1]]) };
    const guide = missionGuide({ town: cut, lotReach: 2, wellReach: 5, harvestMonth: null, own: { content: content2, fields: fieldFacts(cut, 0, 600) } }, false);
    expect(guide).toMatchObject({ current: "craft", category: "roads", lineKey: "guide.step.cutOff", lineParams: { building: { key: "building.goods_yard.name" } } });
  });

  it("counts neither healer nor reckoner as a watch post, nor a goods yard as a granary", () => {
    const other = purseTown({}, { healer: true });
    const facts = townFacts(other.view, content2);
    expect(facts.posts).toBe(1);
    expect(facts.storages).toBe(1);
    expect(step(other, "purse")?.done).toBe(true);
  });

  it("opens the step of the plot again when more people live here than the fields feed", () => {
    expect(guideOf(town, 40).steps.find(({ id }) => id === "plot")?.done).toBe(true);
    const short = guideOf(town, 120);
    expect(short).toMatchObject({ current: "plot", lineKey: "guide.step.plot.more", lineParams: { have: 1, need: 3, people: 600, from: 10, to: 12 } });
  });

  it("the Herald says so as well, for a player who has put the guide away", () => {
    const grown = purseTown();
    playMonths(grown, 6);
    const people = grown.view.city().population;
    expect(people).toBeGreaterThan(55);
    const cards = createTownCards(grown.view, content2, WATCH_TUNABLES, () => ({ x: 0, y: 0, building: -1 }));
    expect(cards?.look(200).find((card) => card.topic === "own.fields")).toMatchObject({ textKey: "herald.own.fields", textParams: { have: 1, need: Math.ceil(people / 55) } });
    expect(cards?.standing().map(({ topic }) => topic)).toContain("own.fields");
  });

  it("knows what a step costs, so that the word about the faster speeds can come", () => {
    const facts = townFacts(town.view, content2);
    for (const { id } of TOWN_STEPS) if (step(town, id)?.done === false) expect(stepWaitsForRings(id, { spendable: () => 0 }, content2, facts), id).toBe(true);
  });

  it("the Council's step for a ware speaks of the goods yard, one for grain of the granary", () => {
    const good = (id: string): number => content2.goods.findIndex((found) => found.id === id);
    expect(stepWord(content2, { condition: "stock", good: good("baskets") })).toBe("ware");
    expect([good("barley"), -1].map((index) => stepWord(content2, { condition: "stock", good: index }))).toEqual(["stock", "stock"]);
    expect(stepWord(content2, { condition: "population", good: -1 })).toBe("population");
    for (const catalogue of Object.values(textCatalogues)) for (const key of ["council.next.ware", "herald.council.step.ware", "book.fig.deed.ware"]) expect(catalogue[key], key).toBeTruthy();
  });

  it("has every sentence in both languages", () => {
    const keys = TOWN_STEPS.flatMap(({ id }) => [`guide.step.${id}`, `guide.step.${id}.name`]).concat("guide.step.next", "guide.step.cutOff", "guide.step.plot.own", "guide.step.plot.more", "guide.step.post.lent", "guide.done.own");
    for (const catalogue of Object.values(textCatalogues)) for (const key of keys) expect(catalogue[key], key).toBeTruthy();
  });
});
