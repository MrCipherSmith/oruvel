// What a player has before their eyes while a town is played: the settler plays a mission, the
// watch listens to it as in the game, and the Herald shows its cards by the real time a town at one
// speed takes. Nobody touches a card. Counted: how often a card comes, for how much of the time one stands,
// and what the bell has at the end (M2-22; D_hints_and_topics; D_messages_into_the_bell). One town can be told to several Heralds.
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
  /** Cards that came, and the same for an hour of play. */
  readonly opened: number;
  readonly openedPerHour: number;
  /** Of those the warnings: what takes the one line of news over an upright phone's map, for an hour of play. */
  readonly warningsPerHour: number;
  /** Share of the time with a card, in percent. */
  readonly percentWithCard: number;
  /** The shortest time a card stood, in milliseconds. */
  readonly shortestMs: number;
  /** Lines that went to the bell, with a card or without, for an hour of play. */
  readonly linesPerHour: number;
  /** Matters that stood open at once: the most. */
  readonly mostOpen: number;
  /** Cards that came, by subject. */
  readonly by: Readonly<Record<string, number>>;
}

const LOOK_MS = 500;

export function countCards(world: World, seed: number, years: number, listeners: readonly Listener[]): CardCount[] {
  const { content } = world.start;
  const { calendar } = content;
  const daysPerYear = calendar.daysPerMonth * calendar.months.length;
  const lanes = listeners.map((listener) => ({
    ...listener, stepMs: calendar.tickMs / listener.speed, now: 0, looked: 0, opened: 0, warnings: 0, withCard: 0, shortest: Number.POSITIVE_INFINITY, lines: new Set<number>(), mostOpen: 0,
    shown: null as { readonly id: number; readonly since: number } | null, by: {} as Record<string, number>,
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
        // The game counts the states again twice a second.
        if (messages.length > 0 || lane.now - lane.looked >= LOOK_MS) {
          lane.looked = lane.now;
          standing ??= states();
          lane.herald.recount(standing, lane.now);
        } else lane.herald.advance(lane.now);
        const { card, log } = lane.herald.sample();
        if (card !== null) lane.withCard += 1;
        for (const line of log) if (line.quiet !== true) lane.lines.add(line.id);
        lane.mostOpen = Math.max(lane.mostOpen, log.filter((line) => line.open === true).length);
        if (card?.id === lane.shown?.id) continue;
        if (lane.shown !== null) lane.shortest = Math.min(lane.shortest, lane.now - lane.shown.since);
        lane.shown = card === null ? null : { id: card.id, since: lane.now };
        if (card === null) continue;
        lane.opened += 1;
        if (card.severity === "warning") lane.warnings += 1;
        const name = card.subject ?? card.topic;
        lane.by[name] = (lane.by[name] ?? 0) + 1;
      }
    },
  });
  return lanes.map((lane) => {
    const hours = (steps * lane.stepMs) / 3_600_000;
    return {
      name: lane.name, speed: lane.speed, hours: Math.round(hours * 100) / 100, opened: lane.opened, openedPerHour: Math.round(lane.opened / hours),
      warningsPerHour: Math.round(lane.warnings / hours), percentWithCard: Math.round((lane.withCard * 100) / Math.max(1, steps)), shortestMs: Math.round(lane.shortest),
      linesPerHour: Math.round(lane.lines.size / hours), mostOpen: lane.mostOpen, by: lane.by,
    };
  });
}
