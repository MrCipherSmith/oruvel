// What the interface of a town with great works is told (D_works), held to the core: the panels of a plot, a workshop, a
// silt yard, a lodge and a site, the Herald's cards, the guide's steps, and the question before a finished stair comes down.
import { describe, expect, it } from "vitest";
import { worksSteps } from "../../apps/game/src/guide/worksSteps";
import { createWorksCards } from "../../apps/game/src/herald/worksCards";
import { createTownWorks } from "../../apps/game/src/loop/townWorks";
import { createDemolishCount } from "../../apps/game/src/tools/clearing";
import { loadAllTexts } from "../../packages/content/src/index";
import type { SimEvent } from "../../packages/sim-core/src/index";
import { placeBuilding, placePlot } from "./dsl";
import { AT, content3, give, lodge, mission3, plain3, run, setWorks, site, slotOf, stair, worksTown } from "./works-town";
import type { Town } from "./town";

const { ru, en } = await loadAllTexts();
const panels = (town: Town) => {
  const works = createTownWorks(town.view, plain3, (id) => `goods/${id}`);
  if (works === null) throw new Error("the data have great works");
  return works;
};
const silt = placeBuilding("silt_yard", AT.silt[0], AT.silt[1]);
const brickyard = placeBuilding("brickyard", AT.brickyard[0], AT.brickyard[1]);
const goodsYard = placeBuilding("goods_yard", AT.goodsYard[0], AT.goodsYard[1]);
const field = placePlot("flood_plot", 41, 4, 44, 7);

describe("the panels", () => {
  it("offer a plot every crop the mission allows, and show the choice that waits for the next sowing", () => {
    const town = worksTown([field]);
    const at = slotOf(town, [41, 4]);
    expect(panels(town).crop(at)).toMatchObject({ at: { x: 41, y: 4 }, choices: [{ id: "barley" }, { id: "lentils" }, { id: "sesame" }], now: "barley", next: "barley" });
    expect(town.order({ kind: "setPlotCrop", x: 41, y: 4, good: "lentils" })).toEqual([]);
    expect(panels(town).crop(at)).toMatchObject({ next: "lentils" });
    const other = worksTown([lodge]);
    expect(panels(other).crop(slotOf(other, AT.lodge))).toBeUndefined();
  });

  it("offer a workshop its recipes, and point to the other one only when this one has nothing to work with", () => {
    const town = worksTown([brickyard, goodsYard]);
    const at = slotOf(town, AT.brickyard);
    expect(panels(town).recipe(at)).toMatchObject({ choices: [{ inputKey: "good.silt.name" }, { inputKey: "good.clay.name" }], now: 0, better: null });
    const clay = give(give(town, AT.goodsYard, "clay", 40), AT.goodsYard, "reeds", 40);
    run(clay, 1);
    expect(panels(clay).recipe(at)).toMatchObject({ better: 1 });
    expect(clay.order({ kind: "setRecipe", x: AT.brickyard[0], y: AT.brickyard[1], recipe: 1 })).toEqual([]);
    expect(panels(clay).recipe(at)).toMatchObject({ now: 1, better: null });
  });

  it("tell what a silt yard found and what a flood can leave it", () => {
    const town = worksTown([silt]);
    const said = panels(town).silt(slotOf(town, AT.silt));
    // The drawn plain lies at one height: a flood that covers it covers all of it.
    expect(said).toMatchObject({ gathered: 0 });
    expect(said?.from).toBeGreaterThan(0);
    expect(said?.from).toBeLessThanOrEqual(said?.to ?? 0);
  });

  it("show a site stage by stage with what holds it, and lead to the lodge when its crews are the reason", () => {
    const town = worksTown([stair, lodge]);
    const at = slotOf(town, AT.stair);
    expect(panels(town).site(at)).toMatchObject({ complete: false, paused: false, daysLeft: null, stages: [{ state: "now", trade: "earth", materials: [{ goodKey: "good.bricks.name", held: 0, needed: 30, picture: "goods/bricks" }] }, { state: "next" }, { state: "next" }] });
    expect(panels(town).hold(at)).toEqual({ key: "works.hold.noMaker", params: { good: { key: "good.bricks.name" }, building: { key: "building.brickyard.name" } } });
    const named = give(town, AT.stair, "bricks", 30);
    expect(named.order({ kind: "setLodge", x: AT.lodge[0], y: AT.lodge[1], trades: ["lift", "lift", "lift"], fieldsFirst: true })).toEqual([]);
    run(named, 3);
    expect(panels(named).hold(at)).toEqual({ key: "works.hold.otherTrade", showMe: { select: { kind: "building", id: named.view.buildings.idAt(slotOf(named, AT.lodge)) } } });
    expect(panels(named).lodge(slotOf(named, AT.lodge))).toMatchObject({ asked: "earth", fieldsFirst: true, crews: [{ named: "lift" }, { named: "lift" }, { named: "lift" }] });
    const done = setWorks(named, AT.stair, "stage", 3);
    expect(panels(done).site(at)).toMatchObject({ complete: true, stages: [{ state: "done" }, { state: "done" }, { state: "done" }] });
    expect(panels(done).hold(at)).toBeNull();
  });

  it("have words in both languages for every reason to stand still", () => {
    for (const hold of ["paused", "noRoad", "otherSite", "noMaterial", "noLodge", "noHands", "atFields", "learning", "otherTrade", "noYard", "noBlock"]) for (const texts of [ru, en]) expect(texts?.[`works.hold.${hold}`], hold).toBeDefined();
  });

  it("are not there in a town without these rules", () => {
    expect(createTownWorks(worksTown([]).view, { ...plain3, works: null }, () => null)).toBeNull();
  });
});

describe("the Herald's cards", () => {
  const town = worksTown([stair, lodge]);
  const cards = createWorksCards(town.view, plain3, (slot) => ({ x: town.view.buildings.x[slot] ?? 0, y: town.view.buildings.y[slot] ?? 0 }) as never);
  const said = (event: SimEvent) => cards?.events(event) ?? [];
  const building = content3.buildings.findIndex((kind) => kind.id === "marker_stair");
  const id = town.view.buildings.idAt(slotOf(town, AT.stair));

  it("name the trade the next stage asks for, and the end of the whole", () => {
    expect(said({ kind: "monumentStageDone", id, building, stage: 0, complete: false, first: true })).toMatchObject([{ topic: "works.stage.1", adviceParams: { trade: { key: "works.trade.lift" } } }]);
    expect(said({ kind: "monumentStageDone", id, building, stage: 2, complete: true, first: false })).toMatchObject([{ topic: "works.stage.3", textKey: "herald.works.complete" }]);
  });

  it("speak of the sparing flood when it is read and at no other moment, and of hands with the way to the lodge", () => {
    const low = (moment: "season" | "reading" | "peak" | "met" | "missed") => said({ kind: "lowYear", moment, strength: 1 }).map((card) => card.topic);
    expect((["season", "reading", "peak", "met", "missed"] as const).map(low)).toEqual([[], ["works.low"], [], [], []]);
    expect(said({ kind: "handsFree", hands: 24 })).toMatchObject([{ topic: "works.hands", textParams: { hands: 24 }, place: { x: AT.lodge[0], y: AT.lodge[1] } }]);
    expect(said({ kind: "fieldsWait", fields: 2 })).toMatchObject([{ topic: "works.fields", severity: "warning" }]);
  });

  it("say nothing without words in the catalogue", () => {
    for (const event of [{ kind: "handsFree", hands: 1 }, { kind: "fieldsWait", fields: 1 }, { kind: "lowYear", moment: "reading", strength: 1 }] as const) {
      for (const card of said(event)) for (const key of [card.textKey, card.adviceKey ?? card.textKey]) expect([ru?.[key], en?.[key]].every((text) => text !== undefined), key).toBe(true);
    }
  });
});

describe("the guide's steps", () => {
  const steps = (town: Town, standing: readonly string[]) => worksSteps(town.view, plain3, mission3, { standing: new Map(standing.map((id) => [id, 1])) });
  const states = (town: Town, standing: readonly string[]) => steps(town, standing).map(({ id, done }) => [id, done]);

  it("ask for fish, a second crop, stone and the stair, in this order", () => {
    const town = worksTown([field]);
    expect(states(town, [])).toEqual([["jetty", false], ["lentils", false], ["stone", false], ["stair", false]]);
    expect(town.order({ kind: "setPlotCrop", x: 41, y: 4, good: "lentils" })).toEqual([]);
    expect(states(town, ["fishing_jetty"])).toEqual([["jetty", true], ["lentils", true], ["stone", false], ["stair", false]]);
  });

  it("want the yard for blocks before the quarry, and the lodge before the stair", () => {
    const town = worksTown([]);
    expect(steps(town, []).find((step) => step.id === "stone")).toMatchObject({ category: "stores_trade", lineKey: "guide.works.stone" });
    expect(steps(town, ["block_yard"]).find((step) => step.id === "stone")).toMatchObject({ category: "materials_workshops", lineParams: { building: { key: "building.chalk_quarry.name" } } });
    expect(steps(town, []).find((step) => step.id === "stair")).toMatchObject({ lineParams: { building: { key: "building.works_lodge.name" } } });
    expect(steps(town, ["works_lodge"]).find((step) => step.id === "stair")).toMatchObject({ lineKey: "guide.works.stair" });
  });

  it("are over when the stair is complete", () => {
    const town = setWorks(worksTown([stair, lodge]), AT.stair, "stage", 3);
    expect(site(town).complete).toBe(true);
    expect(steps(town, ["works_lodge", "marker_stair"]).find((step) => step.id === "stair")).toMatchObject({ done: true });
  });
});

describe("before a finished stair comes down (FR-MONU-09)", () => {
  const rect = { x: AT.stair[0], y: AT.stair[1], w: 3, h: 5 };
  it("the count names it, and the core takes it down only with the word given", () => {
    const begun = worksTown([stair]);
    expect(createDemolishCount(begun.view, plain3)(rect).monument).toBeUndefined();
    const done = setWorks(worksTown([stair, lodge]), AT.stair, "stage", 3);
    expect(createDemolishCount(done.view, plain3)(rect).monument).toBe("building.marker_stair.name");
    const area = { kind: "demolishArea", x0: rect.x, y0: rect.y, x1: rect.x + 2, y1: rect.y + 4 } as const;
    expect(done.order(area)).toHaveLength(1);
    expect(site(done).complete).toBe(true);
    expect(done.order({ ...area, monument: true })).toEqual([]);
  });
});
