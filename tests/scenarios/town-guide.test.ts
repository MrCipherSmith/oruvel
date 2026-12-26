// The guide of a town that pays its own way (mission 2; apps/game/src/guide/townSteps.ts), on
// towns of the real rules: the steps after a hamlet's six, how many fields its people need, and
// that nothing of it reaches mission 1.
import { describe, expect, it } from "vitest";

import { stepWord } from "../../apps/game/src/guide/councilSteps.js";
import { missionGuide } from "../../apps/game/src/guide/guide.js";
import { townFacts } from "../../apps/game/src/guide/townFacts.js";
import { hallWithoutHands, type IdleHall } from "../../apps/game/src/guide/idleHall.js";
import { neighbourLines, spoilerOf } from "../../apps/game/src/guide/spoils.js";
import { TOWN_STEPS, fieldFacts, sownTooLate } from "../../apps/game/src/guide/townSteps.js";
import { stepWaitsForRings } from "../../apps/game/src/guide/waiting.js";
import { createTownCards } from "../../apps/game/src/herald/townCards.js";
import { WATCH_TUNABLES } from "../../apps/game/src/herald/tunables.js";
import { textCatalogues } from "../../packages/content/src/index.js";
import { createSim } from "../../packages/sim-core/src/index.js";
import { placeLots, placeRoad, slotAt } from "./dsl.js";
import { AT, content2, mission2, playMonths, purseTown, shipped2, slotOf2 } from "./purse-town.js";
import { TICKS_PER_DAY, slotsOf, townOf, valley } from "./town.js";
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

  it("while the founders wait, the step of the lots says how many they are, and the step of the tax says that the Council lends (D_m2_early_years)", () => {
    const facts = { ...townFacts(town.view, content2), houses: 0 };
    const ask = (founders: number) => missionGuide({ town: facts, lotReach: 2, wellReach: 5, harvestMonth: null, own: { content: content2, fields: fieldFacts(facts, 0, 600), founders } }, false);
    expect(ask(12)).toMatchObject({ current: "lots", lineKey: "guide.step.lots.founders", lineParams: { families: 12 }, category: "homes" });
    expect(ask(0)).toMatchObject({ current: "lots", lineKey: "guide.step.lots" });
    // The words are true of the data: hall and reckoner are on the Council's list.
    for (const id of ["steward_hall", "reckoner_office"]) expect(shipped2.debtOnlyFor, id).toContain(content2.buildings.findIndex((kind) => kind.id === id));
    for (const catalogue of Object.values(textCatalogues) as Readonly<Record<string, string>>[]) expect(catalogue["guide.step.lots.founders"]).toContain("{families}");
  });

  it("the lots it asks for the founders are as many as they fill, no more and no fewer (breaker D-3 of mission 2)", () => {
    const facts = { ...townFacts(town.view, content2), houses: 0 };
    const founders = shipped2.foundingFamilies;
    const guide = missionGuide({ town: facts, lotReach: 2, wellReach: 5, harvestMonth: null, own: { content: content2, fields: fieldFacts(facts, 0, 600), founders } }, false);
    const asked = Number(guide.lineParams?.["lots"]);
    /** A new town with so many lots, on the day before its first month is over. */
    const settle = (count: number) => {
      const made = townOf(createSim(content2, valley(34, 6, 14), mission2({ foundingFamilies: founders }), 3), content2);
      expect(made.order(placeRoad("road_dirt", [0, 7], [33, 7]), placeLots("house_lot", 2, 5, 2 * count + 1, 6))).toEqual([]);
      made.run(made.view.tick + 22 * TICKS_PER_DAY);
      return { waiting: made.view.arrivals().due, livedIn: slotsOf(made.view, "house_lot").filter((slot) => (made.view.buildings.residents[slot] ?? 0) > 0).length };
    };
    expect(settle(asked)).toEqual({ waiting: 0, livedIn: asked });
    expect(settle(asked - 1).waiting).toBeGreaterThan(0);
    expect(settle(founders)).toEqual({ waiting: 0, livedIn: asked });
    for (const catalogue of Object.values(textCatalogues) as Readonly<Record<string, string>>[]) expect(catalogue["guide.step.lots.founders"]).toContain("{lots}");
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
    expect(short).toMatchObject({ current: "plot", lineKey: "guide.step.plot.more", lineParams: { have: 1, need: 3, here: 120, people: 600, from: 10, to: 12 } });
  });

  it("sets what the plots feed against who lives here and who is on the way, from the first year on (evening builder D-2)", () => {
    const young = purseTown();
    const first = young.view.date().yearIndex;
    let told = -1;
    let late = -1;
    for (let day = 0; day < 240 && young.view.date().yearIndex === first; day++) {
      young.run(young.view.tick + 40);
      const facts = townFacts(young.view, content2);
      const fields = fieldFacts(facts, young.view.city().population, 600);
      expect(fields.people).toBe(young.view.city().population + facts.coming);
      if (told < 0 && fields.feeds < fields.people) told = young.view.date().monthIndex;
      if (late < 0 && sownTooLate(young.view, content2)) late = young.view.date().monthIndex;
      const plot = young.view.plot(slotOf2(young, AT.plot));
      // Once the hands are shared out the number is the one the plot's own panel shows.
      if (plot?.state === 1 && young.view.date().monthIndex > 3) expect(facts.fieldFeeds).toBe(plot.feedsResidents);
    }
    // Told while a plot can still be made for this year's harvest.
    expect(late).toBeGreaterThan(0);
    expect(told).toBeGreaterThanOrEqual(0);
    expect(told).toBeLessThan(late);
  });

  it("opens the step of the purse again when the hall has no hands, and leads to their page, as the Herald and the purse's page do (evening builder D-8)", () => {
    const facts = townFacts(town.view, content2);
    const stood = { ...facts, standing: new Map([["reed_camp", 1], ["basket_weaver", 1], ["goods_yard", 1], ["steward_hall", 1], ["reckoner_office", 1]]), offRoad: new Map() };
    const own = { content: content2, fields: fieldFacts(stood, 0, 600) };
    const ask = (idleHall: IdleHall | null) => missionGuide({ town: stood, lotReach: 2, wellReach: 5, harvestMonth: null, own: { ...own, idleHall } }, false);
    expect(ask(null).current).toBe("care");
    expect(ask({ slot: 0, building: "building.steward_hall.name", sector: "labour.sector.administration.name" })).toMatchObject({ current: "purse", category: null, page: "hands", lineKey: "guide.step.purse.noHands" });

    const poor = purseTown();
    let found: IdleHall | null = null;
    for (let day = 0; day < 240 && found === null; day++) {
      poor.run(poor.view.tick + 40);
      found = hallWithoutHands(poor.view, content2);
    }
    expect(found).toMatchObject({ slot: slotOf2(poor, AT.hall), sector: "labour.sector.administration.name" });
    const cards = createTownCards(poor.view, content2, WATCH_TUNABLES, () => ({ x: 0, y: 0, building: -1 }));
    const topics = cards?.standing().map(({ topic }) => topic) ?? [];
    expect(topics).toContain("own.idleHall");
    expect(topics).not.toContain("own.noHall");
  });

  it("names the building that spoils a house's place, and says it before one is placed (evening builder D-5)", () => {
    const home = slotAt(town.view, 20, 8);
    expect(spoilerOf(town.view, content2, home)).toBeNull();
    const near = { x: 21, y: 10, w: 2, h: 2 };
    expect(neighbourLines(town.view, content2, "clay_pit", near)[0]).toMatchObject({ key: "ui.hint.spoils.homes", warn: true });
    expect(neighbourLines(town.view, content2, "clay_pit", { ...near, y: 13, x: 2 })).toMatchObject([{ key: "ui.hint.spoils", warn: false }]);
    expect(neighbourLines(town.view, content2, "granary", near)).toEqual([]);
    const pit = content2.buildings.findIndex((kind) => kind.id === "clay_pit");
    const { buildings } = town.view;
    // The valley has no clay: the granary is told to be a pit that lies beside the first lot.
    const other = slotOf2(town, AT.granary);
    const as = { ...town.view, buildings: new Proxy(buildings, { get: (from, name) => (name === "kind" ? Object.assign([...Array.from({ length: from.slots }, (_, slot) => from.kind[slot] ?? 0)], { [other]: pit }) : Reflect.get(from, name)) }) } as typeof town.view;
    expect(spoilerOf(as, content2, home)).toBe("building.clay_pit.name");
    for (const catalogue of Object.values(textCatalogues)) for (const key of ["ui.hint.spoils", "ui.hint.spoils.homes", "herald.advice.need.desirability.by"]) expect(catalogue[key], key).toBeTruthy();
  });

  it("the Herald says so as well, for a player who has put the guide away", () => {
    const grown = purseTown();
    playMonths(grown, 6);
    const people = grown.view.city().population;
    expect(people).toBeGreaterThan(55);
    const cards = createTownCards(grown.view, content2, WATCH_TUNABLES, () => ({ x: 0, y: 0, building: -1 }));
    expect(cards?.look(200).find((card) => card.topic === "own.fields")).toMatchObject({ textKey: "herald.own.fields", textParams: { have: 1, need: expect.any(Number) as number } });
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
    const keys = TOWN_STEPS.flatMap(({ id }) => [`guide.step.${id}`, `guide.step.${id}.name`]).concat("guide.step.next", "guide.step.cutOff", "guide.step.plot.own", "guide.step.plot.more", "guide.step.plot.more.late", "guide.step.purse.noHands", "herald.own.idleHall", "herald.own.idleHall.advice", "herald.own.fields.advice.late", "council.fault.hallNoHands", "guide.step.post.lent", "guide.done.own");
    for (const catalogue of Object.values(textCatalogues)) for (const key of keys) expect(catalogue[key], key).toBeTruthy();
  });
});
