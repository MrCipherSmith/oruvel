// Why a workshop or a camp stands still, in words (mission 2): the good that is missing or in the
// way, the one cause the core names (`producer().waitsFor`, `.block`), what helps, and the place
// where the steward can do something about it. The panel, the sign and the Herald's card read this
// file, so that they name one cause and lead to one place. No rule lives here.

import type { BuildingKindDef, ContentDb, TextKey } from "@rc/content";
import type { ProducerAnswer, SimView } from "@rc/sim-core";
import type { TextParams } from "@rc/ui";

export type CraftStop = "noInput" | "outputFull";
type CraftFault = "noStore" | "storeNoRoad" | "storeNoWorkers" | "storeFull" | "far" | "flooded" | "apart";

export interface CraftWords {
  readonly why: CraftStop;
  readonly good: TextKey;
  /** What helps, as a sentence of its own. */
  readonly help: { readonly key: TextKey; readonly params?: TextParams };
  /** Id of the building at fault, or -1 where none stands. */
  readonly building: number;
}

/** Null while the producer works, and for a building that makes nothing. `allowed`: what the mission lets the steward build. */
export function craftWords(view: SimView, content: ContentDb, slot: number, allowed: (kind: number) => boolean = () => true): CraftWords | null {
  const { buildings } = view;
  const now = buildings.producer(slot);
  if (now === null || (now.idle !== "noInput" && now.idle !== "outputFull")) return null;
  const why = now.idle;
  return wordsFor(view, content, why, why === "noInput" ? now.waitsFor : now.output.good, now.block, allowed);
}

/** The same help for what a quarry or a school uses up and has none of, while it works on without; null while it has enough, and for any other building. */
export function supplyWords(view: SimView, content: ContentDb, slot: number, allowed: (kind: number) => boolean = () => true): CraftWords | null {
  const now = view.buildings.supplies(slot);
  return now === null || now.enough ? null : wordsFor(view, content, "noInput", now.good, now.block, allowed);
}

function wordsFor(view: SimView, content: ContentDb, why: CraftStop, good: number, block: ProducerAnswer["block"], allowed: (kind: number) => boolean): CraftWords {
  const { buildings } = view;
  const category = content.goods[good]?.category ?? "food";
  const words = (key: TextKey, building = -1, params?: TextParams): CraftWords => ({ why, good: content.goods[good]?.nameKey ?? "", help: { key, ...(params === undefined ? {} : { params }) }, building });
  /** The first kind that would help: who makes the good, or who keeps what was made. */
  const kindToBuild = (): BuildingKindDef | undefined =>
    content.buildings.find((kind, index) => allowed(index) && (why === "noInput" ? kind.producer?.recipes.some((recipe) => recipe.output.good === good) === true : kind.storage?.accepts.includes(category) === true));
  if (block === null) return words(`town.craft.${why}.coming`);
  const { reason, store, steps, limit } = block;
  const at = store < 0 ? -1 : buildings.slotOf(store);
  const building = { key: content.buildings[buildings.kind[at] ?? -1]?.nameKey ?? "" };
  switch (reason.slice(reason.lastIndexOf(".") + 1) as CraftFault) {
    case "noStore": {
      const kind = kindToBuild();
      return kind === undefined ? words("town.craft.nobody") : words("town.craft.build", -1, { building: { key: kind.nameKey } });
    }
    case "storeNoRoad":
      return words("town.craft.noRoad", store, { building });
    case "storeNoWorkers":
      return words("town.craft.noHands", store, { building });
    case "storeFull":
      return words("town.craft.full", store, { building });
    case "far":
      return words("town.craft.far", store, { building, steps: { key: "book.n.tiles", count: steps ?? 0 }, limit: { key: "book.n.tiles", count: limit ?? 0 } });
    case "flooded":
      return words("town.craft.flooded", store);
    case "apart":
      return words("town.craft.apart", store, { building });
  }
}
