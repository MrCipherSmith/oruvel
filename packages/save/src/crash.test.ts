// The state machine behind "something broke": what is allowed in each state, the two
// actions, and what a report file holds and does not hold (FR-SAVE-13).
import { describe, expect, it } from "vitest";
import { SAVE_VERSION, SimInvariantError } from "@rc/sim-core";
import type { LoggedCommand } from "@rc/sim-core";
import { CRASH_ACTIONS, CRASH_FREE, REPORT_COMMANDS, crashActions, crashCodeOf, crashNext, crashReport, crashReportFile, mayRun, maySave } from "./crash";
import type { CrashEvent, CrashFacts, CrashState } from "./crash";
import { bigCity } from "./test-support";

const facts = (extra: Partial<CrashFacts> = {}): CrashFacts => ({
  code: "crash.invariant", gameVersion: "0.1.0", contentVersion: "abc", mapId: "naveth", missionId: "m01", seed: 7, tick: 90, commands: [], ...extra,
});
const failed = (extra: Partial<CrashFacts> = {}): CrashEvent => ({ kind: "failed", facts: facts(extra) });
const after = (...events: CrashEvent[]): CrashState => events.reduce(crashNext, CRASH_FREE);

describe("after an internal error", () => {
  it("stops the city, forbids saving and offers exactly the two actions", () => {
    expect([mayRun(CRASH_FREE), maySave(CRASH_FREE), crashActions(CRASH_FREE)]).toEqual([true, true, []]);
    const halted = after(failed());
    expect(halted.phase).toBe("halted");
    expect([mayRun(halted), maySave(halted)]).toEqual([false, false]);
    expect(crashActions(halted)).toEqual(CRASH_ACTIONS);
    expect(CRASH_ACTIONS).toEqual(["crash.action.reloadLastSave", "crash.action.saveReport"]);
  });

  it("runs again only after a reload that worked; a failed reload says why and can be tried again", () => {
    const reloading = after(failed(), { kind: "reloadChosen" });
    expect([reloading.phase, mayRun(reloading), maySave(reloading), crashActions(reloading)]).toEqual(["reloading", false, false, []]);
    expect(crashNext(reloading, { kind: "reloaded" })).toEqual(CRASH_FREE);
    const back = crashNext(reloading, { kind: "reloadFailed", reason: "save.corrupt.truncated" });
    expect(back).toMatchObject({ phase: "halted", reloadFailure: "save.corrupt.truncated", facts: { tick: 90 } });
    expect(crashNext(back, { kind: "reloadChosen" })).toMatchObject({ phase: "reloading", reloadFailure: null });
  });

  it("keeps the first error, notes a saved report, and ignores events that do not fit", () => {
    const halted = after(failed(), failed({ code: "crash.unexpected", tick: 91 }));
    expect(halted).toMatchObject({ facts: { code: "crash.invariant", tick: 90 }, reportSaved: false });
    expect(crashNext(halted, { kind: "reportSaved" })).toMatchObject({ phase: "halted", reportSaved: true });
    expect(crashNext(halted, { kind: "reloaded" })).toBe(halted);
    expect(crashNext(halted, { kind: "reloadFailed", reason: "save.quota.full" })).toBe(halted);
    for (const event of [{ kind: "reloaded" }, { kind: "reloadChosen" }, { kind: "reportSaved" }] as const) expect(crashNext(CRASH_FREE, event)).toBe(CRASH_FREE);
  });

  it("tells a broken invariant from any other error", () => {
    expect(crashCodeOf(new SimInvariantError("x"))).toBe("crash.invariant");
    expect(crashCodeOf(new TypeError("x"))).toBe("crash.unexpected");
    expect(crashCodeOf("x")).toBe("crash.unexpected");
  });
});

describe("report file", () => {
  it("holds versions, seed, tick, the error code and the last commands of a real log, and nothing else", () => {
    const { sim } = bigCity(96, 30);
    const log = sim.view.commandLog;
    expect(log.length).toBeGreaterThan(20);
    const report = JSON.parse(new TextDecoder().decode(crashReportFile(facts({ commands: log })))) as Record<string, unknown>;
    expect(Object.keys(report).sort()).toEqual([
      "contentVersion", "error", "format", "gameVersion", "lastCommands", "mapId", "missionId", "reportVersion", "saveVersion", "seed", "tick",
    ]);
    expect(report).toMatchObject({ error: "crash.invariant", gameVersion: "0.1.0", saveVersion: SAVE_VERSION, seed: 7, tick: 90 });
    expect(report["lastCommands"]).toEqual(log.slice(-REPORT_COMMANDS));
  });

  it("takes the end of a long log, fixed at the moment of the error", () => {
    const log: LoggedCommand[] = [];
    const add = (tick: number): number => log.push({ tick, seq: 0, command: { kind: "placeBuilding", building: "well", x: 1, y: 2 } });
    for (let i = 0; i < REPORT_COMMANDS + 50; i++) add(i);
    const state = after(failed({ commands: log }));
    add(9999);
    const commands = (state.phase === "running" ? {} : crashReport(state.facts))["lastCommands"] as { tick: number }[];
    expect([commands.length, commands[0]?.tick, commands.at(-1)?.tick]).toEqual([REPORT_COMMANDS, 50, REPORT_COMMANDS + 49]);
  });

  it("leaves out text that is not a content id, whatever a later command may carry", () => {
    const command = { kind: "renameTown", town: "Anna's Town", note: { by: "a@example.org", at: [1, "C:\\Users\\anna"] }, building: "house_lot" };
    const text = new TextDecoder().decode(crashReportFile(facts({ commands: [{ tick: 1, seq: 0, command } as unknown as LoggedCommand] })));
    expect(text).not.toMatch(/anna|example/i);
    expect(text).toContain("renameTown");
    expect(text).toContain("house_lot");
  });
});
