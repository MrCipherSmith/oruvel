// The guide's last steps in a mission of great works (D_works, D_mission_3): fish, which no flood takes away; a second
// crop, which the painted houses want and the soil rests under; the yards of stone and brick, the yard before the
// quarry, because a quarry with nowhere to put a block stops; and the monument itself. They come after the steps of
// the town (townSteps.ts), because each of them asks for hands that a small town has not.
//
// A step is there only when the mission allows what it asks for, so a later mission takes from it what it has.

import type { ContentDb, MissionSpec, TextKey } from "@rc/content";
import type { SimView } from "@rc/sim-core";
import type { BuildCategoryId, TextParams } from "@rc/ui";

import { crewsShort, siteHoldLine } from "../loop/townWorks";
import type { TownFacts } from "./townFacts";
import { wordsOf } from "./townSteps";

export interface WorksStep {
  readonly id: "jetty" | "lentils" | "stone" | "stair";
  readonly nameKey: TextKey;
  readonly done: boolean;
  readonly lineKey: TextKey;
  readonly lineParams?: TextParams;
  readonly category: BuildCategoryId;
}

/** What bricks and blocks need, in the order in which one is of use to the next. */
const STONE: readonly { readonly id: string; readonly category: BuildCategoryId }[] = [
  { id: "block_yard", category: "stores_trade" }, { id: "chalk_quarry", category: "materials_workshops" }, { id: "silt_yard", category: "materials_workshops" },
  { id: "brickyard", category: "materials_workshops" },
];
const LODGE = "works_lodge";
const FISH = "fishing_jetty";
const SECOND_CROP = "lentils";

export function worksSteps(view: SimView, content: ContentDb, mission: MissionSpec | null, town: Pick<TownFacts, "standing">): WorksStep[] {
  if (content.works === null) return [];
  const { buildings, works } = view;
  const kindOf = (id: string): number => content.buildings.findIndex((kind) => kind.id === id);
  const allowed = (id: string): boolean => kindOf(id) >= 0 && (mission === null || mission.allowedBuildings.includes(kindOf(id)));
  const stands = (id: string): boolean => (town.standing.get(id) ?? 0) > 0;
  const next = (id: string): Pick<WorksStep, "lineKey" | "lineParams"> => {
    const { name, purpose } = wordsOf(content, id);
    return { lineKey: "guide.step.next", lineParams: { building: { key: name }, purpose: { key: purpose } } };
  };
  const steps: WorksStep[] = [];
  if (allowed(FISH)) steps.push({ id: "jetty", nameKey: "guide.works.jetty.name", done: stands(FISH), lineKey: "guide.works.jetty", category: "water_food" });

  const good = content.goods.findIndex(({ id }) => id === SECOND_CROP);
  let choice = false;
  let sown = false;
  for (let slot = 0; slot < buildings.slots; slot++) {
    const crop = buildings.alive[slot] === 1 ? works.crop(slot) : null;
    if (crop === null) continue;
    choice ||= crop.choices.includes(good);
    sown ||= crop.now === good || crop.next === good;
  }
  if (choice) steps.push({ id: "lentils", nameKey: "guide.works.lentils.name", done: sown, lineKey: "guide.works.lentils", category: "water_food" });

  const stone = STONE.filter(({ id }) => allowed(id));
  const missing = stone.find(({ id }) => !stands(id));
  if (stone.length > 0) {
    steps.push({ id: "stone", nameKey: "guide.works.stone.name", done: missing === undefined, category: missing?.category ?? "materials_workshops",
      ...(missing === undefined || missing === stone[0] ? { lineKey: "guide.works.stone" } : next(missing.id)) });
  }

  const goal = mission?.goals.find((one) => one.kind === "monument");
  const monument = goal?.kind === "monument" ? content.buildings[goal.building] : undefined;
  if (monument !== undefined) {
    let done = false;
    // What the site lacks, and whether its crews go without hands, is said here too: it is the one step that a town can wait years for without seeing why.
    let lack: Pick<WorksStep, "lineKey" | "lineParams"> | null = null;
    for (let slot = 0; slot < buildings.slots; slot++) {
      const site = buildings.alive[slot] === 1 ? works.site(slot) : null;
      if (site === null) continue;
      if (site.complete) done = true;
      const hold = site.waitsFor < 0 ? crewsShort(view, content, site) : siteHoldLine(view, content, site);
      if (hold !== null) lack = { lineKey: hold.key, ...(hold.params === undefined ? {} : { lineParams: hold.params }) };
    }
    const params = { building: { key: monument.nameKey } };
    steps.push({ id: "stair", nameKey: "guide.works.stair.name", done, category: "works",
      ...(!stands(LODGE) && allowed(LODGE) ? next(LODGE) : stands(monument.id) ? lack ?? { lineKey: "guide.works.stair.on", lineParams: params } : { lineKey: "guide.works.stair", lineParams: params }) });
  }
  return steps;
}
