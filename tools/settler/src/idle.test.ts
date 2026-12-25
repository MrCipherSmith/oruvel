// The measure of empty stretches (idle.ts): what counts as a day with nothing to do.
import { describe, expect, it } from "vitest";
import { idleBook, isIdle, longestWithoutDeed, secondsOf, stretchesOf } from "./idle";
import type { IdleDay, Lack } from "./idle";
import { recordedPlayer } from "./recorded";
import { runSettler } from "./run";
import { loadWorld } from "./world";

const day = (at: number, lack: Lack | null, more: Partial<IdleDay> = {}): IdleDay =>
  ({ day: at, acted: false, decision: false, moment: false, funds: 0, population: 40, free: 0, wants: lack === null ? [] : [{ what: "well", lack }], ...more });

describe("a day of the measure", () => {
  it("is idle when nothing was done, nothing waits for an answer and nothing useful can be had", () => {
    expect([null, "rings", "hands", "aside", "open"].map((lack) => isIdle(day(0, lack as Lack | null)))).toEqual([true, true, true, true, false]);
    expect(isIdle(day(0, "rings", { acted: true }))).toBe(false);
    expect(isIdle(day(0, "rings", { decision: true }))).toBe(false);
    // Something to see is not something to do: it only cuts a quiet stretch.
    expect(isIdle(day(0, "rings", { moment: true }))).toBe(true);
  });

  it("joins others to stretches, the longest first, each with what stood in the way", () => {
    const rows = [day(0, "rings"), day(1, "open"), day(2, "hands"), day(3, "hands", { moment: true }), day(4, "hands"), day(5, null, { acted: true }), day(6, null), day(7, null)];
    expect(stretchesOf(rows)).toEqual([{ from: 2, days: 3, why: "hands" }, { from: 6, days: 2, why: "nothing" }, { from: 0, days: 1, why: "rings" }]);
    expect(stretchesOf(rows, true).map((stretch) => stretch.days)).toEqual([2, 2, 1, 1]);
    expect(longestWithoutDeed(rows)).toBe(5);
  });
});

describe("the evening player's town, played again (D_m2_early_years)", () => {
  it("has forty people within 60 days, where the player waited until day 128, and no stretch of a real minute and a half in its first year without a choice", async () => {
    const world = await loadWorld("m02_clay_and_reed");
    const { content } = world.start;
    const book = idleBook(content);
    const { report } = runSettler(world, 1, { years: 2, by: recordedPlayer(world.plan), onDay: book.onDay, onEvent: book.onEvent, until: () => book.rows.length >= 240 });
    expect(report.steps[0]?.day).toBeLessThan(60);
    const longest = stretchesOf(book.rows)[0]?.days ?? 0;
    expect(secondsOf(content, longest, 1)).toBeLessThanOrEqual(90);
  });
});
