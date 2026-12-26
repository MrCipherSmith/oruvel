// The golden replay of mission 2 (TST-M2): the first year and a half of a town that pays its own
// way, on the mission's own map and data. It crosses the turn of a year and holds what mission 1 has
// not: workshops, goods, a yearly order that is taken on and sent, the hall, tax and wages, and a loan.
//
// m2-first-order.replay.json holds the commands of the scripted settler (tools/settler, seed 1), as they
// were given once. They are the record: when a rule changes on purpose, `UPDATE_GOLDEN=1 pnpm replay`
// plays the same commands under the new rules and writes the new hashes, and says so when one of them is
// refused now. The reason goes into README.md and into the commit message.
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadContentFor } from "../../packages/content/src/index";
import type { MissionSpec } from "../../packages/content/src/index";
import { decodeMap, joinMapForSim } from "../../packages/map-tools/src/index";
import { runReplay } from "../../packages/sim-core/src/index";
import type { ReplayDoc } from "../../packages/sim-core/src/index";
import { hex } from "../scenarios/dsl";
import { formatReplay, updating } from "./replay-file";

const FILE = new URL("./m2-first-order.replay.json", import.meta.url);
const NOTE = "Golden replay 'first order' of mission 2. The commands are the scripted settler's (tools/settler, seed 1), recorded once; "
  + "the hashes are written by tests/replays/golden-mission-2.test.ts. Do not edit by hand: regenerate with UPDATE_GOLDEN=1 pnpm replay "
  + "and give the reason in the commit message (TST-M2).";

const content = await loadContentFor("m02_clay_and_reed");
const mission = content.missions[0] as MissionSpec;
const folder = new URL("../../packages/content/data/missions/m02_clay_and_reed/", import.meta.url);
const decoded = decodeMap(readFileSync(new URL("map.json", folder), "utf8"), new Uint8Array(readFileSync(new URL("layers.bin", folder))));
if (!decoded.ok) throw new Error(decoded.detail);
const joined = joinMapForSim(content, decoded.value, mission);
if (!joined.ok) throw new Error(joined.detail);
const { map } = joined.value;

const read = (): ReplayDoc => JSON.parse(readFileSync(FILE, "utf8")) as ReplayDoc;
if (updating) {
  const old = read();
  const now = runReplay(content, map, mission, old);
  for (const refused of now.rejected) console.log(`first order: ${refused.commandKind} is refused now: ${refused.reason}`);
  const next: ReplayDoc = { ...old, contentVersion: content.dataVersion, finalHash: now.finalHash, checkpoints: now.checkpoints.map(({ tick, actual }) => ({ tick, hash: actual })) };
  writeFileSync(FILE, formatReplay(next, NOTE));
}

describe("golden replay: the first order of mission 2", () => {
  const golden = read();
  const result = runReplay(content, map, mission, golden);

  it("replays to the recorded hash at every checkpoint and at the end, with no command refused", () => {
    for (const checkpoint of result.checkpoints) {
      console.log(`first order  tick ${String(checkpoint.tick).padStart(5)}  ${hex(checkpoint.actual)}  ${checkpoint.actual === checkpoint.expected ? "ok" : `EXPECTED ${hex(checkpoint.expected)}`}`);
    }
    expect(result.rejected).toEqual([]);
    expect(result.checkpoints.map((c) => [c.tick, hex(c.actual)])).toEqual(golden.checkpoints.map((c) => [c.tick, hex(c.hash)]));
    expect(hex(result.finalHash)).toBe(hex(golden.finalHash));
    expect(result.contentVersionMatches).toBe(true);
    expect(result.ok).toBe(true);
  });

  it("holds what mission 1 has not: a year's turn, an order taken on and sent, baskets, tax and wages, and a gift from home", () => {
    const { sim } = result;
    if (sim === null) throw new Error("the replay did not run");
    const { ticksPerDay, daysPerMonth, months } = content.calendar;
    expect(golden.endTick).toBeGreaterThan(ticksPerDay * daysPerMonth * months.length);
    expect(golden.commands.map((entry) => entry.command.kind)).toEqual(expect.arrayContaining(["answerWareOrder", "sendWareOrder"]));
    const { view } = sim;
    const line = (name: string): number => { const row = view.ledger().lines.find((entry) => entry.line === name); return (row?.thisYear ?? 0) + (row?.lastYear ?? 0); };
    expect(line("ledger.orders")).toBeGreaterThan(0);
    expect(line("ledger.tax")).toBeGreaterThan(0);
    expect(line("ledger.wages")).toBeLessThan(0);
    expect(view.goodsBook().some((row) => content.goods[row.good]?.id === "baskets" && row.stored + row.made > 0)).toBe(true);
    // The caravan from Naveth has called in Sprout and in Thresh, and its first sack was a gift (D_naveth_caravan).
    expect(sim.serialize().systems.visitors.callers[0]).toMatchObject({ giftGiven: 1 });
    expect(sim.debugCheck()).toEqual([]);
  });

  it("negative check: another first answer to the order breaks the hash", () => {
    const commands = golden.commands.map((entry) => (entry.command.kind === "answerWareOrder" ? { ...entry, command: { ...entry.command, answer: "none" as const } } : entry));
    expect(runReplay(content, map, mission, { ...golden, commands }).ok).toBe(false);
  });
});
