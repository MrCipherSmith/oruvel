// Mission 4's own town (decision D_mission_4), out of the kept town of the fixtures: what the knot of trade routes asks, and
// what the guide says of trade. Both are asked of the mission's real data, so a change of its file is seen here.
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { tradeSteps, wordStep } from "../../apps/game/src/guide/tradeSteps";
import { loadContentFor, loadTextsFor, textCatalogues } from "../../packages/content/src/index";
import type { ContentDb, MissionSpec } from "../../packages/content/src/index";
import { loadMission2Content } from "../../packages/content/src/mission2";
import { detectCompression, openForTools } from "../../packages/save/src/index";
import { loadSim } from "../../packages/sim-core/src/index";
import type { Sim } from "../../packages/sim-core/src/index";

type Doc = ReturnType<Sim["serialize"]>;
let content: ContentDb;
let mission: MissionSpec;
let kept: Doc;

beforeAll(async () => {
  content = await loadContentFor("m04_road_keepers_port");
  mission = content.missions[0] as MissionSpec;
  const opened = await openForTools(new Uint8Array(readFileSync(new URL("../../packages/save/fixtures/v21-mission-4.rcsave", import.meta.url))), { compression: detectCompression() });
  if (!opened.ok) throw new Error(opened.detail);
  kept = opened.value.doc;
});

/** The kept town, with numbers of its routes changed by name. */
function town(change: (partner: string, set: (name: string, value: number) => void) => void = () => undefined, more: (doc: Doc) => void = () => undefined): Sim {
  const doc = structuredClone(kept);
  const { names, routes } = doc.systems.trade;
  for (const route of routes) {
    change(route.partner, (name, value) => {
      const at = names.indexOf(name);
      if (at < 0) throw new Error(`test: no number "${name}"`);
      route.numbers[at] = value;
    });
  }
  more(doc);
  return loadSim(content, doc);
}

describe("the knot Open Road", () => {
  const knot = (sim: Sim) => {
    const index = content.strands?.knots.findIndex(({ id }) => id === "open_road") ?? -1;
    const found = sim.view.mission.strands().flatMap((strand) => strand.knots).find((one) => one.knot === index);
    if (found === undefined) throw new Error("test: the mission has no such knot");
    return found;
  };
  const today = (): number => Math.floor(kept.city.tick / content.calendar.ticksPerDay);
  const YEAR = 240;

  it("holds while goods moved on two routes within the year, and not for a day longer", () => {
    expect(content.calendar.daysPerMonth * content.calendar.months.length).toBe(YEAR);
    const traded = (daysAgo: number): Sim => town((partner, set) => {
      if (partner === "hollow_of_imrel") set("lastTradeDay", today() + 1 - daysAgo);
      if (partner === "upper_nabet") set("lastTradeDay", today() + 1);
    });
    expect(knot(traded(YEAR - 1))).toMatchObject({ holds: true, value: 2, bound: 2, hold: null });
    expect(knot(traded(YEAR))).toMatchObject({ holds: false, value: 1, hold: "quietRoutes" });
  });

  it("asks for a second route where only one is open", () => {
    const one = town((partner, set) => {
      set("lastTradeDay", partner === "hollow_of_imrel" ? today() : 0);
      if (partner === "upper_nabet") for (const name of ["open", "openedDay", "here", "arrived", "traded", "waiting", "callerPlusOne"]) set(name, 0);
    });
    expect(knot(one)).toMatchObject({ holds: false, value: 1, hold: "fewRoutes" });
  });

  it("is laid over the crown only where there are routes", () => {
    expect(loadMission2Content().strands?.knots.map(({ id }) => id)).not.toContain("open_road");
  });
});

describe("the guide's steps of trade", () => {
  const steps = (sim: Sim, standing: readonly string[]) => tradeSteps(sim.view, content, mission, { standing: new Map(standing.map((id) => [id, 1])) });
  const closed = (): Sim => town((_partner, set) => { for (const name of ["open", "openedDay", "here", "arrived", "traded", "waiting", "callerPlusOne", "lastTradeDay"]) set(name, 0); }, (doc) => { doc.systems.trade.policies = []; });

  it("ask for the rest, a route and a rule, in this order, and name the cheapest partner", () => {
    const list = steps(closed(), []);
    expect(list.map(({ id, done }) => [id, done])).toEqual([["receive", false], ["route", false], ["goods", false]]);
    expect(list[0]).toMatchObject({ lineParams: { building: { key: "building.caravan_rest.name" } } });
    expect(list[1]).toMatchObject({ page: "trade", lineParams: { place: { key: "place.karsh_heights.name" }, rings: { count: 300 } } });
  });

  it("are done in a town that trades, a dock alone being enough for the first", () => {
    expect(steps(town(), ["river_dock"]).map(({ done }) => done)).toEqual([true, true, true]);
  });

  it("count the promises kept against the goal", () => {
    const { view } = town();
    const kept2 = view.mission.word()?.kept ?? 0;
    expect(wordStep(view, mission)).toMatchObject({ id: "word", done: kept2 >= 2, page: "requests", lineParams: { kept: kept2, target: 2 } });
    expect(wordStep(view, { ...mission, goals: [] })).toBeNull();
  });

  it("every change of price says why in both languages", async () => {
    const texts = await Promise.all(["ru", "en"].map(async (language) => (await import(`../../packages/content/text/routes.${language}.json`) as { default: Record<string, string> }).default));
    const changes = content.missions.flatMap((mission) => mission.trade?.priceChanges ?? []);
    expect(changes.length).toBeGreaterThan(0);
    for (const { why } of changes) for (const text of texts) expect(text[`herald.route.price.why.${why}`], why).toBeTruthy();
  });

  it("have their words in both languages", async () => {
    const own = await loadTextsFor(mission.id);
    const said = [...steps(closed(), []), wordStep(town().view, mission)];
    for (const language of ["ru", "en"] as const) {
      const texts: Readonly<Record<string, string>> = { ...textCatalogues[language], ...own[language] };
      for (const step of said) for (const key of [step?.nameKey, step?.lineKey]) expect(texts[key ?? ""], key).toBeTruthy();
    }
  });
});
