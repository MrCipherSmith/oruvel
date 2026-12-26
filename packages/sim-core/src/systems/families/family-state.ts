// What a town keeps of its families (decision D_families_and_ages; docs/planning/families-and-ages.md, 3.7), with
// everything that keeps it: how it starts, how it is saved, read back and hashed (docs/state-field-checklist.md). It
// is one section of the state and of the save document (`systems.families`).
//
// THE TABLE has a row for every building slot and a column for every year of life: how many people of that house are in
// it. The sum of a row equals the residents of the house; a free slot, another building and a town
// without the rule read zero. A second column of its own counts who of the house looks for a home.
//
// THE NUMBERS OF THE TOWN are saved with a list of their names, as the Keepers' are. A name a save does not have reads as 0,
// so 0 must always be the value of a town that never heard of the number; a name this build does not have is
// refused unless it is 0. So a later rule can bring a number of its own without a new save version.
//
// CHANCE. The rule draws from four words of its own, which are seeded when it begins. They are no stream of
// `state.rng`, because every town hashes all of those: one more would change the hash of every town there is.
//
// THE HASH of a town without the rule holds nothing of this section, so that such a town keeps every hash it had.
import { LIFE_YEARS } from "@rc/content";
import type { ContentDb, FamiliesDef, MissionDef, MissionSpec } from "@rc/content";
import type { BuildingStore } from "../../entities/buildings";
import { createWide, hashWide, packWide, wideRowSum } from "../../entities/tables";
import type { SavedCells, WideTable } from "../../entities/tables";
import { SimLoadError } from "../../kernel/errors";
import { hashArray, hashInt } from "../../kernel/hash";
import { RNG_WORDS_PER_STREAM, seedStream } from "../../kernel/rng";
import type { RngState } from "../../kernel/rng";

/** What is counted over a year. */
export const FAMILY_COUNTS = ["born", "grown", "settled", "gone", "farewells"] as const;
export type FamilyCount = (typeof FAMILY_COUNTS)[number];

/**
 * `on`: 1 while the town raises its own. `sinceYear`: the year (from 1) in which that began. `newcomers`: whose turn it is
 * among the families of the data. `bornEver`: all births; the first is told by itself. Then the counts of the running
 * year and of the one that ended last (`...Last`): born, come of age when it began, moved into a home of their own, gone down the river, farewells.
 * `firstYear`, `firstName`, `firstStage`: the one with the name (first-child.ts): the year of birth, the place in the data's list + 1, the stage.
 */
export const FAMILY_NUMBERS = [
  "on", "sinceYear", "newcomers", "bornEver",
  "born", "grown", "settled", "gone", "farewells",
  "bornLast", "grownLast", "settledLast", "goneLast", "farewellsLast",
  "firstYear", "firstName", "firstStage",
] as const;
/** Numbers that came after save version 19: a town hashes them only when they are not 0, so that a town saved before keeps its hash. */
const LATER_NUMBERS: readonly FamilyNumber[] = ["firstYear", "firstName", "firstStage"];
export type FamilyNumber = (typeof FAMILY_NUMBERS)[number];

/** The highest `firstStage`. */
const FIRST_STAGES = 5;

export interface FamilyState extends Record<FamilyNumber, number> {
  /** People by house and year of life. */
  ages: WideTable<Uint16Array>;
  /** One cell a house: who looks for a home of their own since the year turned. */
  seekers: WideTable<Uint16Array>;
  /** The words the rule draws its chance from; all 0 without the rule. */
  chance: RngState;
}

export interface SavedFamilies {
  /** What the numbers stand for, in their order. */
  names: string[];
  numbers: Int32Array;
  ages: SavedCells<Uint16Array>;
  seekers: SavedCells<Uint16Array>;
  chance: Uint32Array;
}

export function noFamilies(): FamilyState {
  return {
    on: 0, sinceYear: 0, newcomers: 0, bornEver: 0, born: 0, grown: 0, settled: 0, gone: 0, farewells: 0,
    bornLast: 0, grownLast: 0, settledLast: 0, goneLast: 0, farewellsLast: 0, firstYear: 0, firstName: 0, firstStage: 0,
    ages: createWide(Uint16Array, LIFE_YEARS, 0), seekers: createWide(Uint16Array, 1, 0), chance: new Uint32Array(RNG_WORDS_PER_STREAM),
  };
}

/** The rule begins, in the year (from 1) `year`: rows for `rows` slots and words of its own. */
export function beginFamilies(families: FamilyState, seed: number, year: number, rows: number): void {
  families.on = 1;
  families.sinceYear = year;
  families.ages = createWide(Uint16Array, LIFE_YEARS, rows);
  families.seekers = createWide(Uint16Array, 1, rows);
  seedStream(families.chance, 0, seed, "families");
}

/** What the mission of a town says of families, or null. */
export function familiesOfMission(content: ContentDb, missionId: string): MissionSpec["families"] {
  return content.missions.find((mission) => mission.id === missionId)?.families ?? null;
}

/** A new town: it has the rule when its mission says "from the founding". */
export function readFamilies(content: ContentDb, mission: MissionDef, seed: number, rows: number): FamilyState {
  const families = noFamilies();
  const spec = mission as MissionDef & { readonly startFunds?: unknown; readonly families?: MissionSpec["families"] };
  if (spec.families?.from !== "founding" || typeof spec.startFunds !== "number") return families;
  if (content.families === null) throw new SimLoadError("load.badShape", "mission families");
  beginFamilies(families, seed, 1, rows);
  return families;
}

/** The rule's numbers. Asked only where the rule is on: a town with it has them, or it would not have been loaded. */
export const familyRules = (content: ContentDb): FamiliesDef => content.families as FamiliesDef;

export function encodeFamilies(families: FamilyState, slots: number): SavedFamilies {
  return {
    names: [...FAMILY_NUMBERS], numbers: Int32Array.from(FAMILY_NUMBERS, (name) => families[name]),
    ages: packWide(families.ages, slots), seekers: packWide(families.seekers, slots), chance: families.chance.slice(),
  };
}

type ReadCells = (section: unknown, width: number, what: string) => { readonly slots: Int32Array; readonly columns: Uint8Array; readonly values: Uint16Array };

/** `cells` reads the saved form of a wide table and refuses a slot nobody uses. */
export function decodeFamilies(given: unknown, content: ContentDb, buildings: BuildingStore, cells: ReadCells): FamilyState {
  const bad = (what: string): never => { throw new SimLoadError("load.badShape", `systems.families${what}`); };
  const section = (given ?? {}) as { readonly [key: string]: unknown };
  const { names, numbers, chance } = section;
  if (!Array.isArray(names) || !(numbers instanceof Int32Array) || numbers.length !== names.length) return bad("");
  if (!(chance instanceof Uint32Array) || chance.length !== RNG_WORDS_PER_STREAM) return bad(".chance");
  const families = noFamilies();
  for (let i = 0; i < names.length; i++) {
    const value = numbers[i] as number;
    const name = names[i] as FamilyNumber;
    if (value < 0) return bad(`.${String(name)}`);
    if (FAMILY_NUMBERS.includes(name)) families[name] = value;
    else if (value !== 0) throw new SimLoadError("load.unknownContentId", `number "${String(name)}" of the families`);
  }
  families.chance.set(chance);
  const ages = cells(section["ages"], LIFE_YEARS, "systems.families.ages");
  const seekers = cells(section["seekers"], 1, "systems.families.seekers");
  if (families.on === 0) {
    if (FAMILY_NUMBERS.some((name) => families[name] !== 0) || ages.slots.length + seekers.slots.length > 0) throw new SimLoadError("load.inconsistent", "a town that raises nobody counts families");
    return families;
  }
  if (families.on !== 1) return bad(".on");
  if (content.families === null) throw new SimLoadError("load.unknownContentId", "families (this content has none)");
  if (families.firstName > content.families.firstNames.length) throw new SimLoadError("load.unknownContentId", "the name of the first child");
  if (families.firstStage > FIRST_STAGES || (families.firstStage === 0) !== (families.firstYear === 0) || (families.firstStage === 0 && families.firstName > 0)) return bad(".firstStage");
  families.ages = createWide(Uint16Array, LIFE_YEARS, buildings.capacity);
  families.seekers = createWide(Uint16Array, 1, buildings.capacity);
  for (let i = 0; i < ages.slots.length; i++) families.ages.data[(ages.slots[i] as number) * LIFE_YEARS + (ages.columns[i] as number)] = ages.values[i] as number;
  for (let i = 0; i < seekers.slots.length; i++) families.seekers.data[seekers.slots[i] as number] = seekers.values[i] as number;
  for (const problem of familyProblems(families, buildings)) throw new SimLoadError("load.inconsistent", problem);
  return families;
}

/** See the header: a town without the rule adds nothing. */
export function hashFamilies(h: number, families: FamilyState, slots: number): number {
  if (families.on === 0) return h;
  for (let i = 0; i < FAMILY_NUMBERS.length; i++) {
    const name = FAMILY_NUMBERS[i] as FamilyNumber;
    const later = LATER_NUMBERS.includes(name);
    if (!later) h = hashInt(h, families[name]);
    else if (families[name] !== 0) h = hashInt(hashInt(h, i), families[name]);
  }
  h = hashWide(hashWide(h, families.ages, slots), families.seekers, slots);
  return hashArray(h, families.chance, families.chance.length);
}

/** What must always hold: the ages of a house are its residents, and nobody seeks a home from a house they do not live in. For the loader and the debug check. */
export function familyProblems(families: FamilyState, b: BuildingStore): string[] {
  const problems: string[] = [];
  if (families.on === 0) return problems;
  for (let i = 0; i < b.highWater; i++) {
    const people = wideRowSum(families.ages, i);
    const residents = b.alive[i] === 1 ? (b.residents[i] as number) : 0;
    if (people !== residents) problems.push(`families: slot ${String(i)} has ${String(people)} people by their ages and ${String(residents)} residents`);
    if ((families.seekers.data[i] as number) > residents) problems.push(`families: slot ${String(i)} has more seekers than residents`);
  }
  return problems;
}
