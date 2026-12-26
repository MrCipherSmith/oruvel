import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { loadBaseContent } from "@rc/content";
import { describe, expect, it } from "vitest";

import { buildAddress, isLocal } from "./address.js";
import { clockExpression, factsExpression, factsLine, runUntilExpression, tilePointExpression, toFacts } from "./facts.js";
import { chord, dragSteps } from "./player.js";
import { ProblemCounter, Recorder, freeName, nextNumber, numbered, oneLine, shotLines, slug, stepLine } from "./record.js";
import { TOOLS } from "./uiContract.js";

/** Evaluates a page expression against a stand-in window. */
const inPage = (expression: string, window: object): unknown => new Function("window", `return ${expression}`)(window) as unknown;

describe("address", () => {
  it("asks for the debug handle and keeps what the address already has", () => {
    expect(buildAddress("https://example.test/?seed=4")).toBe("https://example.test/?seed=4&debug=1");
    expect(buildAddress("https://example.test/", { lang: "en", debug: false, query: "a=1&b=2" })).toBe("https://example.test/?lang=en&a=1&b=2");
  });
  it("knows this machine", () => {
    expect(isLocal("http://127.0.0.1:4173/")).toBe(true);
    expect(isLocal("https://example.test/")).toBe(false);
  });
});

describe("facts", () => {
  it("reads values, getters and the known read calls, and calls nothing else", () => {
    let touched = 0;
    const handle = {
      ready: true, date: { year: 1, month: 3, day: 1 }, walkers: 2, lastRefusal: null,
      get tick() { return 480; },
      hash: () => 99,
      tileToClient: () => (touched += 1),
      reset: () => (touched += 1),
    };
    const facts = toFacts(inPage(factsExpression(), { __game: handle }));
    expect(facts).toMatchObject({ tick: 480, hash: 99, date: { year: 1, month: 3 }, walkers: 2, lastRefusal: null, funds: null });
    expect(facts?.raw["ready"]).toBe(true);
    expect(touched).toBe(0);
  });
  it("is null without a handle", () => {
    expect(inPage(factsExpression(), {})).toBeNull();
    expect(inPage(clockExpression(), {})).toBeNull();
    expect(toFacts(null)).toBeNull();
  });
  it("tells a loading page, a running one and a failed start apart", () => {
    expect(inPage(clockExpression(), { __game: { ready: false, tick: 0, paused: false, error: null } })).toMatchObject({ ready: false, error: null });
    expect(inPage(clockExpression(), { __game: { ready: true, tick: 7, paused: true, error: null } })).toEqual({ ready: true, tick: 7, paused: true, error: null });
    expect(inPage(clockExpression(), { __game: { ready: false, error: "no map" } })).toEqual({ ready: false, tick: null, paused: false, error: "no map" });
  });
  it("asks the handle where a tile is", () => {
    expect(inPage(tilePointExpression(3, 4), { __game: { tileToClient: (x: number, y: number) => ({ x: x * 10, y: y * 10 }) } })).toEqual({ x: 30, y: 40 });
    expect(inPage(tilePointExpression(3, 4), {})).toBeNull();
  });
  it("asks a fast page to run until something comes, and says when there is none", () => {
    const asked: unknown[] = [];
    const fast = { runUntil: (...what: unknown[]) => (asked.push(what), "report") };
    expect(inPage(runUntilExpression("payDay", 960), { __game: { fast } })).toBe("report");
    expect(asked).toEqual([["payDay", 960]]);
    expect(inPage(runUntilExpression("month", 960), { __game: { fast: null } })).toBeNull();
    expect(inPage(runUntilExpression("month", 960), {})).toBeNull();
  });
  it("lists only what the build offers", () => {
    expect(factsLine(toFacts({ tick: 3, date: { day: 1 }, population: 0 }))).toBe('tick 3, date {"day":1}, population 0');
    expect(factsLine(null)).toBe("no debug handle");
  });
});

describe("record", () => {
  it("names files", () => {
    expect(slug("  Ghost: too far / от дороги! ")).toBe("ghost-too-far-от-дороги");
    expect(slug("///")).toBe("untitled");
    expect(numbered(7, "First road", "png")).toBe("007-first-road.png");
    expect(nextNumber(["001-a.png", "012-b.png", "040-step.txt", "session.md"], "png")).toBe(13);
    expect(nextNumber([], "png")).toBe(1);
    expect(freeName("run", ["run", "run-2"])).toBe("run-3");
  });
  it("keeps every entry on one line", () => {
    expect(oneLine("a\n  b\tc")).toBe("a b c");
    expect(oneLine("x".repeat(50), 10)).toHaveLength(10);
    expect(stepLine(null, "clickTile")).toBe("- [tick ?] clickTile\n");
    expect(shotLines(12, "001-a.png", "The [first] road")).toContain("![The first road](001-a.png)");
  });
  it("does not let one repeated error flood the log", () => {
    const problems = new ProblemCounter();
    const written = Array.from({ length: 50 }, () => problems.add("exception", "boom")).filter((line) => line !== null);
    expect(written).toHaveLength(3);
    expect(problems.summary()).toEqual(["50x exception: boom"]);
  });
  it("numbers on from what is in the folder and never rewrites the log", () => {
    const folder = mkdtempSync(join(tmpdir(), "rc-playtest-test-"));
    try {
      const first = new Recorder(folder);
      first.start("one", [["address", "a"]]);
      writeFileSync(join(folder, first.nextFile("start", "png")), "");
      const second = new Recorder(folder);
      second.start("two", []);
      second.append("- more\n");
      expect(second.nextFile("later", "png")).toBe("002-later.png");
      expect(readFileSync(second.log, "utf8")).toBe("# Session: one\n\n- address: a\n\n## Log\n\n- more\n");
    } finally {
      rmSync(folder, { recursive: true });
    }
  });
});

describe("input", () => {
  it("translates chords and spaces out a drag", () => {
    expect(chord("Ctrl+KeyZ")).toBe("Control+KeyZ");
    expect(chord("Space")).toBe("Space");
    expect(dragSteps({ x: 0, y: 0 }, { x: 10, y: 0 })).toBe(8);
    expect(dragSteps({ x: 0, y: 0 }, { x: 400, y: 0 })).toBe(20);
  });
  it("has a tool for everything mission 1 lets the player build", () => {
    const content = loadBaseContent();
    const mission = content.missions[0];
    const wanted = [
      ...(mission?.allowedBuildings ?? []).map((index) => content.buildings[index]?.id),
      ...(mission?.allowedRoads ?? []).map((index) => content.roads[index]?.id),
    ];
    expect(wanted.length).toBeGreaterThan(6);
    expect(Object.keys(TOOLS)).toEqual(expect.arrayContaining(wanted));
  });
});
