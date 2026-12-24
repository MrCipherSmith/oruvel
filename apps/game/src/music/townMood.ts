// The facts the music's mood rests on, read from the simulation view and nothing else, once
// a game day. Pure reading and counting; the rule itself is `mood.ts`.

import type { ContentDb, MusicRuleDef } from "@rc/content";
import type { SimView } from "@rc/sim-core";
import { RUIN_RUBBLE } from "@rc/sim-core";

import { stallGoods } from "../guide/townFacts";
import { createMoodRule, type MoodAnswer, type MoodFacts } from "./mood";

export function moodFacts(view: SimView, content: ContentDb, rule: MusicRuleDef): MoodFacts {
  const { buildings } = view;
  const { ticksPerDay } = content.calendar;
  const isFood = (good: number): boolean => content.goods[good]?.category === "food";
  const eatenBy = content.housing.foodResidentsPerUnitMonth;
  let burning = 0;
  let plots = 0;
  let dryPlots = 0;
  let stalls = 0;
  let stored = 0;
  /** Residents times tenths of months their own larder lasts. */
  let larders = 0;
  for (let slot = 0; slot < buildings.slots; slot++) {
    const kind = buildings.alive[slot] === 1 ? content.buildings[buildings.kind[slot] ?? -1] : undefined;
    if (kind === undefined || buildings.ruin[slot] === RUIN_RUBBLE) continue;
    if ((buildings.burnDays[slot] ?? 0) > 0) burning += 1;
    switch (kind.role) {
      case "house": {
        const house = view.house(slot);
        if (house !== null) for (const held of house.larder) if (isFood(held.good)) larders += held.monthsTenths * house.residents;
        break;
      }
      case "vendor":
        stalls += 1;
        break;
      case "storage":
        for (let good = 0; good < content.goods.length; good++) if (isFood(good)) stored += buildings.stock(slot, good);
        break;
      case "farm_plot":
        plots += 1;
        if (view.flood.active && view.plot(slot)?.floodReachPermille === 0) dryPlots += 1;
        break;
      default:
    }
  }
  const { population, fundsState } = view.city();
  // Grain in a granary reaches nobody in a town without a stall.
  const units = stallGoods(view, content, -1) + (stalls > 0 ? stored : 0);
  const { stage } = view.trouble;
  return {
    day: Math.floor(view.tick / ticksPerDay),
    age: Math.floor((view.tick - view.start.startTick) / ticksPerDay),
    residents: population,
    foodTenths: population === 0 ? 0 : Math.floor((larders + units * eatenBy * 10) / population),
    burning, plots, dryPlots,
    floodMonth: view.flood.active && content.calendar.months[view.date().monthIndex]?.id === rule.floodMonth,
    inDebt: fundsState === "funds.debt",
    // A burning building alone also makes the stage "trouble": the fire has its own cause.
    failing: stage !== "none" && (stage !== "trouble" || burning === 0),
  };
}

export interface TownMood {
  /** Reads the town when its day has changed. Cheap in between, so it may be asked with every frame. */
  look(): MoodAnswer;
}

export function createTownMood(view: SimView, content: ContentDb, rule: MusicRuleDef): TownMood {
  const judge = createMoodRule(rule);
  let seen = -1;
  let answer: MoodAnswer = { mood: "start", causes: [] };
  return {
    look() {
      const day = Math.floor(view.tick / content.calendar.ticksPerDay);
      if (day !== seen) {
        seen = day;
        answer = judge(moodFacts(view, content, rule));
      }
      return answer;
    },
  };
}
