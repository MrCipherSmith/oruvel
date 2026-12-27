// The word that the crews of a great work go without hands (D_hands_for_the_stair): it names what to move in the order of work,
// it is there only while that would help, and it goes when it is followed. The town is a real one (peopledTown): in a sandbox everybody has hands.
import { describe, expect, it } from "vitest";
import { worksSteps } from "../../apps/game/src/guide/worksSteps";
import { siteHoldLine } from "../../apps/game/src/loop/townWorks";
import en from "../../packages/content/text/works.en.json";
import ru from "../../packages/content/text/works.ru.json";
import type { Command } from "../../packages/sim-core/src/index";
import { placeBuilding, slotAt } from "./dsl";
import type { Town } from "./town";
import { FAR_STAIR, easy3, give, mission3, peopledTown, run } from "./works-town";

const LINE = { key: "works.hold.crewsShort", params: { sector: { key: "labour.sector.monument_works.name" }, over: { key: "labour.sector.workshops.name" } }, showMe: { page: "hands" } };
const stair = placeBuilding("marker_stair", ...FAR_STAIR);
const LODGE = [34, 9] as const;
const lodge = placeBuilding("works_lodge", ...LODGE);
const looms = [22, 26].map((x) => placeBuilding("basket_weaver", x, 9));

/** A town whose looms and fields leave the crews of its stair nobody, with the first bricks brought. */
const poor = (people: number): Town => {
  const town = give(peopledTown(people, [lodge, stair, ...looms]), FAR_STAIR, "bricks", 30, easy3);
  run(town, 2);
  return town;
};
const line = (town: Town) => {
  const site = town.view.works.site(slotAt(town.view, ...FAR_STAIR));
  if (site === null) throw new Error("no stair");
  return siteHoldLine(town.view, easy3, site);
};
const ORDER = easy3.labour.sectors.map(({ id }) => id);
const raised: Command = { kind: "setSectorOrder", order: ORDER.flatMap((id) => (id === "monument_works" ? [] : id === "workshops" ? ["monument_works", id] : [id])) };
const crew = (town: Town): number => town.view.buildings.workers(slotAt(town.view, ...LODGE));

describe("the crews go without hands", () => {
  // The first number of people with which the looms have hands and the lodge has too few.
  const people = [60, 80, 100, 120, 140, 160, 180, 200].find((count) => line(poor(count))?.key === LINE.key) ?? 0;

  it("and the panel and the guide say which work to move above which", () => {
    const town = poor(people);
    expect(line(town)).toEqual(LINE);
    const guide = worksSteps(town.view, easy3, mission3, { standing: new Map([["works_lodge", 1], ["marker_stair", 1]]) });
    expect(guide.find(({ id }) => id === "stair")).toMatchObject({ lineKey: LINE.key, lineParams: LINE.params });
  });

  it("who follows the word gets hands for the crews and does not hear it again", () => {
    const town = poor(people);
    const before = crew(town);
    expect(town.order(raised)).toEqual([]);
    run(town, 2);
    expect(crew(town)).toBeGreaterThan(before);
    expect(line(town)?.key).not.toBe(LINE.key);
  });

  it("nothing of it is said of a paused site, nor where nobody lacks", () => {
    const town = poor(people);
    expect(town.order({ kind: "pauseSite", x: FAR_STAIR[0], y: FAR_STAIR[1], paused: true })).toEqual([]);
    expect(line(town)?.key).toBe("works.hold.paused");
    expect(line(poor(300))?.key).not.toBe(LINE.key);
  });

  it("has its words in both languages", () => {
    for (const texts of [ru, en] as Record<string, string>[]) for (const key of [LINE.key, "book.works.5"]) expect(texts[key], key).toBeDefined();
  });
});
