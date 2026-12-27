// The golden replay of mission 4 (TST-M2; decision D_mission_4): a town of Dalmuth from its first day to the first trade with
// a boat. It holds what the missions before it have not: routes by land and by river, the rules of what is bought and sold,
// requests taken on, kept and broken, and the valley's share of the purse at the end of every year.
//
// m4-first-boat.replay.json holds the commands of the scripted settler (`pnpm --filter @rc/settler trade-scenes`, seed 5),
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

const FILE = new URL("./m4-first-boat.replay.json", import.meta.url);
const NOTE = "Golden replay 'first boat' of mission 4. The commands are the scripted settler's (tools/settler, trade-scenes, seed 5), recorded once; "
  + "the hashes are written by tests/replays/golden-mission-4.test.ts. Do not edit by hand: regenerate with UPDATE_GOLDEN=1 pnpm replay "
  + "and give the reason in the commit message (TST-M2).";

const content = await loadContentFor("m04_road_keepers_port");
const mission = content.missions[0] as MissionSpec;
const folder = new URL("../../packages/content/data/missions/m04_road_keepers_port/", import.meta.url);
const decoded = decodeMap(readFileSync(new URL("map.json", folder), "utf8"), new Uint8Array(readFileSync(new URL("layers.bin", folder))));
if (!decoded.ok) throw new Error(decoded.detail);
const joined = joinMapForSim(content, decoded.value, mission);
if (!joined.ok) throw new Error(joined.detail);
const { map } = joined.value;

const read = (): ReplayDoc => JSON.parse(readFileSync(FILE, "utf8")) as ReplayDoc;
if (updating) {
  const old = read();
  const now = runReplay(content, map, mission, old);
  for (const refused of now.rejected) console.log(`first boat: ${refused.commandKind} is refused now: ${refused.reason}`);
  const next: ReplayDoc = { ...old, contentVersion: content.dataVersion, finalHash: now.finalHash, checkpoints: now.checkpoints.map(({ tick, actual }) => ({ tick, hash: actual })) };
  writeFileSync(FILE, formatReplay(next, NOTE));
}

describe("golden replay: the first boat at Dalmuth", () => {
  const golden = read();
  const result = runReplay(content, map, mission, golden);

  it("replays to the recorded hash at every checkpoint and at the end, with no command refused", () => {
    expect(result.rejected).toEqual([]);
    expect(result.checkpoints.map((c) => [c.tick, hex(c.actual)])).toEqual(golden.checkpoints.map((c) => [c.tick, hex(c.hash)]));
    expect(hex(result.finalHash)).toBe(hex(golden.finalHash));
    expect(result.contentVersionMatches).toBe(true);
    expect(result.ok).toBe(true);
  });

  it("holds what the missions before have not: both kinds of route, rules of trade, a word kept and one broken, the valley's share", () => {
    const { sim } = result;
    if (sim === null) throw new Error("the replay did not run");
    expect(golden.commands.map((entry) => entry.command.kind)).toEqual(expect.arrayContaining(["openRoute", "setTradePolicy", "answerRequest", "sendRequest"]));
    const { mission: town } = sim.view;
    const open = town.trade()?.routes.filter((route) => route.open) ?? [];
    expect(open.map(({ kind }) => kind).sort()).toEqual(["land", "river"]);
    expect(open.every(({ visits }) => visits > 0)).toBe(true);
    expect(town.word()?.kept).toBeGreaterThan(0);
    expect(town.word()?.broken).toBeGreaterThan(0);
    expect(town.share()?.years).toBeGreaterThan(0);
    expect(sim.debugCheck()).toEqual([]);
  });
});
