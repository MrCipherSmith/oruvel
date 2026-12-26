// Data set 2: the content of mission 2 (roadmap M2-02), delivery A. It is mission 1's rule
// tables with more documents on top, compiled into a ContentDb of its own.
//
// It is a separate entry of this package (`@rc/content/mission-2`) and index.ts does not
// export it, on purpose: a city is held to the data set it was founded on (dataVersion in
// saves and replays, tables as wide as the kinds), so mission 1 keeps set 1 as it is, and the
// game's first download does not carry a mission that cannot be played yet. Who has a mission's
// id asks forMission.ts, which imports this file only when mission 2 is asked for.
import buildingsSet2 from "../data/buildings/set-2.json";
import closure2 from "../data/closure-2.json";
import families from "../data/families.json";
import mission02 from "../data/missions/m02_clay_and_reed/mission.json";
import textEn from "../data/missions/m02_clay_and_reed/text.en.json";
import textRu from "../data/missions/m02_clay_and_reed/text.ru.json";
import townRisk from "../data/risk-2.json";
import services2 from "../data/services-2.json";
import strands from "../data/strands.json";
import townRules from "../data/town-rules.json";
import walkersSet1 from "../data/walkers/set-1.json";
import walkersCallers from "../data/walkers/callers-2.json";
import walkersDrover from "../data/walkers/drover-2.json";
import walkersSet2 from "../data/walkers/set-2.json";
import { rawBaseContent } from "./base";
import { compileContent } from "./compile";
import { missionSet } from "./missionSet";
import type { ContentDb, RawContent, TextCatalogues } from "./schema/types";

/**
 * What a later mission is built on: data set 2 without the drover, whom mission 2 alone needs. It does not compile by
 * itself: a later mission puts its own mission in the place of mission 2, which names him.
 */
export const sharedMission2Content: RawContent = missionSet(rawBaseContent, mission02, {
  documents: {
    buildingRules: [...rawBaseContent.buildingRules, buildingsSet2],
    // The drover of mission 1's caravan stands behind the kinds of set 1 in data set 1 and is left out here, or the
    // kinds of set 2 would change their numbers. Who calls on mission 2 stands behind them (D_naveth_caravan).
    walkerRules: [walkersSet1, walkersSet2, walkersCallers],
    moreServices: [services2],
    town: townRules,
    townRisk,
    strands,
    closureTown: closure2,
    families,
  },
});

/** Raw documents of data set 2, the drover last (D_imrel_in_mission_2). Tests copy and alter these to try other values. */
export const rawMission2Content: RawContent = {
  ...sharedMission2Content,
  walkerRules: [...(sharedMission2Content.walkerRules ?? []), walkersDrover],
};

/** Compiles data set 2. Returns a new ContentDb on each call. */
export function loadMission2Content(): ContentDb {
  return compileContent(rawMission2Content);
}

/** What only mission 2 says. It comes in one file with the data: a town that opens has its words. */
export const mission2Texts: TextCatalogues = { en: textEn, ru: textRu };
