// The Council's question of the year between the simulation and the screen (D_council_question):
// the card that leads to its letter, the letter that never opens by itself and stops the
// clock while it is read, the answer, and what is told at the end. On a small strict town.
import { textCatalogues, type MissionDef, type MissionSpec } from "@rc/content";
import { QUESTION_KINDS, createSim, loadSim, type Command, type Sim } from "@rc/sim-core";
import { createFormatter, type GuidanceSample } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { createGameLoop } from "../loop/gameLoop";
import { content, fakeClock, manualFrames, mapFromRows, rowPath } from "../loop/testSupport";
import { createGuidance } from "./guidance";
import { questionSample } from "./question";

const ROWS = Array.from({ length: 16 }, () => `${".".repeat(26)}ffff~~`);
const TICKS_PER_DAY = content.calendar.ticksPerDay;
const TAKE: Command = { kind: "answerQuestion", take: true };
const barley = content.goods.findIndex((good) => good.id === "barley");
const dust = content.calendar.months.length - 1;
const ROW = { month: dust, rings: 90, residents: 1, when: "always", percent: 100, plus: 5, step: 1, most: 900, fedPercent: 0, low: 0, high: 9999 };

/** A town with houses and water in which the question is put as soon as someone lives there. */
function town(row: object, answerDays = 10): Sim {
  const sim = createSim(content, mapFromRows("question-town", ROWS), {
    id: "question-town", startFunds: 3000, councilQuestions: { fromYear: 1, askDays: 200, answerDays, rows: [{ ...ROW, ...row }] },
  } as unknown as MissionDef, 7);
  const orders: Command[] = [
    { kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) }, { kind: "placeLots", building: "house_lot", x0: 12, y0: 9, x1: 21, y1: 10 },
    { kind: "placeBuilding", building: "well", x: 20, y: 7 }, { kind: "placeBuilding", building: "granary", x: 10, y: 9 },
  ];
  for (const order of orders) sim.enqueue(order);
  expect(sim.applyCommands().rejected).toEqual([]);
  return sim;
}

function shell(sim: Sim, continued = true) {
  const clock = fakeClock();
  const loop = createGameLoop({ sim, clock, scheduler: manualFrames(), tickMs: content.calendar.tickMs });
  const guidance = createGuidance({
    view: sim.view, content, mission: content.missions[0] as MissionSpec, loop, clock, time: loop, continued,
    moveView: () => undefined, select: () => undefined, goodPicture: (id) => `picture of ${id}`,
  });
  let last: GuidanceSample | null = null;
  guidance.subscribe((sample) => (last = sample));
  const run = (days: number): void => {
    for (let i = 0; i < days * TICKS_PER_DAY; i++) {
      clock.advance(content.calendar.tickMs);
      loop.frame();
    }
  };
  const sample = (): GuidanceSample => last as unknown as GuidanceSample;
  /** What the Herald's log says of the question, newest first, without what is over. */
  const cards = () => sample().herald.log.filter((line) => line.topic.startsWith("council.question") && line.over !== true);
  /** Runs until the question is there. */
  const asked = (): void => {
    for (let i = 0; i < 90 && sample().question == null; i++) run(1);
    expect(sample().question).toMatchObject({ taken: false, open: false });
  };
  return { sim, loop, guidance, run, sample, cards, asked };
}

describe("the question on its way to the player", () => {
  it("comes as a notice, not as a sheet over the town, and the clock runs on", () => {
    const { asked, loop, cards } = shell(town({ kind: "growth" }));
    asked();
    expect(loop.paused).toBe(false);
    expect(cards().map((card) => [card.topic, card.severity])).toEqual([["council.question.asked", "notice"]]);
  });

  it("its letter stops the clock while it is read, and goes unanswered when the map is pressed", () => {
    const { asked, loop, guidance, sample } = shell(town({ kind: "growth" }));
    asked();
    guidance.setQuestionOpen?.(true);
    expect([loop.paused, sample().question?.open]).toEqual([true, true]);
    guidance.mapPressed();
    expect([loop.paused, sample().question?.open, sample().question?.taken]).toEqual([false, false, false]);
  });

  it("leaves a clock standing that the player had stopped", () => {
    const { asked, loop, guidance } = shell(town({ kind: "growth" }));
    asked();
    loop.setPaused(true);
    guidance.setQuestionOpen?.(true);
    guidance.setQuestionOpen?.(false);
    expect(loop.paused).toBe(true);
  });

  it("answered while the clock stands: the letter goes, its line is over, and time runs on", () => {
    const { asked, loop, guidance, sample, cards, run } = shell(town({ kind: "growth" }));
    asked();
    guidance.setQuestionOpen?.(true);
    loop.enqueue(TAKE);
    run(1);
    expect(sample().question).toMatchObject({ taken: true, open: false, kind: "growth", rings: 90 });
    expect(loop.paused).toBe(false);
    expect(cards()).toEqual([]);
    // A question taken on has no letter to open.
    guidance.setQuestionOpen?.(true);
    expect([loop.paused, sample().question?.open]).toEqual([false, false]);
  });

  it("nobody answers: it is taken back with a word", () => {
    const { asked, run, sample, cards } = shell(town({ kind: "growth" }, 3));
    asked();
    run(4);
    expect(sample().question ?? null).toBeNull();
    expect(cards().map((card) => card.textKey)).toEqual(["herald.question.late"]);
  });
});

describe("what is told at its end", () => {
  it("met: the numbers and the rings, as a notice", () => {
    const { asked, loop, run, cards } = shell(town({ kind: "growth" }));
    asked();
    loop.enqueue(TAKE);
    run(1);
    for (let i = 0; i < 200 && cards().length === 0; i++) run(1);
    expect(cards()[0]).toMatchObject({ topic: "council.question.met", severity: "notice", textKey: "herald.question.met.growth", textParams: { amount: 90 } });
  });

  it("missed: a kind line and no warning", () => {
    const { asked, loop, run, cards } = shell(town({ kind: "growth", plus: 800, month: content.calendar.months.findIndex((entry) => entry.id === "sprout") }));
    asked();
    loop.enqueue(TAKE);
    run(1);
    for (let i = 0; i < 200 && cards().length === 0; i++) run(1);
    expect(cards()[0]).toMatchObject({ topic: "council.question.missed", severity: "notice", textKey: "herald.question.missed.growth" });
  });
});

describe("its words", () => {
  it("are in both catalogues for every kind, with every parameter filled, and the good has its picture", () => {
    for (const language of ["ru", "en"] as const) {
      const missing: string[] = [];
      const format = createFormatter(language, textCatalogues[language], (key) => missing.push(key));
      for (const kind of QUESTION_KINDS) {
        const sample = questionSample(content, {
          taken: false, kind, good: kind === "stock" ? barley : -1, current: 3, target: 9, fedPercent: 80, fedNeeded: kind === "stock" ? 60 : 0, holds: false,
          judgedLast: kind !== "growth", rings: 50, daysToAnswer: 4, daysLeft: 40, month: dust,
        }, true, (id) => `picture of ${id}`);
        if (sample === null) throw new Error("no sample");
        expect(sample.picture).toBe(kind === "stock" ? "picture of barley" : null);
        const month = { month: { key: sample.monthKey } };
        for (const text of [format.t(sample.bodyKey, month), format.t(sample.whatKey, sample.whatParams), format.t(sample.whenKey, month)]) expect(text).not.toMatch(/[{}[\]]/);
      }
      expect(missing).toEqual([]);
    }
  });
});

describe("a loaded town", () => {
  it("shows an open question at its tile, with the letter closed and the clock running", () => {
    const first = shell(town({ kind: "growth" }));
    first.asked();
    const { sample, loop, run, guidance } = shell(loadSim(content, first.sim.serialize()));
    run(1);
    expect(sample().question).toMatchObject({ taken: false, open: false });
    expect(loop.paused).toBe(false);
    guidance.setQuestionOpen?.(true);
    expect(sample().question?.open).toBe(true);
  });
});
