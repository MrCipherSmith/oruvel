// The data set of a later mission: an earlier mission's documents with its own on top
// (D_level_is_a_folder). What a mission needs of its own stands in its folder, in `own.json`, in
// the shape a draft under tools/drafts writes it, so that a finished draft joins with its folder.
//
// The order of the kinds decides their numbers in towns and replays: kinds that are there keep
// their places, new ones stand behind them, and a document that nothing changes is handed on as it is.
import type { RawContent } from "./schema/types";
import { ContentError, asArray, asObject, rejectUnknownKeys, requireNote } from "./schema/validate";

type Json = Readonly<Record<string, unknown>>;
type Changes = Readonly<Record<string, Json>>;

/** `own.json`: what a mission has beside the set it builds on, or otherwise than that set. Every part may be left out. */
export interface OwnKinds {
  /** Further building kinds, as `data/buildings/set-2.json` writes them. One whose id is there already takes that one's place. */
  readonly buildings?: readonly Json[];
  readonly walkers?: readonly Json[];
  /** Further crops of the flood plot. */
  readonly crops?: readonly Json[];
  /** Fields of a building kind that is there already, by its id: laid over it, top level only. */
  readonly changes?: Changes;
  /** A draft's alone: built models by building id. A shipped mission's stand in `data/building-models.json`, which the first download has. Written as there. */
  readonly models?: Readonly<Record<string, readonly string[] | Json>>;
  /** Lines of the closure table that this mission is meant to miss, by their id, with the reason: `{"A7": "half the food is bought"}`. */
  readonly accepted?: Readonly<Record<string, string>>;
}

/** Kinds by id: `more` after `kinds`; one that is there already is replaced where it stands. */
export function joinKinds(kinds: readonly Json[], more: readonly Json[], changes: Changes = {}): Json[] {
  const all = kinds.map((kind) => more.find((other) => other["id"] === kind["id"]) ?? kind);
  all.push(...more.filter((kind) => !kinds.some((other) => other["id"] === kind["id"])));
  return all.map((kind) => {
    const change = changes[String(kind["id"])];
    return change === undefined ? kind : { ...kind, ...change };
  });
}

interface Strand { readonly id: string; readonly knots: readonly unknown[] }
interface MoreKnots { readonly knots: readonly { readonly id: string; readonly strand: string; readonly nameKey: string; readonly condition: unknown }[] }

/** `strands.json` with further knots, each last on the strand it names. Memory is the last strand, so its new knots change no number. */
export function withKnots(strands: unknown, more: MoreKnots): unknown {
  const raw = strands as { readonly strands: readonly Strand[] };
  const of = (strand: string): unknown[] => more.knots.filter((knot) => knot.strand === strand).map(({ id, nameKey, condition }) => ({ id, nameKey, condition }));
  return { ...raw, strands: raw.strands.map((strand) => ({ ...strand, knots: [...strand.knots, ...of(strand.id)] })) };
}

const FLOOD_PLOT = "flood_plot";

/** The kinds with further crops on the flood plot; the last word on a crop counts. */
export function withCrops(kinds: readonly Json[], more: readonly Json[]): readonly Json[] {
  if (more.length === 0) return kinds;
  return kinds.map((kind) => {
    if (kind["id"] !== FLOOD_PLOT || kind["plot"] === undefined) return kind;
    const plot = kind["plot"] as Json;
    const crops = new Map([...(plot["crops"] as readonly Json[]), ...more].map((crop) => [crop["good"], crop]));
    return { ...kind, plot: { ...plot, crops: [...crops.values()] } };
  });
}

const kindsOf = (doc: unknown): readonly Json[] => asArray(asObject(doc, "set")["kinds"], "set.kinds", 0) as readonly Json[];
const listOf = (own: Json, part: string): readonly Json[] =>
  asArray(own[part] ?? [], `own.${part}`, 0).map((entry, i) => asObject(entry, `own.${part}[${String(i)}]`));

/** The files of one table with a mission's own kinds: replaced where they stand, new ones in a file of their own behind the others. */
function filesWith(files: readonly unknown[], own: Json, more: readonly Json[], changed: (kinds: readonly Json[]) => readonly Json[] = (kinds) => kinds): unknown[] {
  const known = new Set(files.flatMap((file) => kindsOf(file).map((kind) => kind["id"])));
  const replacing = more.filter((kind) => known.has(kind["id"]));
  const added = more.filter((kind) => !known.has(kind["id"]));
  const laidOver = files.map((file) => {
    const before = kindsOf(file);
    const after = changed(joinKinds(before, replacing.filter((kind) => before.some((other) => other["id"] === kind["id"]))));
    return after.every((kind, i) => kind === before[i]) ? file : { ...(file as Json), kinds: after };
  });
  return added.length === 0 ? laidOver : [...laidOver, { _note: own["_note"], kinds: changed(added) }];
}

/**
 * The raw documents of a later mission. `on` is the set it builds on; `documents` are whole
 * documents in the place of that set's; `own` is the mission's `own.json`, when it has one.
 */
export function missionSet(on: RawContent, mission: unknown, { own, documents = {} }: { readonly own?: unknown; readonly documents?: Partial<RawContent> } = {}): RawContent {
  const base: RawContent = { ...on, ...documents, missions: [mission] };
  if (own === undefined) return base;
  const doc = asObject(own, "own");
  requireNote(doc, "own");
  rejectUnknownKeys(doc, "own", ["_note", "buildings", "walkers", "crops", "changes", "models", "accepted"]);
  if (Object.keys(asObject(doc["models"] ?? {}, "own.models")).length > 0) throw new ContentError("own.models", "the models of a shipped mission stand in data/building-models.json");
  const changes = asObject(doc["changes"] ?? {}, "own.changes") as Changes;
  const crops = listOf(doc, "crops");
  const buildingRules = filesWith(base.buildingRules, doc, listOf(doc, "buildings"), (kinds) => joinKinds(withCrops(kinds, crops), [], changes));
  const ids = new Set(buildingRules.flatMap((file) => kindsOf(file).map((kind) => kind["id"])));
  for (const id of [...Object.keys(changes), ...(crops.length > 0 ? [FLOOD_PLOT] : [])]) {
    if (!ids.has(id)) throw new ContentError("own.changes", `there is no building kind "${id}" to change`);
  }
  return { ...base, buildingRules, walkerRules: filesWith(base.walkerRules, doc, listOf(doc, "walkers")) };
}
