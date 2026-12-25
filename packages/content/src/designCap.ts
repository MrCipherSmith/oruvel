// The size of town the game is designed for (data/design-cap.json; PRD 6.2, `city.designCap.*`):
// what a scripted run of a mission is held to (TR-10, NFR-PERF-06). No rule and no picture
// reads it, so it is kept apart from ContentDb.

import raw from "../data/design-cap.json";
import { asInt, asObject, rejectUnknownKeys, requireNote } from "./schema/validate";
import { loadStreetLife } from "./streetLife";

export interface DesignCapDef {
  /** Placed buildings, plots and beautification pieces; roads are not counted. */
  readonly buildingInstances: number;
  /** Everybody drawn at once: `figuresMax` of street-life.json, where the drawing takes it from too. */
  readonly figuresRendered: number;
  /** The share of either cap, in percent, that a run which meets a mission's goals may reach. */
  readonly goalRunSharePercent: number;
}

export function compileDesignCap(value: unknown, figuresMax: number): DesignCapDef {
  const path = "design-cap";
  const doc = asObject(value, path);
  requireNote(doc, path);
  rejectUnknownKeys(doc, path, ["_note", "buildingInstances", "goalRunSharePercent"]);
  return {
    buildingInstances: asInt(doc["buildingInstances"], `${path}.buildingInstances`, 1, 100_000),
    figuresRendered: figuresMax,
    goalRunSharePercent: asInt(doc["goalRunSharePercent"], `${path}.goalRunSharePercent`, 1, 100),
  };
}

export function loadDesignCap(): DesignCapDef {
  return compileDesignCap(raw, loadStreetLife().figuresMax);
}
