// Replays (API-M2): seed + map + content + command log reproduce a run. A replay document
// is plain JSON. The runner applies all commands logged for tick T, in sequence order,
// before stepping from T to T + 1, so a command reproduces the same state whether it
// arrived while the game was paused or running.
//
// Hashes. A checkpoint at tick T is the state hash at the moment the tick counter first
// reads T: after the step from T - 1, before any command logged for T is applied. A live
// game can note it right after step() returns, paused or not. `finalHash` is the hash at
// the end tick after the commands logged for that tick as well.
import type { ContentDb, MapDoc, MissionDef } from "@rc/content";
import type { LoggedCommand, Rejection } from "./commands";
import { createSim } from "./sim";
import type { Sim } from "./sim";

export interface ReplayCheckpoint {
  readonly tick: number;
  /** State hash when the tick counter first reads `tick`, before that tick's commands. */
  readonly hash: number;
}

export interface ReplayDoc {
  readonly format: "rcreplay";
  readonly version: 1;
  /** ContentDb.dataVersion (the hash of every data document) the replay was recorded with. */
  readonly contentVersion: string;
  readonly mapId: string;
  readonly missionId: string;
  readonly seed: number;
  /** The run ends when the tick counter reaches this value. */
  readonly endTick: number;
  /** Accepted commands in (tick, seq) order. */
  readonly commands: readonly LoggedCommand[];
  /** Expected hashes in ascending tick order. May be empty. */
  readonly checkpoints: readonly ReplayCheckpoint[];
  /** Expected hash at the end tick, after the commands logged for the end tick. */
  readonly finalHash: number;
}

export interface ReplayCheckpointResult {
  readonly tick: number;
  readonly expected: number;
  readonly actual: number;
}

/** What can be wrong with a replay. Each is a text key in the message catalogues. */
export const REPLAY_PROBLEMS = [
  "replay.badDocument",
  "replay.mapMismatch",
  "replay.commandRejected",
  "replay.hashMismatch",
] as const;
export type ReplayProblem = (typeof REPLAY_PROBLEMS)[number];

export interface ReplayResult {
  /** True when every command was accepted and every checkpoint and the final hash matched. */
  readonly ok: boolean;
  /** The first problem met, as a text key, or null. */
  readonly problem: ReplayProblem | null;
  /** False when the replay was recorded with other content data; hashes may then differ. */
  readonly contentVersionMatches: boolean;
  readonly endTick: number;
  /** State hash at the end of the run. */
  readonly finalHash: number;
  readonly checkpoints: readonly ReplayCheckpointResult[];
  /** Tick of the first hash that differed (the end tick for the final hash), or -1. */
  readonly firstMismatchTick: number;
  /** Commands the replayed run refused; a correct replay has none. */
  readonly rejected: readonly Rejection[];
  /** The simulation at the end of the run, for further inspection. */
  readonly sim: Sim | null;
}

function failed(problem: ReplayProblem, contentVersionMatches: boolean): ReplayResult {
  return {
    ok: false, problem, contentVersionMatches, endTick: 0, finalHash: 0,
    checkpoints: [], firstMismatchTick: -1, rejected: [], sim: null,
  };
}

function isOrdered(commands: readonly LoggedCommand[], endTick: number): boolean {
  let tick = -1;
  let seq = -1;
  for (let i = 0; i < commands.length; i++) {
    const entry = commands[i];
    if (entry === undefined || !Number.isInteger(entry.tick) || !Number.isInteger(entry.seq)) return false;
    if (entry.tick < 0 || entry.tick > endTick || entry.seq < 0) return false;
    if (entry.tick < tick || (entry.tick === tick && entry.seq <= seq)) return false;
    tick = entry.tick;
    seq = entry.seq;
  }
  return true;
}

/**
 * Runs a replay from tick 0 to its end tick and compares the hash at every checkpoint.
 * Never throws for a bad or diverging replay; the result says what went wrong.
 */
export function runReplay(content: ContentDb, map: MapDoc, mission: MissionDef, replay: ReplayDoc): ReplayResult {
  const versionMatches = replay.contentVersion === content.dataVersion;
  if (replay.format !== "rcreplay" || replay.version !== 1 || !Number.isInteger(replay.endTick) || replay.endTick < 0
    || !Number.isInteger(replay.seed) || !Number.isInteger(replay.finalHash)
    || !Array.isArray(replay.commands) || !Array.isArray(replay.checkpoints)
    || !isOrdered(replay.commands, replay.endTick)) {
    return failed("replay.badDocument", versionMatches);
  }
  if (replay.mapId !== map.id || replay.missionId !== mission.id) return failed("replay.mapMismatch", versionMatches);

  const sim = createSim(content, map, mission, replay.seed);
  const results: ReplayCheckpointResult[] = [];
  const rejected: Rejection[] = [];
  let problem: ReplayProblem | null = null;
  let firstMismatchTick = -1;
  let nextCommand = 0;
  let nextCheckpoint = 0;
  // The run follows the city's own tick counter: it starts at the mission's start date, and
  // the developer command "devFastForward" moves it by more than one tick.
  for (;;) {
    const tick = sim.view.tick;
    if (tick > replay.endTick) {
      if (problem === null) problem = "replay.badDocument";
      break;
    }
    while (nextCheckpoint < replay.checkpoints.length && (replay.checkpoints[nextCheckpoint]?.tick ?? 0) <= tick) {
      const checkpoint = replay.checkpoints[nextCheckpoint] as ReplayCheckpoint;
      nextCheckpoint++;
      if (checkpoint.tick !== tick) continue; // out of order, negative or passed over: ignored
      const actual = sim.hash();
      results.push({ tick, expected: checkpoint.hash >>> 0, actual });
      if (actual !== checkpoint.hash >>> 0 && firstMismatchTick < 0) {
        firstMismatchTick = tick;
        if (problem === null) problem = "replay.hashMismatch";
      }
    }
    // A command recorded for a tick the city never stood on cannot be given: the document is not a recording of this city.
    while (nextCommand < replay.commands.length && (replay.commands[nextCommand]?.tick ?? 0) < tick) {
      nextCommand++;
      if (problem === null) problem = "replay.badDocument";
    }
    let queued = 0;
    while (nextCommand < replay.commands.length && replay.commands[nextCommand]?.tick === tick) {
      const entry = replay.commands[nextCommand] as LoggedCommand;
      const receipt = sim.enqueue(entry.command);
      if (!receipt.queued) {
        rejected.push({
          ticket: receipt.ticket, commandKind: String(entry.command.kind),
          reason: receipt.reason ?? "reject.command.malformed", x: -1, y: -1,
        });
      }
      queued++;
      nextCommand++;
      // The commands recorded after a fast-forward belong to the tick it ended on.
      if (entry.command.kind === "devFastForward") break;
    }
    if (queued > 0) {
      const applied = sim.applyCommands();
      for (let i = 0; i < applied.rejected.length; i++) rejected.push(applied.rejected[i] as Rejection);
    }
    if (rejected.length > 0 && problem === null) problem = "replay.commandRejected";
    if (sim.view.tick !== tick) continue;
    if (tick >= replay.endTick) break;
    sim.step();
  }
  const finalHash = sim.hash();
  if (finalHash !== replay.finalHash >>> 0) {
    if (firstMismatchTick < 0) firstMismatchTick = replay.endTick;
    if (problem === null) problem = "replay.hashMismatch";
  }
  return {
    ok: problem === null,
    problem,
    contentVersionMatches: versionMatches,
    endTick: replay.endTick,
    finalHash,
    checkpoints: results,
    firstMismatchTick,
    rejected,
    sim,
  };
}

/**
 * Builds a replay document from a finished run: the Sim's command log (which must reach
 * back to tick 0, so the Sim must not come from loadSim), the checkpoint hashes the caller
 * noted, and the Sim's hash now as the final hash. Call it with an empty command queue.
 */
export function recordReplay(sim: Sim, checkpoints: readonly ReplayCheckpoint[]): ReplayDoc {
  const view = sim.view;
  return {
    format: "rcreplay",
    version: 1,
    contentVersion: view.contentVersion,
    mapId: view.mapId,
    missionId: view.missionId,
    seed: view.seed,
    endTick: view.tick,
    commands: view.commandLog.map((entry) => ({ tick: entry.tick, seq: entry.seq, command: entry.command })),
    checkpoints: checkpoints.map((c) => ({ tick: c.tick, hash: c.hash >>> 0 })),
    finalHash: sim.hash(),
  };
}
