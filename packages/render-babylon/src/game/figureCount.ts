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

import { figuresOfWalker, postOf } from "./posts.js";
import { emptyPerson } from "./streetLife.js";
import { streetOf } from "./streetWorld.js";

export interface FigureCount {
  /** The people of the rules' walkers: a family of three is three. The donkeys behind a drover count as people: they are drawn as people are. */
  readonly walkers: number;
  /** Those who stand at their work: wardens on watch posts, vendors at stalls. */
  readonly posts: number;
  /** Townspeople out of doors, who are for the picture only. */
  readonly townspeople: number;
  /**
   * All of them. Townspeople are added up to `townspeopleUntil`, as in the picture. The people of
   * the rules are counted without a limit, so that a town beyond the cap is seen to be beyond it.
   */
  readonly all: number;
}

/** A counter for one city. Make a new one when the city is loaded anew: it holds on to its view. */
export function figureCounter(view: SimView, content: ContentDb): () => FigureCount {
  const { kinds } = loadFigures();
  const { followers } = loadPackAnimals();
  /** How many people a walker of each kind has at most, by the kind's index. */
  const most = content.walkers.kinds.map((kind) => 1 + (kinds[kind.id]?.company.length ?? 0));
  const led = content.walkers.kinds.map((kind) => followers[kind.id] ?? 0);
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
    let posts = 0;
    for (let slot = 0; slot < buildings.slots; slot++) if (postOf(view, content, slot) !== null) posts++;
    let townspeople = 0;
    street.each(view.tick, person, () => {
      if (ofWalkers + posts + townspeople >= tuning.townspeopleUntil) return false;
      townspeople++;
      return true;
    });
    return { walkers: ofWalkers, posts, townspeople, all: ofWalkers + posts + townspeople };
  };
}
