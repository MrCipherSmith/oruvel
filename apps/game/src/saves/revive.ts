// Makes a city of a save's document: the one way the game does it, so that every path
// (Continue, the saves screen, a load from the menu, a copy brought back) treats a save alike.

import type { ContentDb } from "@rc/content";
import { dropRetiredGoods } from "@rc/save";
import { loadSim, type SaveDoc, type Sim } from "@rc/sim-core";

import { FIRST_MISSION, knownMission } from "../campaign";
import { loadMission } from "../mission";

/**
 * Stock of a good that has left the goods list is dropped first, and the count is noted
 * (packages/save/src/retired-goods.ts); then the core loads the document and checks it.
 */
export function reviveCity(content: ContentDb, doc: SaveDoc): Sim {
  const cleared = dropRetiredGoods(doc, content);
  for (const row of cleared.dropped) console.info(`save: dropped ${String(row.units)} of retired good "${row.good}" from ${String(row.places)} buildings`);
  return loadSim(content, cleared.doc);
}

/**
 * A city with the data of the mission its save names, fetched first when it is not there yet.
 * A mission this build does not know is tried with the first one's data: the core then
 * refuses it as another mission's save, and it stays untouched.
 */
export async function reviveWithItsMission(doc: SaveDoc): Promise<Sim> {
  const { content } = await loadMission(knownMission(doc.missionId) ?? FIRST_MISSION);
  return reviveCity(content, doc);
}
