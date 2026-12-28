// The golden replay of mission 5 (TST-M2; decision D_mission_5): a town of Orrin Marsh from its first day to its second thin flood
// on end. It holds what the missions before it have not: groves that grow for years before they bear, food kept back, silt on
// the fields, three Keepers at once, and the pair of thin years.
//
// m5-thin-years.replay.json holds the commands of the scripted settler (`pnpm --filter @rc/settler marsh-scenes`, seed 1),
// as they were given once. They are the record: when a rule changes on purpose, `UPDATE_GOLDEN=1 pnpm replay` plays the same
// commands under the new rules and writes the new hashes, and says so when one of them is refused now. The reason goes into
// README.md and into the commit message.
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadContentFor } from "../../packages/content/src/index";
import type { MissionSpec } from "../../packages/content/src/index";
import { decodeMap, joinMapForSim } from "../../packages/map-tools/src/index";
import { runReplay } from "../../packages/sim-core/src/index";
import type { ReplayDoc } from "../../packages/sim-core/src/index";
import { hex } from "../scenarios/dsl";
import { formatReplay, updating } from "./replay-file";

const FILE = new URL("./m5-thin-years.replay.json", import.meta.url);
const NOTE = "Golden replay 'thin years' of mission 5. The commands are the scripted settler's (tools/settler, marsh-scenes, seed 1), recorded once; "
  + "the hashes are written by tests/replays/golden-mission-5.test.ts. Do not edit by hand: regenerate with UPDATE_GOLDEN=1 pnpm replay "
  + "and give the reason in the commit message (TST-M2).";

const content = await loadContentFor("m05_thin_water");
const mission = content.missions[0] as MissionSpec;
const folder = new URL("../../packages/content/data/missions/m05_thin_water/", import.meta.url);
const decoded = decodeMap(readFileSync(new URL("map.json", folder), "utf8"), new Uint8Array(readFileSync(new URL("layers.bin", folder))));
if (!decoded.ok) throw new Error(decoded.detail);
const joined = joinMapForSim(content, decoded.value, mission);
if (!joined.ok) throw new Error(joined.detail);
const { map } = joined.value;

const read = (): ReplayDoc => JSON.parse(readFileSync(FILE, "utf8")) as ReplayDoc;
if (updating) {
  const old = read();
  const now = runReplay(content, map, mission, old);
  for (const refused of now.rejected) console.log(`thin years: ${refused.commandKind} is refused now: ${refused.reason}`);
  const next: ReplayDoc = { ...old, contentVersion: content.dataVersion, finalHash: now.finalHash, checkpoints: now.checkpoints.map(({ tick, actual }) => ({ tick, hash: actual })) };
  writeFileSync(FILE, formatReplay(next, NOTE));
}

describe("golden replay: the thin years of Orrin Marsh", () => {
  const golden = read();
  const result = runReplay(content, map, mission, golden);

  it("replays to the recorded hash at every checkpoint and at the end, with no command refused", () => {
    expect(result.rejected).toEqual([]);
    expect(result.checkpoints.map((c) => [c.tick, hex(c.actual)])).toEqual(golden.checkpoints.map((c) => [c.tick, hex(c.hash)]));
    expect(hex(result.finalHash)).toBe(hex(golden.finalHash));
    expect(result.contentVersionMatches).toBe(true);
    expect(result.ok).toBe(true);
  });

  it("holds what the missions before have not: young groves, food kept back, silt for the fields, three of the four Keepers, the pair of thin floods", () => {
    const { sim } = result;
    if (sim === null) throw new Error("the replay did not run");
    expect(golden.commands.map((entry) => entry.command.kind)).toEqual(expect.arrayContaining(["setReserve", "setSiltFirst", "setPlotCrop"]));
    const { buildings, mission: town, works } = sim.view;
    const slots = Array.from({ length: buildings.slots }, (_, slot) => slot).filter((slot) => buildings.alive[slot] === 1);
    expect(slots.some((slot) => buildings.producer(slot)?.grove?.bears === false)).toBe(true);
    expect(slots.map((slot) => content.buildings[buildings.kind[slot] ?? -1]?.id)).toEqual(expect.arrayContaining(["silt_yard", "date_grove", "shrine_ummelu", "shrine_kesti", "shrine_dovar"]));
    expect(works.fieldsFirst).toBe(true);
    expect(works.reserves()?.units).toBeGreaterThan(0);
    expect(town.keepers()).toHaveLength(4);
    expect(sim.debugCheck()).toEqual([]);
  });
});
