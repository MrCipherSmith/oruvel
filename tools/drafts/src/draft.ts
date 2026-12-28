// A draft mission: a folder under `missions/` that plays on the core as it is, in the place of
// mission 2, without a line in the game's own packages (README.md). This file reads such a folder
// and lays it over mission 2's raw content; `world.ts` founds towns on it and `vitePlugin.ts`
// serves it to the game's page. Both use the same documents, so a town the settler has played
// opens in the browser.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compileContent, contentTextKeys, textCatalogues } from "@rc/content";
import type { ContentDb, OwnKinds, RawContent, TextCatalogue } from "@rc/content";
import { dovarTexts, withDovar } from "@rc/content/dovar";
import { keeperTexts, withKeepers } from "@rc/content/keepers";
import { nehiruTexts, withNehiru } from "@rc/content/nehiru";
import { routeTexts, withRoutes } from "@rc/content/routes";
import { withWorks, worksTexts } from "@rc/content/works";
import { joinKinds, withCrops } from "@rc/content/mission-set";
import { OWN_KINDS, SHRINES } from "@rc/settler";
import { mission2Texts, rawMission2Content } from "@rc/content/mission-2";

export type Json = Record<string, unknown>;
export type Language = "ru" | "en";

const HERE = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(HERE, "../../..");
export const DRAFTS = resolve(HERE, "../missions");
const SHARED = resolve(HERE, "../shared");
const DATA = resolve(REPO_ROOT, "packages/content/data");
/** The mission of the game whose place a draft takes. */
export const STAND_IN = "m02_clay_and_reed";

/** What a draft's `own.json` holds: a mission's own kinds, and its moments of the voice, which join `data/voice.json` when the mission does. */
export type DraftOwn = OwnKinds & {
  /** `moments` as voice.json writes them; `lines` too, their ids without the mission's prefix. They are words on the strip and in letters: a draft has no recordings. */
  readonly voice?: { readonly moments: readonly Json[]; readonly lines: readonly Json[] };
};

export interface Draft {
  readonly id: string;
  readonly folder: string;
  readonly mission: Json;
  readonly own: DraftOwn;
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

/**
 * The trial of the Keepers (D_keepers_page): mission 2's own town with Ummelu and Kesti, their shrines and their knot, and with
 * the lentils and the fish that the two are about. It has no folder, so that it never passes for a mission to come: its map, its
 * plan and its texts are mission 2's. `pnpm shot --keepers` plays it, and `pnpm draft open --mission m90_keepers` opens it.
 */
export const KEEPERS_TRIAL = "m90_keepers";
function keepersTrial(): Draft {
  const folder = resolve(DATA, "missions", STAND_IN);
  const mission = readJson(resolve(folder, "mission.json"));
  const more = (name: string, ...ids: string[]): Json => ({ [name]: [...(mission[name] as string[]), ...ids] });
  const text = (language: Language): TextCatalogue => ({ ...(readJson(resolve(SHARED, `text.${language}.json`)) as TextCatalogue), "building.lentil_plot.name": language === "ru" ? "Надел чечевицы" : "Lentil plot" });
  const { models } = readJson(resolve(DATA, "building-models.json")) as { models: Json };
  // The jetty is one of the shared kinds already.
  const plots = OWN_KINDS.kinds.filter(({ role }) => role === "farm_plot");
  return {
    id: KEEPERS_TRIAL, folder, text: { ru: text("ru"), en: text("en") }, own: { _note: OWN_KINDS._note, buildings: plots, models: { lentil_plot: models["flood_plot"] } } as OwnKinds,
    mission: {
      ...mission, id: KEEPERS_TRIAL, ...more("allowedBuildings", ...SHRINES, "lentil_plot", "fishing_jetty"), ...more("allowedCrops", "lentils"), ...more("knots", "heard"), keepers: { arrived: ["ummelu", "kesti"] },
      // Nobody wins the trial: no letter of victory comes between the player and the Keepers.
      goals: [{ kind: "population", atLeast: 5000 }],
    },
  };
}

/**
 * The trial of trade, requests and the share (D_trade_pages): mission 2's own town with two partners by land and one by river, neighbours
 * who ask from the third year on, and two fifths of the tax for the valley. No folder, as above. `pnpm shot --valley` plays it, and
 * `pnpm draft open --mission m91_neighbours` opens it. Its numbers are made for the walk and are nobody's balance.
 */
export const VALLEY_TRIAL = "m91_neighbours";
function valleyTrial(): Draft {
  const folder = resolve(DATA, "missions", STAND_IN);
  const mission = readJson(resolve(folder, "mission.json"));
  const text = (language: Language): TextCatalogue => readJson(resolve(SHARED, `text.${language}.json`)) as TextCatalogue;
  const good = (id: string, price: number, quota: number): Json => ({ good: id, price, quota });
  const request = (from: string, id: string, units: number, months: number, rings: number): Json => ({ from, good: id, units, months, rings, residents: 60 });
  return {
    id: VALLEY_TRIAL, folder, text: { ru: text("ru"), en: text("en") }, own: {} as OwnKinds,
    mission: {
      ...mission, id: VALLEY_TRIAL, allowedBuildings: [...(mission["allowedBuildings"] as string[]), "caravan_rest", "river_dock"],
      treasury: { ...(mission["treasury"] as Json), valleySharePercent: 40 },
      trade: {
        routes: [
          { partner: "karsh_heights", kind: "land", cost: 300, months: ["sprout", "stalk", "sickle", "thresh", "dust"], load: 60, stayDays: 6, sells: [good("dates", 9, 120)], buys: [good("barley", 3, 300), good("baskets", 6, 120)] },
          { partner: "hollow_of_imrel", kind: "land", cost: 450, months: ["sprout", "sickle", "dust"], load: 60, stayDays: 6, sells: [good("dates", 8, 60)], buys: [good("pottery", 9, 120)] },
          { partner: "upper_nabet", kind: "river", cost: 700, months: ["sprout", "sickle"], load: 150, stayDays: 6, sells: [good("barley", 5, 300)], buys: [good("pottery", 8, 120)] },
        ],
      },
      requests: { fromYear: 3, askDays: 24, answerDays: 24, noticeMonth: "dust", rows: [request("tehal", "barley", 100, 8, 200)] },
      goals: [{ kind: "population", atLeast: 5000 }],
    },
  };
}

export function readDraft(id: string): Draft {
  if (id === VALLEY_TRIAL) return valleyTrial();
  if (id === KEEPERS_TRIAL) return keepersTrial();
  const folder = resolve(DRAFTS, id);
  if (!/^m\d{2}_[a-z0-9_]+$/.test(id) || !existsSync(resolve(folder, "mission.json"))) {
    throw new Error(`no draft "${id}"; there are: ${draftIds().join(", ") || "none"}`);
  }
  const text = (language: Language): TextCatalogue => ({
    ...(readJson(resolve(SHARED, `text.${language}.json`)) as TextCatalogue), ...(readIfThere(resolve(folder, `text.${language}.json`)) as TextCatalogue),
  });
  const mission = readJson(resolve(folder, "mission.json"));
  if (mission["id"] !== id) throw new Error(`${id}/mission.json names itself "${String(mission["id"])}"`);
  return { id, folder, mission, own: readIfThere(resolve(folder, "own.json")) as DraftOwn, text: { ru: text("ru"), en: text("en") } };
}

/** The stand-ins of the later buildings, walkers and crops that every draft has. */
export const later = readJson(resolve(SHARED, "later-kinds.json")) as unknown as Required<Pick<OwnKinds, "buildings" | "walkers" | "crops">>;

/** True for a draft whose mission.json names Keepers who have arrived (`keepers`, D_keepers): then their documents are laid on. */
export const hasKeepers = (draft: Draft): boolean => draft.mission["keepers"] !== undefined;

/** True for a draft whose `keepers` name this one, there from the start or coming: then the documents of that Keeper are laid on behind the others' (D_nehiru). */
const namesKeeper = (draft: Draft, id: string): boolean => {
  const { arrived = [], coming = [] } = (draft.mission["keepers"] ?? {}) as { readonly arrived?: readonly string[]; readonly coming?: readonly { readonly keeper: string }[] };
  return arrived.includes(id) || coming.some(({ keeper }) => keeper === id);
};

/** The documents a draft has laid on beside mission 2's, in this order: the module of the content package, what it adds and says. */
export const LAYERS = [
  { name: "withKeepers", file: "keepersSet", on: hasKeepers, lay: withKeepers, texts: keeperTexts },
  { name: "withDovar", file: "dovarSet", on: (draft: Draft) => namesKeeper(draft, "dovar"), lay: withDovar, texts: dovarTexts },
  { name: "withNehiru", file: "nehiruSet", on: (draft: Draft) => namesKeeper(draft, "nehiru"), lay: withNehiru, texts: nehiruTexts },
  { name: "withWorks", file: "worksSet", on: (draft: Draft) => hasWorks(draft), lay: withWorks, texts: worksTexts },
  { name: "withRoutes", file: "routesSet", on: (draft: Draft) => hasRoutes(draft), lay: withRoutes, texts: routeTexts },
] as const;
export type LayerName = (typeof LAYERS)[number]["name"];
export const layersOf = (draft: Draft) => LAYERS.filter(({ on }) => on(draft));

/** True for a draft one of whose own kinds gathers from the ground: then the rules of works are laid on (D_works), and with them silt on the fields and reserves. */
export const hasWorks = (draft: Draft): boolean => (draft.own.buildings ?? []).some((kind) => (kind["producer"] as Json | undefined)?.["gathers"] !== undefined);

/** True for a draft whose mission.json names partner towns (`trade`, D_trade_routes): then the caravan rest, the dock and who comes to them are laid on. */
export const hasRoutes = (draft: Draft): boolean => draft.mission["trade"] !== undefined;

const PLAIN = "export const rawMission2Content: RawContent =";
/** The source of the content package's `src/mission2.ts` for the page, with the Keepers, the works and the routes laid on as `rawDraft` does it. */
export function withMoreInSource(source: string, names: readonly LayerName[]): string {
  if (source.split(PLAIN).length !== 2) throw new Error("src/mission2.ts names its raw documents in another way than tools/drafts expects");
  const layers = LAYERS.filter(({ name }) => names.includes(name));
  if (layers.length === 0) return source;
  const imports = layers.map(({ name, file }) => `import { ${name} } from "./${file}";\n`).join("");
  const laidOn = layers.reduce((inner, { name }) => `${name}(${inner})`, "plainContent");
  return `${imports}${source.replace(PLAIN, "const plainContent: RawContent =")}\n${PLAIN} ${laidOn};\n`;
}

/** The mission's texts under the names mission 2's have, for what the page looks up by the mission's id. */
function standInText(draft: Draft, language: Language): TextCatalogue {
  const own = `mission.${draft.id}.`;
  const renamed = Object.entries(draft.text[language]).flatMap(([key, text]) => (key.startsWith(own) ? [[`mission.${STAND_IN}.${key.slice(own.length)}`, text] as const] : []));
  return { ...draft.text[language], ...Object.fromEntries(renamed) };
}

/** The game's voice with the draft's own moments behind it; the lines take the prefix of the mission whose place the draft has. */
function voiceOf(more: NonNullable<DraftOwn["voice"]>): Json {
  const voice = readJson(resolve(DATA, "voice.json"));
  const prefix = STAND_IN.slice(0, STAND_IN.indexOf("_"));
  return {
    ...voice, moments: [...(voice["moments"] as Json[]), ...more.moments],
    lines: [...(voice["lines"] as Json[]), ...more.lines.map((line) => ({ ...line, id: `${prefix}.${String(line["id"])}` }))],
  };
}

/** Mission 2's documents with the draft laid over them. */
export function overlayOf(draft: Draft): Overlay {
  const set1 = readJson(resolve(DATA, "buildings/set-1.json"));
  const set2 = readJson(resolve(DATA, "buildings/set-2.json"));
  const walkers = readJson(resolve(DATA, "walkers/set-2.json"));
  const housing = readJson(resolve(DATA, "housing-tiers.json"));
  const models = readJson(resolve(DATA, "building-models.json"));
  const { own } = draft;
  const kept = (language: Language): TextCatalogue => Object.assign({}, ...layersOf(draft).map(({ texts }) => texts[language])) as TextCatalogue;
  const plots = withCrops(set1["kinds"] as Json[], [...later.crops, ...(own.crops ?? [])]);
  return {
    "data/buildings/set-1.json": { ...set1, kinds: joinKinds(plots, [], own.changes) },
    "data/buildings/set-2.json": { ...set2, kinds: joinKinds(set2["kinds"] as Json[], joinKinds(later.buildings, own.buildings ?? []), own.changes) },
    "data/walkers/set-2.json": { ...walkers, kinds: joinKinds(walkers["kinds"] as Json[], joinKinds(later.walkers, own.walkers ?? [])) },
    // Without a Keeper in the town no house would pass tier 4: a draft that names none leaves the need out.
    "data/housing-tiers.json": hasKeepers(draft) ? housing : { ...housing, tiers: (housing["tiers"] as Json[]).map((tier) => ({ ...tier, worship: 0 })) },
    [`data/missions/${STAND_IN}/mission.json`]: { ...draft.mission, id: STAND_IN, order: 2 },
    ...(own.voice === undefined ? {} : { "data/voice.json": voiceOf(own.voice) }),
    "data/building-models.json": { ...models, models: { ...(models["models"] as Json), ...own.models } },
    "text/ru.json": { ...textCatalogues.ru, ...kept("ru"), ...standInText(draft, "ru") },
    "text/en.json": { ...textCatalogues.en, ...kept("en"), ...standInText(draft, "en") },
    // Mission 2's own words are laid over the shared ones when its town opens: here they are the draft's.
    [`data/missions/${STAND_IN}/text.ru.json`]: { ...mission2Texts.ru, ...standInText(draft, "ru") },
    [`data/missions/${STAND_IN}/text.en.json`]: { ...mission2Texts.en, ...standInText(draft, "en") },
  };
}

/** The draft as `compileContent` takes it. */
export function rawDraft(draft: Draft): RawContent {
  const overlay = overlayOf(draft);
  const [first, ...rules] = rawMission2Content.buildingRules;
  if (first === undefined || rules.length !== 1) throw new Error("mission 2's content has other building files than tools/drafts expects");
  const [set1, , ...others] = rawMission2Content.walkerRules;
  const raw: RawContent = {
    ...rawMission2Content,
    buildingRules: [overlay["data/buildings/set-1.json"], overlay["data/buildings/set-2.json"]],
    walkerRules: [set1, overlay["data/walkers/set-2.json"], ...others],
    housing: overlay["data/housing-tiers.json"],
    missions: [overlay[`data/missions/${STAND_IN}/mission.json`]],
  };
  return layersOf(draft).reduce<RawContent>((laid, { lay }) => lay(laid), raw);
}

export const contentOf = (draft: Draft): ContentDb => compileContent(rawDraft(draft));

/** Text keys the draft's content names and one of the languages lacks. */
export function missingTexts(draft: Draft, content: ContentDb): string[] {
  const overlay = overlayOf(draft);
  const wanted = new Set([...contentTextKeys(content), ...["town", "title", "briefing", "letter", "victory"].map((part) => `mission.${draft.id}.${part}`), ...Object.keys(draft.text.ru), ...Object.keys(draft.text.en)]);
  return (["ru", "en"] as const).flatMap((language) => {
    const catalogue = { ...(overlay[`text/${language}.json`] as TextCatalogue), ...(overlay[`data/missions/${STAND_IN}/text.${language}.json`] as TextCatalogue) };
    return [...wanted].filter((key) => (catalogue[key] ?? "") === "").map((key) => `${language}: ${key}`);
  });
}
