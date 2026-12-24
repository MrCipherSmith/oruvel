// What happens after an internal error (FR-SAVE-13, SAV-X3), as a pure state machine: the
// game pauses, writes no save of a city that may be broken, and offers two actions, "reload
// last save" and "save a report file". No DOM, no storage, no clock: the shell catches the
// error, feeds events in, and does what the state says.
//
//   running --failed--> halted --reloadChosen--> reloading --reloaded--> running
//                          ^------reloadFailed-------'
//
// The save service is given `mayWrite: () => maySave(state)` and then refuses every save and
// autosave with `save.blocked.halted`, whoever asks, so the last good autosave stays.
import { SAVE_VERSION, SimInvariantError } from "@rc/sim-core";
import type { LoggedCommand } from "@rc/sim-core";
import type { JsonObject, JsonValue } from "./container";
import type { SaveFailureReason } from "./result";

/** Error codes; each is a text key. */
export const CRASH_CODES = ["crash.invariant", "crash.unexpected"] as const;
export type CrashCode = (typeof CRASH_CODES)[number];

/** The two offered actions, in the order shown; each is a text key. */
export const CRASH_ACTIONS = ["crash.action.reloadLastSave", "crash.action.saveReport"] as const;
export type CrashAction = (typeof CRASH_ACTIONS)[number];

/** A broken invariant of the simulation, or anything else that was thrown. Both stop the city. */
export function crashCodeOf(error: unknown): CrashCode {
  return error instanceof SimInvariantError ? "crash.invariant" : "crash.unexpected";
}

/** What was known about the city at the moment of the error. */
export interface CrashFacts {
  readonly code: CrashCode;
  readonly gameVersion: string;
  readonly contentVersion: string;
  readonly mapId: string;
  readonly missionId: string;
  readonly seed: number;
  readonly tick: number;
  /** The command log (`sim.view.commandLog`); the report takes its tail. */
  readonly commands: readonly LoggedCommand[];
}

export type CrashState =
  | { readonly phase: "running" }
  | {
    readonly phase: "halted" | "reloading";
    readonly facts: CrashFacts;
    /** Why the last "reload last save" did not work, or null. */
    readonly reloadFailure: SaveFailureReason | null;
    readonly reportSaved: boolean;
  };

export type CrashEvent =
  | { readonly kind: "failed"; readonly facts: CrashFacts }
  | { readonly kind: "reloadChosen" }
  | { readonly kind: "reloaded" }
  | { readonly kind: "reloadFailed"; readonly reason: SaveFailureReason }
  | { readonly kind: "reportSaved" };

export const CRASH_FREE: CrashState = { phase: "running" };

/** The next state. An event that makes no sense in a state changes nothing. */
export function crashNext(state: CrashState, event: CrashEvent): CrashState {
  if (state.phase === "running") {
    if (event.kind !== "failed") return state;
    // The log is copied: the live one may be appended to or emptied while the report waits.
    const facts = { ...event.facts, commands: event.facts.commands.slice(-REPORT_COMMANDS) };
    return { phase: "halted", facts, reloadFailure: null, reportSaved: false };
  }
  switch (event.kind) {
    // The first error is the one worth reporting; what fails after it is its consequence.
    case "failed": return state;
    case "reportSaved": return { ...state, reportSaved: true };
    case "reloadChosen": return state.phase === "halted" ? { ...state, phase: "reloading", reloadFailure: null } : state;
    case "reloaded": return state.phase === "reloading" ? CRASH_FREE : state;
    case "reloadFailed": return state.phase === "reloading" ? { ...state, phase: "halted", reloadFailure: event.reason } : state;
  }
}

/** Whether the simulation may be stepped. */
export function mayRun(state: CrashState): boolean {
  return state.phase === "running";
}

/** Whether the city in memory may be written to a slot. For `SaveServiceOptions.mayWrite`. */
export function maySave(state: CrashState): boolean {
  return state.phase === "running";
}

export function crashActions(state: CrashState): readonly CrashAction[] {
  return state.phase === "halted" ? CRASH_ACTIONS : [];
}

// --- the report file ---

/** Commands in a report: enough to see what was being done, small enough to send by hand. */
export const REPORT_COMMANDS = 200;
export const REPORT_FILE_EXTENSION = ".rcreport.json";
export const REPORT_FILE_MIME = "application/json";

const CONTENT_ID = /^[a-z][a-z0-9_]{0,63}$/;
const FIELD_NAME = /^[A-Za-z][A-Za-z0-9]{0,31}$/;
const HIDDEN_TEXT = "?";

/**
 * A command value for the report: numbers, booleans and content ids. Any other text is
 * replaced, so that a command that one day carries something typed by the player does not
 * put it into the file.
 */
function plainValue(value: unknown, depth = 0): JsonValue {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "boolean" || value === null) return value;
  if (typeof value === "string") return CONTENT_ID.test(value) ? value : HIDDEN_TEXT;
  if (depth < 4 && Array.isArray(value)) return value.map((item) => plainValue(item, depth + 1));
  if (depth < 4 && typeof value === "object") return plainFields(value, depth + 1);
  return HIDDEN_TEXT;
}

function plainFields(value: object, depth: number): JsonObject {
  const out: JsonObject = {};
  for (const [key, item] of Object.entries(value)) {
    if (!FIELD_NAME.test(key) || key === "constructor" || key === "prototype") continue;
    out[key] = key === "kind" && typeof item === "string" && FIELD_NAME.test(item) ? item : plainValue(item, depth);
  }
  return out;
}

/**
 * The report: versions, map, mission, seed, tick, error code and the last commands, and
 * nothing else. No time, no error message or stack (they can hold file paths), no save, no
 * city or player name, nothing about the browser or the machine.
 */
export function crashReport(facts: CrashFacts): JsonObject {
  return {
    format: "rcreport",
    reportVersion: 1,
    error: facts.code,
    gameVersion: facts.gameVersion,
    saveVersion: SAVE_VERSION,
    contentVersion: facts.contentVersion,
    mapId: facts.mapId,
    missionId: facts.missionId,
    seed: facts.seed,
    tick: facts.tick,
    lastCommands: facts.commands.slice(-REPORT_COMMANDS)
      .map((entry) => ({ tick: entry.tick, seq: entry.seq, command: plainFields(entry.command, 0) })),
  };
}

/** The bytes of the report file, UTF-8 JSON that a person can read before sending it. */
export function crashReportFile(facts: CrashFacts): Uint8Array {
  return new TextEncoder().encode(`${JSON.stringify(crashReport(facts), null, 1)}\n`);
}
