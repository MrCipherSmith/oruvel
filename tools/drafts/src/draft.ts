// A draft mission: a folder under `missions/` that plays on the core as it is, in the place of
// mission 2, without a line in the game's own packages (README.md). This file reads such a folder
// and lays it over mission 2's raw content; `world.ts` founds towns on it and `vitePlugin.ts`
// serves it to the game's page. Both use the same documents, so a town the settler has played
// opens in the browser.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compileContent, contentTextKeys, textCatalogues } from "@rc/content";
import type { ContentDb, RawContent, TextCatalogue } from "@rc/content";
import { rawMission2Content } from "@rc/content/mission-2";

export type Json = Record<string, unknown>;
export type Language = "ru" | "en";

const HERE = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(HERE, "../../..");
export const DRAFTS = resolve(HERE, "../missions");
const SHARED = resolve(HERE, "../shared");
/** The mission of the game whose place a draft takes. */
export const STAND_IN = "m02_clay_and_reed";

/** What a mission needs beside the shared stand-ins, or otherwise than they have it (`own.json`). Every part may be left out. */
export interface OwnKinds {
  /** Further building kinds, as `packages/content/data/buildings/set-2.json` writes them. */
  readonly buildings?: readonly Json[];
  readonly walkers?: readonly Json[];
  /** Further crops of the flood plot. */
  readonly crops?: readonly Json[];
  /** Fields of a kind that is there already, by its id: laid over it, top level only. */
  readonly changes?: Readonly<Record<string, Json>>;
  /** Built models by building id, as `buildings/<recipe>` (`packages/content/data/building-models.json`). Without one a building is a plain box. */
  readonly models?: Readonly<Record<string, readonly string[]>>;
  /** Lines of the closure table that this mission is meant to miss, by their id, with the reason: `{"A7": "half the food is bought"}`. */
  readonly accepted?: Readonly<Record<string, string>>;
}

export interface Draft {
  readonly id: string;
  readonly folder: string;
  readonly mission: Json;
  readonly own: OwnKinds;
  readonly text: Readonly<Record<Language, TextCatalogue>>;
}

/** The documents of the content package that a draft lays itself over, by path below `packages/content`. */
export type Overlay = Readonly<Record<string, unknown>>;

const readJson = (path: string): Json => JSON.parse(readFileSync(path, "utf8")) as Json;
const readIfThere = (path: string): Json => (existsSync(path) ? readJson(path) : {});

/** Every folder under `missions/` that holds a mission file, in the order of the names. */
export function draftIds(): string[] {
  if (!existsSync(DRAFTS)) return [];
  return readdirSync(DRAFTS).filter((id) => existsSync(resolve(DRAFTS, id, "mission.json"))).sort();
}

export function readDraft(id: string): Draft {
  const folder = resolve(DRAFTS, id);
  if (!/^m\d{2}_[a-z0-9_]+$/.test(id) || !existsSync(resolve(folder, "mission.json"))) {
    throw new Error(`no draft "${id}"; there are: ${draftIds().join(", ") || "none"}`);
  }
  const text = (language: Language): TextCatalogue => ({
    ...(readJson(resolve(SHARED, `text.${language}.json`)) as TextCatalogue), ...(readIfThere(resolve(folder, `text.${language}.json`)) as TextCatalogue),
  });
  const mission = readJson(resolve(folder, "mission.json"));
  if (mission["id"] !== id) throw new Error(`${id}/mission.json names itself "${String(mission["id"])}"`);
  return { id, folder, mission, own: readIfThere(resolve(folder, "own.json")) as OwnKinds, text: { ru: text("ru"), en: text("en") } };
}

const later = readJson(resolve(SHARED, "later-kinds.json")) as unknown as Required<Pick<OwnKinds, "buildings" | "walkers" | "crops">>;
const DATA = resolve(REPO_ROOT, "packages/content/data");

/** Kinds by id: `more` after `kinds`; one that is there already is replaced where it stands. */
function joined(kinds: readonly Json[], more: readonly Json[], changes: Readonly<Record<string, Json>> = {}): Json[] {
  const all = kinds.map((kind) => more.find((other) => other["id"] === kind["id"]) ?? kind);
  all.push(...more.filter((kind) => !kinds.some((other) => other["id"] === kind["id"])));
  return all.map((kind) => ({ ...kind, ...changes[String(kind["id"])] }));
}

/** The mission's texts under the names mission 2's have, for what the page looks up by the mission's id. */
function standInText(draft: Draft, language: Language): TextCatalogue {
  const own = `mission.${draft.id}.`;
  const renamed = Object.entries(draft.text[language]).flatMap(([key, text]) => (key.startsWith(own) ? [[`mission.${STAND_IN}.${key.slice(own.length)}`, text] as const] : []));
  return { ...draft.text[language], ...Object.fromEntries(renamed) };
}

/** Mission 2's documents with the draft laid over them. */
export function overlayOf(draft: Draft): Overlay {
  const set1 = readJson(resolve(DATA, "buildings/set-1.json"));
  const set2 = readJson(resolve(DATA, "buildings/set-2.json"));
  const walkers = readJson(resolve(DATA, "walkers/set-2.json"));
  const housing = readJson(resolve(DATA, "housing-tiers.json"));
  const models = readJson(resolve(DATA, "building-models.json"));
  const { own } = draft;
  const plots = (set1["kinds"] as Json[]).map((kind): Json => {
    const plot = kind["plot"] as Json | undefined;
    if (plot === undefined) return kind;
    const crops = [...(plot["crops"] as Json[]), ...later.crops, ...(own.crops ?? [])];
    const last = new Map(crops.map((crop) => [crop["good"], crop]));
    return { ...kind, plot: { ...plot, crops: [...last.values()] } };
  });
  return {
    "data/buildings/set-1.json": { ...set1, kinds: joined(plots, [], own.changes) },
    "data/buildings/set-2.json": { ...set2, kinds: joined(set2["kinds"] as Json[], joined(later.buildings, own.buildings ?? []), own.changes) },
    "data/walkers/set-2.json": { ...walkers, kinds: joined(walkers["kinds"] as Json[], joined(later.walkers, own.walkers ?? [])) },
    // The core has no Keepers yet and never meets this need, so no house would pass tier 4: a draft leaves it out.
    "data/housing-tiers.json": { ...housing, tiers: (housing["tiers"] as Json[]).map((tier) => ({ ...tier, worship: 0 })) },
    [`data/missions/${STAND_IN}/mission.json`]: { ...draft.mission, id: STAND_IN, order: 2 },
    "data/building-models.json": { ...models, models: { ...(models["models"] as Json), ...own.models } },
    "text/ru.json": { ...textCatalogues.ru, ...standInText(draft, "ru") },
    "text/en.json": { ...textCatalogues.en, ...standInText(draft, "en") },
  };
}

/** The draft as `compileContent` takes it. */
export function rawDraft(draft: Draft): RawContent {
  const overlay = overlayOf(draft);
  const [first, ...rules] = rawMission2Content.buildingRules;
  if (first === undefined || rules.length !== 1) throw new Error("mission 2's content has other building files than tools/drafts expects");
  const [set1, , ...others] = rawMission2Content.walkerRules;
  return {
    ...rawMission2Content,
    buildingRules: [overlay["data/buildings/set-1.json"], overlay["data/buildings/set-2.json"]],
    walkerRules: [set1, overlay["data/walkers/set-2.json"], ...others],
    housing: overlay["data/housing-tiers.json"],
    missions: [overlay[`data/missions/${STAND_IN}/mission.json`]],
  };
}

export const contentOf = (draft: Draft): ContentDb => compileContent(rawDraft(draft));

/** Text keys the draft's content names and one of the languages lacks. */
export function missingTexts(draft: Draft, content: ContentDb): string[] {
  const overlay = overlayOf(draft);
  const wanted = new Set([...contentTextKeys(content), ...["town", "title", "briefing", "letter", "victory"].map((part) => `mission.${draft.id}.${part}`), ...Object.keys(draft.text.ru), ...Object.keys(draft.text.en)]);
  return (["ru", "en"] as const).flatMap((language) => {
    const catalogue = overlay[`text/${language}.json`] as TextCatalogue;
    return [...wanted].filter((key) => (catalogue[key] ?? "") === "").map((key) => `${language}: ${key}`);
  });
}
