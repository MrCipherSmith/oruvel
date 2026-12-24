// The town that `pnpm shot --fire` sets alight: plain commands on the map of seed 10, laid out
// by hand on its level plateau, two streets of lots with a cross street between them. Test
// scaffolding, not content. Coordinates are tiles (x east, y south), a building is named by
// its north-west corner.

import { straightPath, type TownCommand } from "./gameTown.js";

const road = (x0: number, y0: number, x1: number, y1: number): TownCommand => ({ kind: "placeRoad", road: "road_dirt", path: straightPath(x0, y0, x1, y1) });
const building = (id: string, x: number, y: number): TownCommand => ({ kind: "placeBuilding", building: id, x, y });

/** North-west corners along the streets; 68 and 69 are the cross street's. */
const EAST_WEST = [57, 59, 61, 63, 65] as const;
const EAST = [70, 72, 74, 76] as const;

/** Lots north and south of the north street (row 22), and of the south street (row 29), where the ground drops in the north-west. */
export const NORTH_LOTS = [...EAST_WEST, ...EAST].flatMap((x) => [{ x, y: 20 }, { x, y: 23 }]);
export const SOUTH_LOTS = [...EAST_WEST, ...EAST].flatMap((x) => [{ x, y: 27 }, { x, y: 30 }]).filter(({ x, y }) => x > 60 || y > 27);

/** Two of each, their fronts to the camera: one is shown full and one empty. */
export const GRANARIES = [{ x: 81, y: 19 }, { x: 83, y: 19 }] as const;
export const STALLS = [{ x: 78, y: 20 }, { x: 80, y: 20 }] as const;

export const POST = { x: 79, y: 30 } as const;

export const FIRE_TOWN: readonly TownCommand[] = [
  road(56, 22, 85, 22),
  road(56, 29, 82, 29),
  road(68, 18, 68, 33),
  ...[...NORTH_LOTS, ...SOUTH_LOTS].map(({ x, y }) => building("house_lot", x, y)),
  ...GRANARIES.map(({ x, y }) => building("granary", x, y)),
  ...STALLS.map(({ x, y }) => building("food_stall", x, y)),
  building("watch_post", POST.x, POST.y),
];

export const FIRE_HEADING = 315;
