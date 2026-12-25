// The one place that says which data set a mission is played with (docs/planning/m2-build-plan.md,
// task 1.1). The game, the replay tool, the settler and the tests all ask here, so that a town
// is never opened with a set it was not founded on. A save names its mission in the header of
// its envelope, a replay in its start: the set is chosen from that, before anything is decoded.
// Should a caller choose wrongly all the same, the simulation refuses the save
// ("load.otherContent").
import { loadBaseContent } from "./base";
import type { ContentDb } from "./schema/types";

const MISSION_2 = "m02_clay_and_reed";

/**
 * The content a mission is played with. Data set 2 is imported only when its mission is asked
 * for, so that it stays out of the game's first download. Any other id, a sandbox city's
 * included, has data set 1. A new ContentDb on each call, as from `loadBaseContent`.
 */
export async function loadContentFor(missionId: string): Promise<ContentDb> {
  if (missionId !== MISSION_2) return loadBaseContent();
  const { loadMission2Content } = await import("./mission2");
  return loadMission2Content();
}
