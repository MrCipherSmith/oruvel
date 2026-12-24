// Golden replays (TST-M2): recorded command logs with the hashes they must reproduce.
// `pnpm replay` runs this file and prints the checkpoint hashes.
//
// m0-first-streets.replay.json was recorded from the script in
// tests/scenarios/first-streets.ts. A rule change that is MEANT to alter the result
// regenerates the file in the same change, with the reason in the commit message:
//
//     UPDATE_GOLDEN=1 pnpm replay
//
// Negative checks. The golden hash must break when a rule constant changes. That is tested
// here on every run with altered copies of the data ("a changed rule constant breaks the
// golden hash"), and was done once by hand on the data file itself; see README.md.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileContent, loadBaseContent, rawBaseContent } from "../../packages/content/src/index";
import type { RawContent } from "../../packages/content/src/index";
import { runReplay } from "../../packages/sim-core/src/index";
import type { ReplayDoc } from "../../packages/sim-core/src/index";
import { SANDBOX_MISSION, hex } from "../scenarios/dsl";
import { FIRST_STREETS_TICKS, firstStreets, firstStreetsMap } from "../scenarios/first-streets";

const GOLDEN_FILE = new URL("./m0-first-streets.replay.json", import.meta.url);
const NOTE = "Golden replay 'first streets' (M0-09). Recorded from tests/scenarios/first-streets.ts by "
  + "tests/replays/golden.test.ts. Do not edit by hand: regenerate with UPDATE_GOLDEN=1 pnpm replay "
  + "and give the reason in the commit message (TST-M2).";

/** One command per line, so that a regenerated file gives a readable diff. */
function formatReplay(replay: ReplayDoc): string {
  const lines = [
    "{",
    `  "_note": ${JSON.stringify(NOTE)},`,
    `  "format": ${JSON.stringify(replay.format)},`,
    `  "version": ${String(replay.version)},`,
    `  "contentVersion": ${JSON.stringify(replay.contentVersion)},`,
    `  "mapId": ${JSON.stringify(replay.mapId)},`,
    `  "missionId": ${JSON.stringify(replay.missionId)},`,
    `  "seed": ${String(replay.seed)},`,
    `  "endTick": ${String(replay.endTick)},`,
    `  "finalHash": ${String(replay.finalHash)},`,
    `  "finalHashHex": ${JSON.stringify(hex(replay.finalHash))},`,
    "  \"checkpoints\": [",
    replay.checkpoints.map((c) => `    ${JSON.stringify(c)}`).join(",\n"),
    "  ],",
    "  \"commands\": [",
    replay.commands.map((c) => `    ${JSON.stringify(c)}`).join(",\n"),
    "  ]",
    "}",
    "",
  ];
  return lines.join("\n");
}

const updating = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env["UPDATE_GOLDEN"] === "1";
if (updating) {
  writeFileSync(GOLDEN_FILE, formatReplay(firstStreets().run(FIRST_STREETS_TICKS).toReplay()));
  console.log(`golden replay regenerated: ${GOLDEN_FILE.pathname}`);
}

const content = loadBaseContent();
const map = firstStreetsMap();

function loadGolden(): ReplayDoc {
  if (!existsSync(GOLDEN_FILE)) throw new Error("golden replay file is missing; run UPDATE_GOLDEN=1 pnpm replay");
  return JSON.parse(readFileSync(GOLDEN_FILE, "utf8")) as ReplayDoc;
}

/** The shipped data with one value changed. */
function altered(change: (raw: { calendar: Record<string, unknown>; walkers: Record<string, unknown>; buildings: { kinds: Record<string, unknown>[] } }) => void): RawContent {
  const copy = structuredClone({
    calendar: rawBaseContent.calendar as Record<string, unknown>,
    walkers: rawBaseContent.walkers[0] as Record<string, unknown>,
    buildings: rawBaseContent.buildings[0] as { kinds: Record<string, unknown>[] },
  });
  change(copy);
  return { ...rawBaseContent, calendar: copy.calendar, walkers: [copy.walkers], buildings: [copy.buildings] };
}

describe("golden replay: first streets", () => {
  const golden = loadGolden();

  it("is a short tier-1 replay recorded with the current content", () => {
    expect(golden.format).toBe("rcreplay");
    expect(golden.endTick).toBe(FIRST_STREETS_TICKS);
    expect(golden.endTick).toBeLessThanOrEqual(5000);
    expect(golden.contentVersion).toBe(content.dataVersion);
    expect(golden.commands.length).toBeGreaterThan(15);
  });

  it("replays to the recorded hash at every checkpoint and at the end", () => {
    const result = runReplay(content, map, SANDBOX_MISSION, golden);
    for (const checkpoint of result.checkpoints) {
      console.log(`first streets  tick ${String(checkpoint.tick).padStart(5)}  ${hex(checkpoint.actual)}  ${checkpoint.actual === checkpoint.expected ? "ok" : `EXPECTED ${hex(checkpoint.expected)}`}`);
    }
    console.log(`first streets  final       ${hex(result.finalHash)}  ${result.finalHash === golden.finalHash ? "ok" : `EXPECTED ${hex(golden.finalHash)}`}`);
    expect(result.rejected).toEqual([]);
    expect(result.checkpoints.map((c) => [c.tick, hex(c.actual)])).toEqual(golden.checkpoints.map((c) => [c.tick, hex(c.hash)]));
    expect(hex(result.finalHash)).toBe(hex(golden.finalHash));
    expect(result.firstMismatchTick).toBe(-1);
    expect(result.problem).toBeNull();
    expect(result.ok).toBe(true);
    expect(result.contentVersionMatches).toBe(true);
  });

  it("is still what the scenario script produces", () => {
    const fresh = firstStreets().run(FIRST_STREETS_TICKS).toReplay();
    expect(fresh.commands).toEqual(golden.commands);
    expect(fresh.checkpoints).toEqual(golden.checkpoints);
    expect(fresh.finalHash).toBe(golden.finalHash);
    expect(fresh.seed).toBe(golden.seed);
  });

  it("negative check: a changed rule constant breaks the golden hash", () => {
    const changes: Record<string, RawContent> = {
      "walkers.ticksPerTile 10 -> 11": altered((raw) => { raw.walkers["ticksPerTile"] = 11; }),
      "watch_post.patrol.stepBudget 34 -> 33": altered((raw) => {
        const post = raw.buildings.kinds.find((k) => k["id"] === "watch_post");
        (post?.["patrol"] as Record<string, unknown>)["stepBudget"] = 33;
      }),
      "watch_post.patrol.intervalDays 16 -> 15": altered((raw) => {
        const post = raw.buildings.kinds.find((k) => k["id"] === "watch_post");
        (post?.["patrol"] as Record<string, unknown>)["intervalDays"] = 15;
      }),
      "calendar.ticksPerDay 40 -> 41": altered((raw) => { raw.calendar["ticksPerDay"] = 41; }),
    };
    const finals: Record<string, boolean> = {};
    for (const [label, raw] of Object.entries(changes)) {
      const result = runReplay(compileContent(raw), map, SANDBOX_MISSION, golden);
      expect(result.contentVersionMatches, label).toBe(false);
      expect(result.ok, label).toBe(false);
      expect(result.problem, label).toBe("replay.hashMismatch");
      expect(result.firstMismatchTick, label).toBeGreaterThan(0);
      finals[label] = result.finalHash !== golden.finalHash;
    }
    // Every change is caught at a checkpoint. The speed, interval and calendar changes also
    // leave a different city at the end; a step budget shorter by one tile only shifts when
    // wardens leave, and in this run no random draw, so the end state can coincide. That
    // is why the replay compares checkpoints along the way and not the final hash alone.
    expect(finals["walkers.ticksPerTile 10 -> 11"]).toBe(true);
    expect(finals["watch_post.patrol.intervalDays 16 -> 15"]).toBe(true);
    expect(finals["calendar.ticksPerDay 40 -> 41"]).toBe(true);
    // An unchanged copy of the data still passes: the check is not failing for another reason.
    expect(runReplay(compileContent(altered(() => undefined)), map, SANDBOX_MISSION, golden).ok).toBe(true);
  });

  it("negative check: a changed flood constant breaks the golden hash", () => {
    // The river rises over the low floodplain of this map within the run (M1-15), so the
    // flood data is part of what the golden hash pins down.
    const withFlood = (change: (flood: { fertility: Record<string, unknown>; strengths: Record<string, unknown>[] }) => void): RawContent => {
      const flood = structuredClone(rawBaseContent.flood) as { fertility: Record<string, unknown>; strengths: Record<string, unknown>[] };
      change(flood);
      return { ...rawBaseContent, flood };
    };
    const changes: Record<string, RawContent> = {
      "flood.fertility.perFloodedDay 5 -> 6": withFlood((flood) => { flood.fertility["perFloodedDay"] = 6; }),
      "flood.strengths: every peak one step higher": withFlood((flood) => {
        for (const strength of flood.strengths) strength["peakLevelSteps"] = (strength["peakLevelSteps"] as number) + 1;
      }),
      "flood.fertility.cap 255 -> 200": withFlood((flood) => { flood.fertility["cap"] = 200; }),
    };
    const finals: Record<string, boolean> = {};
    for (const [label, raw] of Object.entries(changes)) {
      const result = runReplay(compileContent(raw), map, SANDBOX_MISSION, golden);
      expect(result.contentVersionMatches, label).toBe(false);
      expect(result.ok, label).toBe(false);
      expect(result.problem, label).toBe("replay.hashMismatch");
      expect(result.firstMismatchTick, label).toBeGreaterThan(0);
      finals[label] = result.finalHash !== golden.finalHash;
    }
    // The low floodplain of this map lies under water for 54 of the run's 60 days and is
    // full either way at the end, so a faster refill or a higher peak shows at the
    // checkpoints along the way only; a lower cap also leaves a different city at the end.
    expect(finals["flood.fertility.cap 255 -> 200"]).toBe(true);
    expect(runReplay(compileContent(withFlood(() => undefined)), map, SANDBOX_MISSION, golden).ok).toBe(true);
  });

  it("negative check: a changed command breaks the golden hash", () => {
    const commands = golden.commands.map((entry, i) =>
      i === 4 && entry.command.kind === "placeBuilding" ? { ...entry, command: { ...entry.command, x: entry.command.x + 1 } } : entry);
    expect(commands).not.toEqual(golden.commands);
    expect(runReplay(content, map, SANDBOX_MISSION, { ...golden, commands }).ok).toBe(false);
  });
});
