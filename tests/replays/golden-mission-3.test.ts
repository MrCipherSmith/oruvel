// The golden replay of mission 3 (TST-M2; decisions D_works, D_mission_3): a town of Tehal from its first day to the
// end of the first stage of the Marker Stair. It holds what missions 1 and 2 have not: fields under three crops, limits on
// a good in a yard, silt and bricks, the works lodge with its seasonal crews, a monument, and the thin year that is sure to come.
//
// m3-first-stage.replay.json holds the commands of the scripted settler (`pnpm --filter @rc/settler works-scenes`, seed 3),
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

const FILE = new URL("./m3-first-stage.replay.json", import.meta.url);
const NOTE = "Golden replay 'first stage' of mission 3. The commands are the scripted settler's (tools/settler, works-scenes, seed 3), recorded once; "
  + "the hashes are written by tests/replays/golden-mission-3.test.ts. Do not edit by hand: regenerate with UPDATE_GOLDEN=1 pnpm replay "
  + "and give the reason in the commit message (TST-M2).";

const content = await loadContentFor("m03_keepers_hill");
const mission = content.missions[0] as MissionSpec;
const folder = new URL("../../packages/content/data/missions/m03_keepers_hill/", import.meta.url);
const decoded = decodeMap(readFileSync(new URL("map.json", folder), "utf8"), new Uint8Array(readFileSync(new URL("layers.bin", folder))));
if (!decoded.ok) throw new Error(decoded.detail);
const joined = joinMapForSim(content, decoded.value, mission);
if (!joined.ok) throw new Error(joined.detail);
const { map } = joined.value;

const read = (): ReplayDoc => JSON.parse(readFileSync(FILE, "utf8")) as ReplayDoc;
if (updating) {
  const old = read();
  const now = runReplay(content, map, mission, old);
  for (const refused of now.rejected) console.log(`first stage: ${refused.commandKind} is refused now: ${refused.reason}`);
  const next: ReplayDoc = { ...old, contentVersion: content.dataVersion, finalHash: now.finalHash, checkpoints: now.checkpoints.map(({ tick, actual }) => ({ tick, hash: actual })) };
  writeFileSync(FILE, formatReplay(next, NOTE));
}

describe("golden replay: the first stage of the Marker Stair", () => {
  const golden = read();
  const result = runReplay(content, map, mission, golden);

  it("replays to the recorded hash at every checkpoint and at the end, with no command refused", () => {
    expect(result.rejected).toEqual([]);
    expect(result.checkpoints.map((c) => [c.tick, hex(c.actual)])).toEqual(golden.checkpoints.map((c) => [c.tick, hex(c.hash)]));
    expect(hex(result.finalHash)).toBe(hex(golden.finalHash));
    expect(result.contentVersionMatches).toBe(true);
    expect(result.ok).toBe(true);
  });

  it("holds what missions 1 and 2 have not: three crops, limits, a lodge with its crews and a stage done", () => {
    const { sim } = result;
    if (sim === null) throw new Error("the replay did not run");
    expect(golden.commands.map((entry) => entry.command.kind)).toEqual(expect.arrayContaining(["setPlotCrop", "setGoodPolicy"]));
    const { buildings, works } = sim.view;
    const slots = Array.from({ length: buildings.slots }, (_, slot) => slot).filter((slot) => buildings.alive[slot] === 1);
    const crops = new Set(slots.map((slot) => works.crop(slot)?.now).filter((good) => good !== undefined).map((good) => content.goods[good]?.id));
    expect([...crops].sort()).toEqual(["barley", "lentils", "sesame"]);
    expect(slots.map((slot) => works.site(slot)?.stage).filter((stage) => stage !== undefined)).toEqual([1]);
    expect(slots.some((slot) => (works.lodge(slot)?.crews.length ?? 0) >= 3)).toBe(true);
    expect(sim.debugCheck()).toEqual([]);
  });
});
