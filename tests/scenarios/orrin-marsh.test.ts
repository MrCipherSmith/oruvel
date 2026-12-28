// Mission 5's own town (decision D_mission_5), out of the kept town of the fixtures: what the guide says of thrift.
// It is asked of the mission's real data, so a change of its file is seen here.
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { thriftSteps } from "../../apps/game/src/guide/thriftSteps";
import { loadContentFor, loadTextsFor, textCatalogues } from "../../packages/content/src/index";
import type { ContentDb, MissionSpec } from "../../packages/content/src/index";
import { detectCompression, openForTools } from "../../packages/save/src/index";
import { loadSim } from "../../packages/sim-core/src/index";
import type { Sim } from "../../packages/sim-core/src/index";

let content: ContentDb;
let mission: MissionSpec;
let kept: ReturnType<Sim["serialize"]>;

beforeAll(async () => {
  content = await loadContentFor("m05_thin_water");
  mission = content.missions[0] as MissionSpec;
  const opened = await openForTools(new Uint8Array(readFileSync(new URL("../../packages/save/fixtures/v21-mission-5.rcsave", import.meta.url))), { compression: detectCompression() });
  if (!opened.ok) throw new Error(opened.detail);
  kept = opened.value.doc;
});

const town = (): Sim => loadSim(content, structuredClone(kept));
const steps = (sim: Sim, standing: readonly string[]) => thriftSteps(sim.view, content, mission, { standing: new Map(standing.map((id) => [id, 1])) });
const give = (sim: Sim, command: Parameters<Sim["enqueue"]>[0]): void => {
  expect(sim.enqueue(command)).toMatchObject({ queued: true });
  expect(sim.applyCommands().rejected).toEqual([]);
};
const ALL = ["date_grove", "silt_yard", "drying_floor"];

describe("the guide's steps of thrift", () => {
  it("are all done in a town that lives by them, in the order in which waiting costs the most", () => {
    expect(steps(town(), ALL).map(({ id, done }) => [id, done])).toEqual([["grove", true], ["reserve", true], ["silt", true], ["dry", true]]);
  });

  it("name the building that is missing", () => {
    const list = steps(town(), []);
    expect(list.map(({ id, done }) => [id, done])).toEqual([["grove", false], ["reserve", true], ["silt", false], ["dry", false]]);
    expect(list[0]).toMatchObject({ lineKey: "guide.thrift.grove", lineParams: { building: { key: "building.date_grove.name" } } });
    expect(list[2]).toMatchObject({ lineKey: "guide.step.next", lineParams: { building: { key: "building.marsh_silt_yard.name" } } });
    expect(list[3]).toMatchObject({ lineKey: "guide.step.next", lineParams: { building: { key: "building.drying_floor.name" } } });
  });

  it("ask for food kept back, and for the silt to go to the fields once a yard gathers it", () => {
    const sim = town();
    const { buildings, works } = sim.view;
    for (let slot = 0; slot < buildings.slots; slot++) {
      const x = buildings.x[slot] ?? 0;
      const y = buildings.y[slot] ?? 0;
      if (buildings.alive[slot] === 1 && content.buildings[buildings.kind[slot] ?? -1]?.id === "granary") give(sim, { kind: "setReserve", x, y, units: 0 });
    }
    expect(works.reserves()?.units).toBe(0);
    give(sim, { kind: "setSiltFirst", fields: false });
    const list = steps(sim, ALL);
    expect(list.map(({ id, done }) => [id, done])).toEqual([["grove", true], ["reserve", false], ["silt", false], ["dry", true]]);
    expect(list[2]).toMatchObject({ lineKey: "guide.thrift.silt", page: "stores" });
  });

  it("have words in both languages", async () => {
    const own = await loadTextsFor(mission.id);
    const said = [...steps(town(), []), ...steps(town(), ALL)];
    for (const language of ["ru", "en"] as const) {
      const texts: Readonly<Record<string, string>> = { ...textCatalogues[language], ...own[language] };
      for (const { nameKey, lineKey } of said) for (const key of [nameKey, lineKey]) expect(texts[key], key).toBeTruthy();
    }
  });
});
