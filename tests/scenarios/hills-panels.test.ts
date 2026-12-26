// What the player is told of the rules of the copper hills (D_hill_rules): the panel of a site, a quarry and a school, the cards of
// the Herald, and the words of the knot Many Crafts. Towns of hill-town.ts, read as the game reads them.
import { describe, expect, it } from "vitest";
import type { HeraldMessage } from "../../apps/game/src/herald/herald";
import { createTownWatch } from "../../apps/game/src/herald/watch";
import { createTownBuildings } from "../../apps/game/src/loop/townBuildings";
import { createTownReader } from "../../apps/game/src/loop/townSample";
import { textCatalogues } from "../../packages/content/src/index";
import type { MissionSpec } from "../../packages/content/src/index";
import { hillTexts } from "../../packages/content/src/hillsSet";
import type { Command } from "../../packages/sim-core/src/index";
import { slotAt } from "./dsl";
import type { Point } from "./dsl";
import { SPOT, days, hillTown, hills, put } from "./hill-town";
import { TICKS_PER_YEAR } from "./town";
import type { Town } from "./town";

const mission = hills.missions[0] as MissionSpec;
const keysIn = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.flatMap(keysIn);
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([name, inner]) => (/^(key|\w+Key)$/.test(name) && typeof inner === "string" ? [inner] : keysIn(inner)));
};
/** Keys that one of the two languages has no words for. */
const unwritten = (value: unknown): string[] => [...new Set(keysIn(value))].filter((key) => (["ru", "en"] as const).some((language) => {
  const texts = { ...textCatalogues[language], ...hillTexts[language] };
  return texts[key] === undefined && texts[`${key}.other`] === undefined;
}));
const fill = (spot: Point, good: string): Command => ({ kind: "devFillStorage", x: spot[0], y: spot[1], good });
const panel = (town: Town, spot: Point) => {
  const slot = slotAt(town.view, spot[0], spot[1]);
  const kind = hills.buildings[town.view.buildings.kind[slot] as number];
  if (kind === undefined) throw new Error("nothing stands there");
  const read = createTownBuildings(town.view, hills, mission, () => null);
  const report = town.view.buildings.report(slot);
  return { using: read.using(slot), ground: read.ground(slot), reason: read.reason(slot, kind, report === null ? null : { key: report }) };
};
/** Everything the Herald says in so many days. */
function told(town: Town, count: number): HeraldMessage[] {
  const watch = createTownWatch({ view: town.view, content: hills });
  const out: HeraldMessage[] = [];
  for (let tick = 0; tick < days(count); tick++) out.push(...watch.events(town.sim.step().events), ...watch.look());
  return out;
}

describe("the panel", () => {
  it("of a site says how much lies there and for how long, that it runs low, and that a thicket grows back", () => {
    const town = hillTown([put("copper_diggings", SPOT.diggings), put("wood_camp", SPOT.camp)]);
    const rich = panel(town, SPOT.diggings);
    expect(rich.ground).toEqual({ key: "town.ground.left", params: { good: { key: "good.copper_ore.name" }, units: 120, years: { key: "town.ground.years", count: 1 } } });
    town.run(days(9));
    const low = panel(town, SPOT.diggings);
    expect(low.ground?.key).toBe("town.ground.low");
    const thicket = panel(town, SPOT.camp);
    expect([thicket.ground?.key, thicket.using]).toEqual(["town.ground.grows", undefined]);
    expect(unwritten([rich, low, thicket])).toEqual([]);
  });

  it("of a quarry and a school names what is missing, what it does to the work and what helps", () => {
    const town = hillTown([put("granite_quarry", SPOT.quarry), put("cord_school", SPOT.school)]);
    town.run(days(3));
    const quarry = panel(town, SPOT.quarry);
    expect(quarry).toMatchObject({
      using: { goodKey: "good.tools.name", units: 0, room: 2 },
      reason: { key: "town.hills.slowly", params: { percent: 40, good: { key: "good.tools.name" }, help: { key: "town.craft.build", params: { building: { key: "building.coppersmith.name" } } } } },
    });
    const school = panel(town, SPOT.school);
    expect(school.reason).toMatchObject({ key: "town.hills.plainly", params: { help: { key: "town.craft.build", params: { building: { key: "building.cord_maker.name" } } } } });
    expect(unwritten([quarry, school])).toEqual([]);
    const fed = hillTown([put("granite_quarry", SPOT.quarry), put("goods_yard", SPOT.yard), fill(SPOT.yard, "tools")]);
    fed.run(days(20));
    expect(panel(fed, SPOT.quarry)).toMatchObject({ reason: null, using: { room: 2 } });
  });
});

describe("the Herald", () => {
  it("tells once of a bed that runs low and once that it is empty, and of a quarry that waits for tools", () => {
    const town = hillTown([put("copper_diggings", SPOT.diggings), put("wood_camp", SPOT.camp), put("goods_yard", SPOT.yard), put("granite_quarry", SPOT.quarry)]);
    const said = told(town, (TICKS_PER_YEAR / days(1)) * 2);
    const of = (topic: string): HeraldMessage[] => said.filter((message) => message.topic === topic);
    expect(of("own.craft.low").map(({ adviceKey }) => adviceKey)).toEqual(["herald.own.craft.ground.advice"]);
    // The thicket is cut bare again and again; that is said once.
    expect(of("own.craft.empty").map(({ adviceKey }) => adviceKey).sort()).toEqual(["herald.own.craft.grows.advice", "herald.own.craft.ground.advice"].sort());
    expect(of("own.craft.noSupply").length).toBe(1);
    expect(of("own.craft.noSupply")[0]).toMatchObject({ textParams: { building: { key: "building.granite_quarry.name" }, good: { key: "good.tools.name" } }, adviceKey: "town.craft.build" });
    expect(unwritten(said.filter(({ topic }) => topic.startsWith("own.craft")))).toEqual([]);
  });
});

describe("the crown", () => {
  it("says what Many Crafts asks, how many there are and what helps", () => {
    const town = hillTown([put("copper_diggings", SPOT.diggings), put("coppersmith", SPOT.smith)]);
    town.run(days(60));
    const sample = createTownReader({ view: town.view, content: hills, mission, picture: () => null })();
    const knot = sample?.crown?.strands.flatMap(({ knots }) => knots).find(({ nameKey }) => nameKey === "knot.many_crafts.name");
    expect(knot).toMatchObject({ ask: { key: "council.ask.crafts", params: { kinds: 5 } }, figure: { key: "council.figure.crafts", params: { target: 5 } } });
    expect(unwritten(knot)).toEqual([]);
  });
});
