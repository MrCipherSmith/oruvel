// "First streets": the reference script behind the determinism test and the first golden
// replay. A small settlement beside the river: a street grid with junctions (so wardens
// draw from the "walkers" random stream), two watch posts, homes, a granary, a later
// extension, a demolition, and a few orders given while paused.
import type { MapDoc } from "../../packages/content/src/index";
import { demolishArea, mapFromRows, placeBuilding, placeRoad, scenario } from "./dsl";
import type { Scenario, ScenarioOptions } from "./dsl";

export const FIRST_STREETS_TICKS = 2400; // two and a half months
export const FIRST_STREETS_CHECKPOINT_EVERY = 400;

export function firstStreetsMap(): MapDoc {
  return mapFromRows("m0-first-streets", [
    "........................ff~~~ffm",
    "........................ff~~~ffm",
    "...##...................ff~~~ff.",
    "...##...................ff~~~ff.",
    "........................ff~~~ff.",
    "........................ff~~~ff.",
    "........................ff~~~ff.",
    "..............dd........ff~~~ff.",
    "..............dd........ff~~~ff.",
    "........................ff~~~ff.",
    "........................ff~~~ff.",
    "........................ff~~~ff.",
    "........................ff~~~ff.",
    "........................ff~~~ff.",
    "......................mmff~~~ff.",
    "......................mmff~~~ffm",
  ]);
}

export function firstStreets(options: ScenarioOptions = {}): Scenario {
  return scenario("first streets")
    .given(firstStreetsMap(), { checkpointEvery: FIRST_STREETS_CHECKPOINT_EVERY, ...options })
    // Day 1: the main street, two cross streets and a back street make a grid of junctions.
    .at(0,
      placeRoad("road_dirt", [2, 6], [22, 6]),
      placeRoad("road_dirt", [6, 1], [6, 12]),
      placeRoad("road_dirt", [16, 2], [16, 12]),
      placeRoad("road_dirt", [6, 10], [16, 10]),
      placeBuilding("watch_post", 7, 5),
      placeBuilding("well", 5, 5),
    )
    .at(3, placeBuilding("house_lot", 8, 7), placeBuilding("house_lot", 11, 7), placeBuilding("house_lot", 8, 3))
    // A few orders given while paused on day 2.
    .atPaused(45, placeBuilding("granary", 18, 7), placeBuilding("watch_post", 17, 5))
    .atPaused(45, placeRoad("road_dirt", [16, 2], [22, 2], [22, 6]))
    // A mistake: the dunes cannot carry a house.
    .at(60, placeBuilding("house_lot", 14, 7))
    .expectRejected(60, "reject.building.terrain")
    // Month 1, later: pave the main street's middle, add a lane across the dunes.
    .at(500, placeRoad("road_paved", [6, 6], [16, 6]), placeRoad("road_dirt", [14, 7], [14, 9], [14, 10]))
    .at(700, placeBuilding("house_lot", 11, 3), placeBuilding("well", 12, 5))
    // Month 2: clear the east end, its watch post included, and rebuild smaller.
    .at(1100, demolishArea(17, 2, 22, 5))
    .atPaused(1101, placeBuilding("watch_post", 15, 9), placeRoad("road_dirt", [17, 6], [17, 12]))
    .at(1700, demolishArea(8, 3, 9, 4), placeBuilding("well", 8, 3))
    .at(2000, placeRoad("road_dirt", [2, 6], [2, 12], [6, 12]));
}
