// What a player has before their eyes while a town is played: the settler plays a mission, the
// watch listens to it as in the game, and the Herald draws its cards by the real time a town at one
// speed takes. Nobody touches a card. Counted: how often a card comes open, and how much stands at
// once (M2-22; D_hints_and_topics). One town can be told to several Heralds.
import type { GameDay, Herald } from "../../apps/game/src/herald/herald";
import { createTownWatch } from "../../apps/game/src/herald/watch";
import { runSettler } from "../../tools/settler/src/run";
import type { World } from "../../tools/settler/src/world";

export interface Listener {
  readonly name: string;
  readonly speed: 1 | 2 | 4;
  readonly herald: Herald;
}

export interface CardCount {
  readonly name: string;
  readonly speed: number;
  /** Hours of real time the town took at this speed. */
  readonly hours: number;
  /** Cards that came open, and the same for an hour of play. */
  readonly opened: number;
  readonly openedPerHour: number;
  /** Of those the warnings: what takes the one line of news over an upright phone's map. For an hour of play, and the share of the time. */
  readonly warningsPerHour: number;
  readonly percentWithWarning: number;
  /** Share of the time with at least one card open, in percent; the most open at once. */
  readonly percentWithCard: number;
  readonly mostOpen: number;
  /** Cards and chips together: the mean over the time in tenths, and the most. */
  readonly meanTenths: number;
  readonly most: number;
  /** Cards that came open, by subject where cards have one, else by topic. */
  readonly by: Readonly<Record<string, number>>;
}

const LOOK_MS = 1000;

export function countCards(world: World, seed: number, years: number, listeners: readonly Listener[]): CardCount[] {
  const { content } = world.start;
  const { calendar } = content;
  const daysPerYear = calendar.daysPerMonth * calendar.months.length;
  const lanes = listeners.map((listener) => ({
    ...listener, stepMs: calendar.tickMs / listener.speed, now: 0, looked: 0, looks: 0, opened: 0, warnings: 0, withWarning: 0, withCard: 0, mostOpen: 0, sum: 0, most: 0, before: new Set<number>(), by: {} as Record<string, number>,
  }));
  let watch: ReturnType<typeof createTownWatch> | null = null;
  let steps = 0;
  runSettler(world, seed, {
    years,
    onStep(events, view) {
      watch ??= createTownWatch({ view, content });
      steps += 1;
      const days = Math.floor(view.tick / calendar.ticksPerDay);
      const dayOfYear = days % daysPerYear;
      const today: GameDay = { year: Math.floor(days / daysPerYear) + 1, monthKey: calendar.months[Math.floor(dayOfYear / calendar.daysPerMonth)]?.nameKey ?? "", day: (dayOfYear % calendar.daysPerMonth) + 1 };
      const messages = [...watch.events(events), ...watch.look()];
      const over = watch.over();
      const states = watch.standing.bind(watch);
      let standing: ReturnType<typeof states> | null = null;
      for (const lane of lanes) {
        lane.now += lane.stepMs;
        for (const message of messages) lane.herald.post(message, lane.now, today);
        for (const topic of over) lane.herald.retract(topic, lane.now);
        // The game counts again and draws a few times a second; here once.
        if (messages.length === 0 && lane.now - lane.looked < LOOK_MS) continue;
        lane.looked = lane.now;
        standing ??= states();
        lane.herald.recount(standing, lane.now);
        const { cards, chips = [] } = lane.herald.sample();
        for (const card of cards) {
          if (lane.before.has(card.id)) continue;
          lane.opened += 1;
          if (card.severity === "warning") lane.warnings += 1;
          const name = card.subject ?? card.topic;
          lane.by[name] = (lane.by[name] ?? 0) + 1;
        }
        lane.before = new Set(cards.flatMap((card) => [card.id, ...(card.others ?? []).map((line) => line.id)]));
        lane.looks += 1;
        if (cards.length > 0) lane.withCard += 1;
        if (cards.some((card) => card.severity === "warning")) lane.withWarning += 1;
        lane.mostOpen = Math.max(lane.mostOpen, cards.length);
        lane.sum += cards.length + chips.length;
        lane.most = Math.max(lane.most, cards.length + chips.length);
      }
    },
  });
  return lanes.map((lane) => {
    const hours = (steps * lane.stepMs) / 3_600_000;
    return {
      name: lane.name, speed: lane.speed, hours: Math.round(hours * 100) / 100, opened: lane.opened, openedPerHour: Math.round(lane.opened / hours),
      warningsPerHour: Math.round(lane.warnings / hours), percentWithWarning: Math.round((lane.withWarning * 100) / lane.looks),
      percentWithCard: Math.round((lane.withCard * 100) / lane.looks), mostOpen: lane.mostOpen, meanTenths: Math.round((lane.sum * 10) / lane.looks), most: lane.most, by: lane.by,
    };
  });
}
