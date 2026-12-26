// Which built models draw which building (data/building-models.json): for the picture only, so it
// is kept apart from ContentDb, like the signs and the street life.
import raw from "../data/building-models.json";
import { asArray, asBool, asId, asObject, ContentError, rejectUnknownKeys, requireNote } from "./schema/validate";

export interface BuildingModelDef {
  /** One file per look, in order, relative to the kit folder and without an extension. */
  readonly stages: readonly string[];
  /** True for flat one-tile pieces that are repeated over the footprint (field plots); false for one model that fills it. */
  readonly perTile: boolean;
  /** True for a kind with two looks, nobody at work and hands at work, in that order. */
  readonly byHands?: boolean;
  /** True for a kind that grows (a grove), with three looks: young, grown, bearing fruit, in that order. */
  readonly byAge?: boolean;
}

/** By building id. */
export type BuildingModelsDef = Readonly<Record<string, BuildingModelDef>>;

const PATH = "building-models";
const FILE = /^(buildings|ground)\/[a-z0-9_]+$/;

function modelOf(value: unknown, path: string): BuildingModelDef {
  const doc = Array.isArray(value) ? { stages: value as unknown[] } : asObject(value, path);
  rejectUnknownKeys(doc, path, ["stages", "perTile", "byHands", "byAge"]);
  const stages = asArray(doc["stages"], `${path}.stages`, 1).map((file, i) => {
    if (typeof file !== "string" || !FILE.test(file)) throw new ContentError(`${path}.stages[${String(i)}]`, "expected a built model such as \"buildings/well\"");
    return file;
  });
  const byHands = doc["byHands"] !== undefined && asBool(doc["byHands"], `${path}.byHands`);
  if (byHands && stages.length !== 2) throw new ContentError(`${path}.stages`, "a kind that looks different with hands has two looks");
  const byAge = doc["byAge"] !== undefined && asBool(doc["byAge"], `${path}.byAge`);
  if (byAge && (byHands || stages.length !== 3)) throw new ContentError(`${path}.stages`, "a kind that grows has three looks: young, grown, bearing");
  return { stages, perTile: doc["perTile"] !== undefined && asBool(doc["perTile"], `${path}.perTile`), ...(byHands ? { byHands } : {}), ...(byAge ? { byAge } : {}) };
}

export function compileBuildingModels(value: unknown): BuildingModelsDef {
  const doc = asObject(value, PATH);
  requireNote(doc, PATH);
  rejectUnknownKeys(doc, PATH, ["_note", "models"]);
  const models = asObject(doc["models"], `${PATH}.models`);
  return Object.fromEntries(Object.keys(models).map((id) => [asId(id, `${PATH}.models`), modelOf(models[id], `${PATH}.models.${id}`)]));
}

/** Raw document of the shipped data; tests copy and alter it. */
export const rawBuildingModels: unknown = raw;

export function loadBuildingModels(): BuildingModelsDef {
  return compileBuildingModels(raw);
}
