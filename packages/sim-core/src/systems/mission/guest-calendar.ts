// When guests from far lands come, and who (systems/mission/guests.ts tells the whole rule).
//
// A STREAM OF ITS OWN THAT NOBODY HAS TO KEEP. What is drawn after the n-th visit comes from a stream seeded from
// the town's seed and the name "guests n", exactly as the kept streams are seeded from theirs (kernel/rng.ts). So
// no other draw of the town moves, the kept streams stay as they are, and a town saved before there were guests
// draws what it would have drawn.
import { dateAtTick } from "../../kernel/calendar";
import { RNG_WORDS_PER_STREAM, nextInt, seedStream } from "../../kernel/rng";
import type { SimContext, SimState } from "../../kernel/state";
import { CALENDAR_FIRST, CALENDAR_GAP, CALENDAR_MONTH } from "./guest-state";
import type { GuestState, PeopleState } from "./guest-state";

const stream = new Uint32Array(RNG_WORDS_PER_STREAM);

function visitsOf(g: GuestState): number {
  let visits = 0;
  for (let i = 0; i < g.peoples.length; i++) visits += (g.peoples[i] as PeopleState).visits;
  return visits;
}

/** The two draws after the visits there have been: how many years over the least, and which of those who may come. */
function draw(state: SimState, spread: number, candidates: number): { years: number; who: number } {
  seedStream(stream, 0, state.seed, `guests ${String(visitsOf(state.guests))}`);
  const years = nextInt(stream, 0, spread);
  return { years, who: nextInt(stream, 0, candidates) };
}

/** Those who have come least often; not the last ones again while there is somebody else. */
function mayCome(g: GuestState): number[] {
  let least = -1;
  for (let i = 0; i < g.peoples.length; i++) {
    const { visits } = g.peoples[i] as PeopleState;
    if (least < 0 || visits < least) least = visits;
  }
  const all: number[] = [];
  for (let i = 0; i < g.peoples.length; i++) if ((g.peoples[i] as PeopleState).visits === least) all.push(i);
  const others = all.filter((i) => i + 1 !== g.lastPlusOne);
  return others.length > 0 ? others : all;
}

/** On the first day of their month, in a year they come in: which caller falls due; else -1. */
export function guestsDue(ctx: SimContext): number {
  const { state, content } = ctx;
  const g = state.guests;
  if (g.peoples.length === 0) return -1;
  const date = dateAtTick(content.calendar, state.tick);
  if (date.dayIndex !== 0 || date.monthIndex !== g.calendar[CALENDAR_MONTH]) return -1;
  const first = g.calendar[CALENDAR_FIRST] as number;
  if (g.year === 0) g.year = first + draw(state, (g.calendar[CALENDAR_FIRST + 1] as number) - first + 1, 1).years;
  if (date.yearIndex + 1 < g.year) return -1;
  const people = mayCome(g);
  return (g.peoples[people[draw(state, 1, people.length).who] as number] as PeopleState).caller;
}

/** They stand in the town: the visit counts, and the year of the next one is drawn. */
export function welcomeGuests(ctx: SimContext, people: PeopleState): void {
  const { state, content } = ctx;
  const g = state.guests;
  people.visits += 1;
  g.lastPlusOne = g.peoples.indexOf(people) + 1;
  g.answered = 0;
  const least = g.calendar[CALENDAR_GAP] as number;
  g.year = dateAtTick(content.calendar, state.tick).yearIndex + 1 + least + draw(state, (g.calendar[CALENDAR_GAP + 1] as number) - least + 1, 1).years;
}
