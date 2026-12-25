// How a need of a house is called, wherever it is told: in the house's panel, in the sentence of the
// guide and on the Herald's card. One need has one name (evening builder D-4, D-14): a good or a
// service is called by its own name and not "goods" or "services", and the water of the better
// houses is called clean water, because a well beside the house gives water and not that.

import type { ContentDb, TextKey } from "@rc/content";
import type { HouseAnswer, NeedLine } from "@rc/sim-core";

export interface NeedWords {
  readonly labelKey: TextKey;
  /** What stands beside the name, where "there" or "missing" would not say enough. */
  readonly stateKey?: TextKey;
}

/** Water that only a carrier brings: more than the level a well gives. */
const isCarried = (line: NeedLine): boolean => line.need === "need.water" && line.want > 1;

export function needWords(content: ContentDb, line: NeedLine): NeedWords {
  if (isCarried(line)) return { labelKey: "service.clean_water.name", ...(line.met ? {} : { stateKey: "ui.inspector.need.failing.carried" }) };
  const named = (line.good < 0 ? undefined : content.goods[line.good]) ?? (line.service < 0 ? undefined : content.services[line.service]);
  if (named !== undefined) return { labelKey: named.nameKey };
  // How pleasant a place is comes in degrees: it is enough or it is not.
  return { labelKey: line.need, ...(line.need === "need.desirability" && line.met ? { stateKey: "ui.inspector.need.enough" } : {}) };
}

/**
 * What a house that was found wanting at the last monthly check lacks now: the first unmet need of
 * its step, or null when all of it has come back. The core counts once a month, so its warning
 * stands until the next check also over a house that has everything again (evening builder D-3).
 */
export const lacksNow = (house: Pick<HouseAnswer, "warning" | "needs">): NeedLine | null => (house.warning ? (house.needs.find((line) => !line.met) ?? null) : null);
