// Every text key the simulation core can emit exists in both message catalogues (SIM-M11).
import { describe, expect, it } from "vitest";
import { loadBaseContent, missingTextKeys, textCatalogues } from "../../packages/content/src/index";
import {
  BUILDING_REPORTS, CART_BLOCKS, INPUT_BLOCKS, OUTPUT_BLOCKS, HOUSE_NEEDS, PLACEMENT_WARNINGS, SUPPLY_BLOCKS, LEDGER_LINES, LOAD_ERROR_CODES, REJECT_REASONS, REPLAY_PROBLEMS, ROUTE_FAIL_REASONS, createSim,
} from "../../packages/sim-core/src/index";
import { keeperTexts } from "../../packages/content/src/keepersSet";
import { bridgeTexts } from "../../packages/content/src/bridgeSet";
import { dovarTexts } from "../../packages/content/src/dovarSet";
import { routeTexts } from "../../packages/content/src/routesSet";
import { SANDBOX_MISSION, mapFromRows } from "./dsl";

describe("text keys emitted by the core", () => {
  const keys = [...REJECT_REASONS, ...LOAD_ERROR_CODES, ...REPLAY_PROBLEMS, ...ROUTE_FAIL_REASONS, ...BUILDING_REPORTS, ...HOUSE_NEEDS, ...LEDGER_LINES, ...CART_BLOCKS, ...SUPPLY_BLOCKS, ...INPUT_BLOCKS, ...OUTPUT_BLOCKS, ...PLACEMENT_WARNINGS];

  it("are present in the Russian and English catalogues", () => {
    // What only a town with Keepers or with routes can answer comes with catalogues of their own.
    for (const language of ["ru", "en"] as const) expect(missingTextKeys({ ...textCatalogues[language], ...keeperTexts[language], ...dovarTexts[language], ...bridgeTexts[language], ...routeTexts[language] }, keys)).toEqual([]);
  });

  it("are keys, not sentences", () => {
    for (const key of keys) expect(key).toMatch(/^[a-z]+(\.[a-zA-Z]+)+$/);
  });

  it("the texts for the events of fire, goals, victory and developer commands, and the goal labels, are in both catalogues", () => {
    const texts = [
      "event.fire.riskMarked", "event.fire.started", "event.fire.spread", "event.fire.out", "event.fire.burnt", "event.building.rebuilt",
      "event.goal.met", "event.goal.lost", "event.mission.won", "event.mission.stayAndGovern", "event.mission.moveOn", "event.dev.used",
      "goal.population.label", "goal.stock.label", "goal.foodStock.label", "goal.housingTier.label", "goal.funds.label", "goal.promisesKept.label",
    ];
    expect(missingTextKeys(textCatalogues.ru, texts)).toEqual([]);
    expect(missingTextKeys(textCatalogues.en, texts)).toEqual([]);
  });

  it("the name of the frozen map of mission 1 is in both catalogues", () => {
    const mission = loadBaseContent().missions.find((m) => m.id === "m01_first_furrow");
    const key = `map.${String(mission?.mapId)}.name`;
    expect(key).toBe("map.naveth.name");
    expect(missingTextKeys(textCatalogues.ru, [key])).toEqual([]);
    expect(missingTextKeys(textCatalogues.en, [key])).toEqual([]);
  });

  it("the names of the flood strengths shown by the view are in both catalogues", () => {
    const sim = createSim(loadBaseContent(), mapFromRows("flood-names", ["..f~"]), SANDBOX_MISSION, 1);
    const names = sim.view.flood.strengths.map((strength) => strength.nameKey);
    expect(names.length).toBe(5);
    expect(missingTextKeys(textCatalogues.ru, names)).toEqual([]);
    expect(missingTextKeys(textCatalogues.en, names)).toEqual([]);
  });
});
