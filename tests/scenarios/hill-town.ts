// The ground of the scenarios about the rules of the copper hills (decision D_hill_rules): data set 2 with the documents of
// @rc/content/hills laid over it, and a drawn valley with a bed of copper, granite and a small thicket north of one street.
// No mission of the game has these rules yet. In a sandbox every building with a road has all its hands.
import { compileContent } from "../../packages/content/src/index";
import type { ContentDb, MapDoc, MissionDef, RawContent } from "../../packages/content/src/index";
import { withHills } from "../../packages/content/src/hillsSet";
import { rawMission2Content } from "../../packages/content/src/mission2";
import { createSim, loadSim } from "../../packages/sim-core/src/index";
import type { Command, SaveDoc } from "../../packages/sim-core/src/index";
import { placeBuilding, placeRoad } from "./dsl";
import type { Point } from "./dsl";
import { TICKS_PER_DAY, townOf, valley } from "./town";
import type { Town } from "./town";

export const HILL_KINDS = ["copper_diggings", "coppersmith", "granite_quarry", "wood_camp", "cord_maker", "name_cord_workshop", "cord_school", "healing_house", "block_yard"] as const;
type Json = Record<string, unknown>;

/** Mission 2 with the rules of the hills, everything they build, and the knot Many Crafts. */
export function rawHills(change: (mission: Json, raw: Json) => void = () => undefined): RawContent {
  const raw = JSON.parse(JSON.stringify(withHills(rawMission2Content))) as RawContent;
  const mission = raw.missions[0] as Json;
  mission["allowedBuildings"] = [...(mission["allowedBuildings"] as string[]), ...HILL_KINDS];
  mission["knots"] = [...(mission["knots"] as string[]), "many_crafts"];
  change(mission, raw as unknown as Json);
  return raw;
}
const compiled = compileContent(rawHills());
/** Nothing comes down and nobody falls sick by chance: these scenarios are not about the mender. */
export const hills: ContentDb = compiled.townRisk === null ? compiled : {
  ...compiled, townRisk: { ...compiled.townRisk, wear: { ...compiled.townRisk.wear, collapseChancePercent: 0 }, health: { ...compiled.townRisk.health, sickChancePercent: 0, spreadPerThousand: 0 } },
};

export const STREET = 7;
/** North-west corners. The camp and the diggings stand right under their tiles. */
export const SPOT = {
  diggings: [6, 5], diggings2: [8, 5], quarry: [12, 4], camp: [18, 5], smith: [22, 5], maker: [25, 5], yard: [22, 8], school: [28, 4], healing: [28, 8],
} as const satisfies Record<string, Point>;
/** Three tiles of copper between the two diggings, one of granite, two of the thicket. */
export const BED: readonly Point[] = [[7, 4], [8, 4], [7, 3]];
export const THICKET: readonly Point[] = [[18, 4], [19, 4]];

export function hillMap(): MapDoc {
  const map = valley(34, 7, 16);
  const resource = new Uint8Array(map.width * map.height);
  const resourceIds = ["copper_ore", "granite_block", "timber"];
  const lay = ([x, y]: Point, id: string): void => { resource[y * map.width + x] = resourceIds.indexOf(id) + 1; };
  for (const spot of BED) lay(spot, "copper_ore");
  lay([13, 3], "granite_block");
  for (const spot of THICKET) lay(spot, "timber");
  return { ...map, id: "hill-valley", resourceIds, layers: { ...map.layers, resource } };
}

export const hillSandbox = (): MissionDef => ({ ...hills.missions[0], id: "town-sandbox", startFunds: undefined, startMonth: 0, councilSteps: [], foundingFamilies: 0, goals: [] }) as unknown as MissionDef;

export function hillTown(orders: readonly Command[], db: ContentDb = hills): Town {
  const town = townOf(createSim(db, hillMap(), hillSandbox(), 5), db);
  const refused = town.order(placeRoad("road_dirt", [2, STREET], [33, STREET]), ...orders);
  if (refused.length > 0) throw new Error(`hillTown: refused ${refused.join(", ")}`);
  return town;
}

export const put = (kind: string, spot: Point): Command => placeBuilding(kind, spot[0], spot[1]);
export const days = (count: number): number => count * TICKS_PER_DAY;
export const good = (id: string): number => {
  const index = hills.goods.findIndex((one) => one.id === id);
  if (index < 0) throw new Error(`no good ${id}`);
  return index;
};

/** The same town with something of its save changed. */
export function altered(town: Town, change: (doc: SaveDoc) => void, db: ContentDb = hills): Town {
  const doc = town.sim.serialize();
  change(doc);
  return townOf(loadSim(db, doc), db);
}
