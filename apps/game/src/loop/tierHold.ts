// What holds back the houses a goal asks for, in one line: the overview of the town and the guide,
// once all its steps are done, say it alike.

import type { ContentDb } from "@rc/content";
import type { SimView } from "@rc/sim-core";
import type { ReasonLine } from "@rc/ui";

import type { Home } from "./townStores";

/** What most homes under a step of housing lack for the next one. */
export function tierHold(view: SimView, content: ContentDb, tier: number, homes: readonly Home[], highest: number): ReasonLine | null {
  const counts = new Map<string, { homes: number; line: (homes: number) => ReasonLine }>();
  const note = (id: string, line: (homes: number) => ReasonLine): void => {
    const known = counts.get(id);
    if (known === undefined) counts.set(id, { homes: 1, line });
    else known.homes += 1;
  };
  for (const { slot, house } of homes) {
    if (house.tier >= tier || house.tier >= highest) continue;
    if (house.riseHold === "tax") note("tax", () => ({ key: "council.hold.tax", showMe: { page: "treasury" } }));
    else if (house.riseHold === "months") note("months", (count) => ({ key: "council.hold.months", params: { homes: count } }));
    // The first need that is not met, in the core's own order: one word for every home.
    const need = [...house.needs, ...(house.nextNeeds ?? [])].find((line) => !line.met);
    if (need === undefined || house.riseHold === "tax" || house.riseHold === "months") continue;
    const what = need.need === "need.good" ? content.goods[need.good]?.nameKey : need.need === "need.service" ? content.services[need.service]?.nameKey : undefined;
    const place = { select: { kind: "building" as const, id: view.buildings.idAt(slot) } };
    note(`${need.need} ${what ?? ""}`, (count) => ({
      key: "council.hold.need", params: { homes: count, what: { key: what ?? need.need } },
      showMe: need.need === "need.good" || need.need === "need.food" ? { page: "stores" } : place,
    }));
  }
  let most: { homes: number; line: (homes: number) => ReasonLine } | null = null;
  for (const entry of counts.values()) if (most === null || entry.homes > most.homes) most = entry;
  return most === null ? null : most.line(most.homes);
}
