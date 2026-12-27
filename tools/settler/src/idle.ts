// The empty stretches of a town's first years (decision D_m2_early_years): runs of days on which
// a player who looks at the town finds nothing to do. Read from the view alone, once a day, for a
// town that anybody plays: the settler with any plan, or a recorded player (recorded.ts).
//
// A DAY IS IDLE when nothing was built or answered on it and nothing useful stands open:
//   - no letter or order waits for an answer, and nothing in store may be sent to an open order;
//   - of what the town lacks (`wantsOf`) nothing can be had today: the purse, with what the Council
//     lends for it, does not reach, or no hands are free for the smallest crew that works.
// What a town lacks is judged by its own numbers and never by the plan that plays it. A thing that
// has stood open for FRESH_DAYS and was not taken no longer counts: the player has seen it and put it
// aside, or does not see it. Small change (a garden, a palm, another path) is always to be had and is
// not counted: it would hide the wait.
//
// A MOMENT is something that happens to the player's town by itself and is worth looking at: rings
// from the Council, a house that rises, the harvest, a letter, the families who come together, a
// fire. An idle stretch without one is a QUIET stretch: nothing to do and nothing to see.
import type { ContentDb } from "@rc/content";
import type { SimEvent, SimView } from "@rc/sim-core";

/** People one plot of 16 tiles feeds, as the guide counts (`FIELD_FEEDS`, apps/game/src/guide/townSteps.ts). */
const FIELD_FEEDS = 55;
const FIELD_TILES = 16;
/** Residents of whom one more building of a kind is worth having, and from how many the first one is. */
const SERVES: readonly { readonly id: string; readonly from: number; readonly each: number }[] = [
  { id: "granary", from: 0, each: 600 }, { id: "food_stall", from: 1, each: 125 }, { id: "watch_post", from: 20, each: 150 },
  { id: "reed_camp", from: 1, each: 250 }, { id: "basket_weaver", from: 1, each: 250 }, { id: "goods_yard", from: 1, each: 1000 },
  { id: "healer_hut", from: 40, each: 130 }, { id: "trading_court", from: 40, each: 180 }, { id: "steward_hall", from: 40, each: 100000 },
  { id: "reckoner_office", from: 40, each: 150 }, { id: "mender_yard", from: 200, each: 400 }, { id: "carrier_station", from: 250, each: 150 },
  { id: "clay_pit", from: 250, each: 1000 }, { id: "kiln", from: 250, each: 1000 },
];

/** Days a chance counts as something to do: a real minute at speed 1. */
export const FRESH_DAYS = 15;

/** "aside": it could be had, and has been for so long that it is no news. */
export type Lack = "open" | "aside" | "rings" | "hands";
export interface Want { readonly what: string; readonly lack: Lack }

/** What the town could use today, and whether it can be had. */
export function wantsOf(view: SimView, content: ContentDb): Want[] {
  const city = view.city();
  const b = view.buildings;
  const count = new Map<string, number>();
  let tiles = 0;
  let sownFeeds = 0;
  let dryLots = 0;
  let rubble = 0;
  for (let i = 0; i < b.slots; i++) {
    if (b.alive[i] !== 1) continue;
    const kind = content.buildings[b.kind[i] as number];
    if (kind === undefined) continue;
    count.set(kind.id, (count.get(kind.id) ?? 0) + 1);
    if (b.report(i) === "report.fire.rubble") rubble++;
    if (kind.role === "house" && (view.house(i)?.waterLevel ?? 1) === 0) dryLots++;
    const plot = kind.role === "farm_plot" ? view.plot(i) : null;
    if (plot === null) continue;
    if (plot.feedsResidents > 0) sownFeeds += plot.feedsResidents; else tiles += plot.tiles;
  }
  const have = (id: string): number => count.get(id) ?? 0;
  const free = city.unemployed + city.seasonalHands;
  const wants: Want[] = [];
  const want = (id: string, hands = true, cost = view.placementCost(id)): void => {
    const def = content.buildings.find((kind) => kind.id === id);
    if (def === undefined) return;
    const crew = hands && def.workers > 0 ? Math.max(1, Math.ceil((def.workers * content.labour.minEfficiencyPercent) / 100)) : 0;
    wants.push({ what: id, lack: view.spendable(id) < cost ? "rings" : crew > free ? "hands" : "open" });
  };
  if (rubble > 0) wants.push({ what: "rebuild", lack: view.funds > 0 ? "open" : "rings" });
  if (dryLots > 0) want("well");
  // Room for the families the mood brings in a month: with less the town stops growing for want of a lot.
  const most = 1 + Math.trunc((7 * Math.max(0, city.mood - content.housing.migrationMinMood)) / (100 - content.housing.migrationMinMood));
  if (city.mood >= content.housing.migrationMinMood && city.vacancy - city.familiesDue * content.housing.migrationFamilySize < most * content.housing.migrationFamilySize) want("house_lot");
  // The hands of a plot come before all others, so a plot is never held up by them.
  if (sownFeeds + Math.trunc((tiles * FIELD_FEEDS) / FIELD_TILES) < city.population + city.vacancy) want("flood_plot", false, view.placementCost("flood_plot", 4, 4));
  for (const row of SERVES) if ((row.id !== "steward_hall" || view.mission.hallOpen()) && city.population >= row.from && have(row.id) < Math.max(1, Math.ceil(city.population / row.each))) want(row.id);
  return wants;
}

/** True while the player owes an answer, or has goods in store for an open order. */
export function decisionOpen(view: SimView): boolean {
  const question = view.mission.question();
  if (question !== null && !question.taken) return true;
  const order = view.mission.order();
  return order !== null && (!order.answered || (order.taken > order.sent && order.goods.some((row) => row.stored > 0)));
}

const MOMENTS: readonly string[] = ["councilStepPaid", "houseTierChanged", "plotHarvested", "wareOrderAsked", "wareOrderClosed", "familyWaveAnnounced", "familyWaveCame", "councilQuestionAsked", "storesFull", "fireStarted", "buildingCollapsed", "houseSick", "goalChanged", "knotChanged"];
const DEEDS: readonly string[] = ["buildingAdded", "roadsChanged", "buildingRebuilt", "wareOrderAnswered", "wareOrderSent", "councilQuestionAnswered"];

export interface IdleDay {
  /** Day of play, from 0. */
  readonly day: number;
  readonly acted: boolean;
  readonly decision: boolean;
  readonly moment: boolean;
  readonly funds: number;
  readonly population: number;
  /** Hands without work. */
  readonly free: number;
  readonly wants: readonly Want[];
}
export const isIdle = (row: IdleDay): boolean => !row.acted && !row.decision && !row.wants.some(({ lack }) => lack === "open");

export interface Stretch {
  readonly from: number;
  readonly days: number;
  /** What stood in the way on most of its days: rings, hands, or nothing was lacking. */
  readonly why: "rings" | "hands" | "nothing";
}

/** Runs of idle days, longest first. With `quiet` a moment ends a run as well. */
export function stretchesOf(rows: readonly IdleDay[], quiet = false): Stretch[] {
  const out: Stretch[] = [];
  let run: IdleDay[] = [];
  const close = (): void => {
    const first = run[0];
    if (first === undefined) return;
    const rings = run.filter((row) => row.wants.some(({ lack }) => lack === "rings")).length;
    const hands = run.filter((row) => row.wants.length > 0 && row.wants.every(({ lack }) => lack === "hands")).length;
    const none = run.length - rings - hands;
    out.push({ from: first.day, days: run.length, why: none >= rings && none >= hands ? "nothing" : rings >= hands ? "rings" : "hands" });
    run = [];
  };
  for (const row of rows) {
    if (!isIdle(row)) { close(); continue; }
    if (quiet && row.moment) close();
    run.push(row);
  }
  close();
  return out.sort((p, q) => q.days - p.days || p.from - q.from);
}

/** The longest run of days without a deed of the player, whatever stood open: what a player who overlooks a chance lives through. */
export function longestWithoutDeed(rows: readonly IdleDay[]): number {
  let run = 0;
  let longest = 0;
  for (const row of rows) { run = row.acted ? 0 : run + 1; longest = Math.max(longest, run); }
  return longest;
}

/** Writes the days of a run down: give both functions to `runSettler`. */
export function idleBook(content: ContentDb): { readonly rows: readonly IdleDay[]; onEvent(event: SimEvent): void; onDay(view: SimView): void } {
  const rows: IdleDay[] = [];
  let acted = false;
  let moment = false;
  const openFor = new Map<string, number>();
  const fresh = (what: string, open: boolean): boolean => {
    const days = open ? (openFor.get(what) ?? 0) + 1 : 0;
    openFor.set(what, days);
    return open && days <= FRESH_DAYS;
  };
  return {
    rows,
    onEvent(event) {
      if (DEEDS.includes(event.kind)) acted = true;
      if (MOMENTS.includes(event.kind)) moment = true;
    },
    onDay(view) {
      const city = view.city();
      const now = wantsOf(view, content);
      const wants = now.map((row): Want => (row.lack === "open" && !fresh(row.what, true) ? { what: row.what, lack: "aside" } : row));
      for (const what of openFor.keys()) if (!now.some((row) => row.what === what && row.lack === "open") && what !== "answer") openFor.set(what, 0);
      rows.push({ day: rows.length, acted, decision: fresh("answer", decisionOpen(view)), moment, funds: view.funds, population: city.population, free: city.unemployed + city.seasonalHands, wants });
      acted = false;
      moment = false;
    },
  };
}

/** Real seconds of so many days at a speed of the game's clock (1, 2 or 4). */
export const secondsOf = (content: ContentDb, days: number, speed: number): number => (days * content.calendar.ticksPerDay * content.calendar.tickMs) / (1000 * speed);
