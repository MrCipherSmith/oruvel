// How many people the map shows, counted without the engine (`@rc/render-babylon/figure-count`):
// for a tool that plays a town in Node and has to hold it to the design's cap (TR-10,
// NFR-PERF-06). The rules of who is drawn are those of the drawing layers: they ask the same
// functions (`figuresOfWalker`, `postOf`, `streetOf`). A town of a tool is one whose player
// left the townspeople on.
//
// Not counted: who is only fading, for a moment, at a door they have gone through.
//
// Nothing this file reaches when it runs may be the 3D engine; a test follows its imports.

import { loadFigures, loadPackAnimals, loadStreetLife, type ContentDb } from "@rc/content";
import type { SimView } from "@rc/sim-core";

import { figuresOfWalker, isAblazeOrRubble, postOf, postsSeen } from "./posts.js";
import { emptyPerson, STREET_DOINGS } from "./streetLife.js";
import { streetOf } from "./streetWorld.js";

export interface FigureCount {
  /** The people of the rules' walkers: a family of three is three. The donkeys behind a drover count as people: they are drawn as people are; a cart is a thing. */
  readonly walkers: number;
  /** Those who stand at their work and are drawn: wardens on watch posts, vendors at stalls. They too stop at `townspeopleUntil`. */
  readonly posts: number;
  /** The donkeys that stand in the yards of stores. */
  readonly yards: number;
  /** Townspeople out of doors, who are for the picture only. */
  readonly townspeople: number;
  /**
   * All of them. Those at their work and then the townspeople are added up to `townspeopleUntil`,
   * as in the picture. The walkers of the rules are counted without a limit, so that a town beyond the cap is seen to be beyond it.
   */
  readonly all: number;
}

/** A counter for one city. Make a new one when the city is loaded anew: it holds on to its view. */
export function figureCounter(view: SimView, content: ContentDb): () => FigureCount {
  const { kinds } = loadFigures();
  const { followers, animals, yards: places } = loadPackAnimals();
  /** How many people a walker of each kind has at most, by the kind's index. */
  const most = content.walkers.kinds.map((kind) => 1 + (kinds[kind.id]?.company.length ?? 0));
  const led = content.walkers.kinds.map((kind) => (animals[kind.id]?.body === "seedCart" ? 0 : (followers[kind.id] ?? 0)));
  const tuning = loadStreetLife();
  const street = streetOf(view, content, tuning);
  const person = emptyPerson();
  return () => {
    const { walkers, buildings } = view;
    let ofWalkers = 0;
    for (let slot = 0; slot < walkers.slots; slot++) {
      if (walkers.alive[slot] === 1) {
        const kind = walkers.kind[slot] ?? 0;
        ofWalkers += figuresOfWalker(most[kind] ?? 1, walkers.amount[slot] ?? 0) + (led[kind] ?? 0);
      }
    }
    let standing = 0;
    for (let slot = 0; slot < buildings.slots; slot++) if (postOf(view, content, slot) !== null) standing++;
    let yards = 0;
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (buildings.alive[slot] === 1 && buildings.packAnimal[slot] === 1 && !isAblazeOrRubble(buildings, slot) && places[content.buildings[buildings.kind[slot] ?? -1]?.id ?? ""] !== undefined) yards++;
    }
    const posts = postsSeen(standing, ofWalkers + yards, tuning.townspeopleUntil);
    let townspeople = 0;
    street.each(view.tick, person, () => {
      if (ofWalkers + posts + yards + townspeople >= tuning.townspeopleUntil) return false;
      townspeople++;
      return true;
    });
    return { walkers: ofWalkers, posts, yards, townspeople, all: ofWalkers + posts + yards + townspeople };
  };
}

/** Those of a plot's crew who are seen on it: how many reap, and how many there are with those who stand sheaves up. */
export interface CrewSeen {
  readonly reaping: number;
  readonly all: number;
}

/** Who is seen at the harvest at a time, by the plot's building id: only people the picture draws, after its limit. */
export function harvestersSeen(view: SimView, content: ContentDb): (time: number) => Map<number, CrewSeen> {
  const tuning = loadStreetLife();
  const street = streetOf(view, content, tuning);
  const count = figureCounter(view, content);
  const person = emptyPerson();
  const reap = STREET_DOINGS.indexOf("reap");
  const gather = STREET_DOINGS.indexOf("gather");
  const { width } = view.grid;
  return (time) => {
    const now = count();
    let room = tuning.townspeopleUntil - now.walkers - now.posts - now.yards;
    const plots = new Map<number, CrewSeen>();
    street.each(time, person, () => {
      if (room-- <= 0) return false;
      if (person.doing !== reap && person.doing !== gather) return true;
      const id = view.grid.layers.occupant[Math.floor(person.y) * width + Math.floor(person.x)] ?? -1;
      const before = plots.get(id);
      plots.set(id, { reaping: (before?.reaping ?? 0) + (person.doing === reap ? 1 : 0), all: (before?.all ?? 0) + 1 });
      return true;
    });
    return plots;
  };
}
