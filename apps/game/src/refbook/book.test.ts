// The Almanac's pages (D_reference_book; PRD FR-TUTR-04: "Almanac numbers equal the content
// data values: generated, not typed").
//
//   - every sentence, label and value of every entry is in both catalogues, and is given
//     every parameter its text asks for;
//   - no text of the book holds a digit: a number reaches the page only as a parameter;
//   - a number changed in the data is the number on the page (each rule number the book
//     shows is changed to a value found nowhere else, and looked for);
//   - every link of the interface and every "see also" leads to an entry.

import { loadAllTexts, loadBaseContent, loadContentFor, loadPortraits, textCatalogues, type ContentDb, type MissionSpec } from "@rc/content";
import { BOOK_TOPICS, createFormatter, type BookEntry, type BookLine, type BookSample } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { keyList } from "../input/keyList";
import { buildBook, entryIds, intervalWith, smallestCrew, termsOf, type PurseTerms } from "./book";
import { picturesFrom } from "./pictures";

const content = loadBaseContent();
const mission = content.missions.find((candidate) => candidate.id === "m01_first_furrow") as MissionSpec;
const keys = keyList(false);
const noPicture = (): null => null;
const bookOf = (data: ContentDb = content, task: MissionSpec = mission): BookSample => buildBook({ content: data, mission: task, picture: noPicture, keys });

/** The terms of a town on which these caravans call. */
const callersOf = (kinds: readonly string[]): PurseTerms =>
  ({ ...termsOf(mission, content.economy), callers: kinds.map((id) => ({ walkerKind: content.walkers.kinds.findIndex((kind) => kind.id === id), months: [], buys: [] })) });

/** Sets every line of a book in words, in one language; `missing` collects keys the catalogue lacks. */
function words(book: BookSample, language: "ru" | "en", missing: string[] = [], texts = textCatalogues): Map<string, string> {
  const format = createFormatter(language, texts[language] ?? {}, (key) => missing.push(key));
  const say = (line: BookLine): string => (line.count === undefined ? format.t(line.key, line.params) : format.plural(line.key, line.count));
  const out = new Map<string, string>();
  for (const section of book.sections) {
    out.set(section.id, `${format.t(section.titleKey)} ${format.t(section.noteKey)}`);
    for (const entry of section.entries) {
      out.set(entry.id, [
        format.t(entry.titleKey), ...entry.lines.map(say), ...(entry.buildingSigns ?? []).map((sign) => say(sign.line)), ...entry.figures.map((figure) => `${format.t(figure.labelKey, figure.labelParams)}: ${say(figure.value)}`),
      ].join("\n"));
    }
  }
  return out;
}
const entries = (book: BookSample): BookEntry[] => book.sections.flatMap((section) => section.entries);
const page = (book: BookSample, id: string, language: "ru" | "en" = "ru"): string => words(book, language).get(id) ?? "";
/** Numbers as the page writes them, without the sign that groups thousands (a narrow space, or a comma in English). */
const plainDigits = (text: string): string => text.replace(/(?<=\d)[\u202F\u00A0,](?=\d{3})/g, "");

/** Walkers a town of the second mission has and the first has not. */
const ROUNDS = ["water_carrier", "healer", "mender", "reckoner"];
/** Those who come with the third. */
const GREAT_WORKS = ["tutor", "musician", "shrine_keeper", "work_crew"];
/** And the teller of the fifth. */
const TELLER = "storyteller";
/** And who goes to a feast of the Keepers: in the book on the page of feasts (D_keepers_feast). */
const FEAST = "feast_goers";

describe("the Almanac's pages", () => {
  const book = bookOf();

  it("have the nine sections, each with entries of two to five sentences", () => {
    expect(book.sections.map((section) => section.id)).toEqual(["start", "buildings", "people", "houses", "river", "food", "fire", "treasury", "goals"]);
    for (const entry of entries(book)) {
      expect(entry.lines.length, entry.id).toBeGreaterThanOrEqual(2);
      expect(entry.lines.length, entry.id).toBeLessThanOrEqual(5);
    }
    const ids = entryIds(book);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(30);
  });

  it("have an entry for every building and road the mission allows, and for every walker those send", () => {
    const ids = entryIds(book);
    for (const index of mission.allowedBuildings) expect(ids).toContain(`buildings.${content.buildings[index]?.id ?? "?"}`);
    for (const index of mission.allowedRoads) expect(ids).toContain(`buildings.${content.roads[index]?.id ?? "?"}`);
    expect(ids).toEqual(expect.arrayContaining(["people.warden", "people.vendor", "people.buyer", "people.carter", "people.migrants", "people.leaving", "people.townspeople"]));
    // A housing step the mission does not reach is not in its book.
    expect(ids.filter((id) => id.startsWith("houses.tier."))).toEqual(["houses.tier.reed_shelter", "houses.tier.mud_hut"]);
  });

  it("say everything in both catalogues, with every parameter filled", () => {
    for (const language of ["ru", "en"] as const) {
      const missing: string[] = [];
      for (const [id, text] of words(book, language, missing)) {
        expect(text, `${language} ${id}`).not.toMatch(/\{[A-Za-z0-9]+\}/);
        expect(text, `${language} ${id}`).not.toMatch(/\[[a-z][A-Za-z0-9]*\.[A-Za-z0-9_.]+\]/);
      }
      expect(missing, language).toEqual([]);
    }
  });

  it("hold no number in their texts: the catalogues' sentences of the book have no digit", () => {
    const ofBook = (key: string): boolean =>
      key.startsWith("book.") || key.startsWith("ui.watch.") || key.startsWith("ui.inspector.round.") || key.startsWith("herald.fire.risk.advice.") ||
      ["ui.purse.stock", "ui.purse.allowance", "ui.purse.gift.once", "ui.purse.next.now", "ui.purse.limit.only", "ui.status.funds.stock"].includes(key);
    for (const language of ["ru", "en"] as const) {
      const typed = Object.entries(textCatalogues[language]).filter(([key, text]) => ofBook(key) && /\d/.test(text.replace(/\{[A-Za-z0-9]+\}/g, "")));
      expect(typed.map(([key]) => key), language).toEqual([]);
    }
  });

  it("lead somewhere from every link: the interface's topics and each 'see also' are entries", () => {
    const ids = entryIds(book);
    for (const [topic, id] of Object.entries(BOOK_TOPICS)) expect(ids, topic).toContain(id);
    for (const entry of entries(book)) for (const id of entry.see) expect(ids, `${entry.id} -> ${id}`).toContain(id);
  });

  it("take their pictures from the kit's indexes, and say so when the kit has none", () => {
    const picture = picturesFrom({
      schema: 1, sizes: [64, 128], file: "{category}/{size}/{name}.png",
      categories: {
        buildings: { well: { icon: "well", all: ["well"] }, house_lot: { icon: "house_lot_tier2", all: ["house_lot_empty", "house_lot_tier1", "house_lot_tier2"] }, rubble_2x2: { icon: "rubble_2x2", all: ["rubble_2x2"] } },
      },
    }, { schema: 1, side: 192, file: "{name}.png", names: ["warden", "watch"] }, "./kit/");
    expect(picture("buildings", "well")).toBe("./kit/icons/buildings/128/well.png");
    expect(picture("buildings", "house_lot#1")).toBe("./kit/icons/buildings/128/house_lot_tier1.png");
    expect(picture("buildings", "house_lot#3")).toBe("./kit/icons/buildings/128/house_lot_tier2.png");
    expect(picture("buildings", "rubble:2x2")).toBe("./kit/icons/buildings/128/rubble_2x2.png");
    expect(picture("buildings", "house_lot@empty")).toBe("./kit/icons/buildings/128/house_lot_empty.png");
    expect(picture("buildings", "well@dry")).toBe("./kit/icons/buildings/128/well.png");
    expect(picture("people", "warden")).toBe("./kit/portraits/warden.png");
    expect(picture("people", "nobody")).toBeNull();
    expect(picture("buildings", "granary")).toBeNull();
    expect(picture("goods", "barley")).toBeNull();
    expect(picturesFrom(null, null, "./")("people", "warden")).toBeNull();
    const withPictures = buildBook({ content, mission, picture, keys });
    expect(entries(withPictures).find((entry) => entry.id === "people.warden")).toMatchObject({ picture: "./kit/portraits/warden.png", portrait: true });
    expect(entries(withPictures).find((entry) => entry.id === "houses.tier.reed_shelter")?.picture).toBe("./kit/icons/buildings/128/house_lot_tier1.png");
  });

  it("ask for a portrait that is drawn beside every entry about people, and leave no entry with the bare book", () => {
    const asked = new Set<string>();
    // Pictures for the shop of a visiting caravan or the window of guests alone; its leader is in the book where the content knows them,
    // and so are those of the second and the third mission (below).
    // The leader of a trade route's caravan is in the book of a mission with partner towns (tests/scenarios/trade-told.test.ts).
    const elsewhere = ["drover_face", "pack_donkey", "naveth_carter_face", "soku_carter_face", "ilmeshta_face", "dorruvan_face", "berrolum_face", ...["drover", "naveth_carter", "soku_carter", "ilmeshta", "dorruvan", "berrolum", "route_leader", ...ROUNDS, ...GREAT_WORKS, TELLER, FEAST].filter((id) => !content.walkers.kinds.some((one) => one.id === id))];
    const drawn = Object.keys(loadPortraits().portraits).filter((id) => !elsewhere.includes(id));
    const all = entries(buildBook({ content, mission, keys, terms: callersOf(["drover", "soku_carter"]), picture: (category, id) => {
      if (category === "people") asked.add(id);
      return `${category}/${id}`;
    } }));
    expect([...asked].sort()).toEqual([...drawn].sort());
    for (const entry of all) expect(entry.picture !== null || entry.sign !== undefined || entry.buildingSigns !== undefined, entry.id).toBe(true);
    for (const entry of all.filter((one) => one.id.startsWith("people."))) expect(entry.portrait, entry.id).toBe(true);
  });
});

describe("those who go round in a town of the second mission (D_mission_2_people)", () => {
  it("have an entry each, with a portrait that is drawn, what they carry, their round and a way to their building", async () => {
    const own = await loadContentFor("m02_clay_and_reed");
    const book = buildBook({ content: own, mission: own.missions[0] as MissionSpec, keys, picture: (category, id) => `${category}/${id}` });
    const drawn = loadPortraits().portraits;
    for (const id of ROUNDS) {
      const entry = entries(book).find((one) => one.id === `people.${id}`);
      expect(entry, id).toMatchObject({ portrait: true, picture: `people/${id}` });
      expect(drawn[id], id).toBeDefined();
      expect(entry?.lines.length, id).toBe(4);
      expect(entry?.lines[0]?.key).toBe(`book.people.${id}.1`);
      expect(entry?.figures.length, id).toBe(5);
      expect(entry?.see[0], id).toMatch(/^buildings\./);
    }
    // The first town has no such posts.
    expect(entries(buildBook({ content, mission, keys, picture: () => null })).some((one) => ROUNDS.some((id) => one.id === `people.${id}`))).toBe(false);
  });
});

describe("the guests from far lands in the Almanac (D_far_guests)", async () => {
  const own = await loadContentFor("m02_clay_and_reed");
  const task = own.missions[0] as MissionSpec;
  const pages = (visits: readonly number[]) => {
    const peoples = (task.guests?.peoples ?? []).map(({ walker }, i) => ({ walkerKind: walker, visits: visits[i] ?? 0 }));
    return entries(buildBook({ content: own, mission: task, keys, terms: { ...termsOf(task, own.economy), peoples }, picture: (category, id) => `${category}/${id}` })).filter((entry) => entry.id.startsWith("treasury.guests"));
  };

  it("one page speaks of them all; a people has its own once it has been here, with what each choice does", () => {
    expect(pages([0, 0, 0]).map((entry) => entry.id)).toEqual(["treasury.guests"]);
    expect(pages([1, 0, 2]).map((entry) => entry.id)).toEqual(["treasury.guests", "treasury.guests.ilmeshta", "treasury.guests.berrolum"]);
    const [general, ...three] = pages([1, 1, 1]);
    expect(general).toMatchObject({ sign: "guests", lines: [{ params: { year: task.guests?.firstFrom } }, {}, {}, {}] });
    for (const [i, page] of three.entries()) {
      expect(page.picture).toMatch(/^people\//);
      expect(page.figures).toHaveLength(3);
      expect(page.figures.slice(1).map((figure) => figure.value.key)).toEqual(task.guests?.peoples[i]?.choices.map((choice) => `book.val.guests.${choice.kind}`));
    }
  });

  it("nobody of them in the book of mission 1", () => {
    expect(entries(buildBook({ content, mission, keys, picture: () => null })).some((entry) => entry.id.startsWith("treasury.guests"))).toBe(false);
  });
});

describe("the caravan from Naveth in the Almanac of mission 2", async () => {
  const own = await loadContentFor("m02_clay_and_reed");
  const task = own.missions[0] as MissionSpec;

  it("says when it comes, what it brings and that the first sack is a gift, in the numbers of the mission", () => {
    const { visitors } = task;
    if (visitors === null) throw new Error("nobody calls on mission 2");
    const changed: MissionSpec = { ...task, visitors: { ...visitors, stayDays: 72, residents: 4170, purseMost: 4174, wares: visitors.wares.map((ware) => ({ ...ware, price: 4171, load: 4172, gift: 4173 })) } };
    const [ru, en] = (["ru", "en"] as const).map((language) => plainDigits(page(bookOf(own, changed), "treasury.caravan", language)));
    for (const text of [ru, en]) for (const number of ["4170", "4171", "4172", "4173", "4174"]) expect(text).toContain(number);
    expect(ru).toContain("Караван из Навефа");
    expect(en).toContain("The caravan from Naveth");
    expect(page(bookOf(), "treasury.caravan")).not.toContain("Навефа");
  });

  it("the page of the order names it as the second customer, for less, and only where it buys", () => {
    const { visitors } = task;
    if (visitors === null) throw new Error("nobody calls on mission 2");
    expect(page(bookOf(own, task), "treasury.order", "en")).toContain("beyond the order the caravans buy");
    expect(page(bookOf(own, { ...task, visitors: { ...visitors, buys: [] } }), "treasury.order", "en")).not.toContain("beyond the order");
  });
});

describe("the caravan from Soku Bend in the Almanac of mission 1 (D_soku_bend_caravan)", () => {
  const [own] = mission.laterVisitors;
  const task: MissionSpec = { ...mission, laterVisitors: own === undefined ? [] : [{ ...own, stayDays: 72, residents: 4170, purseMost: 4174, buys: own.buys.map((buy) => ({ ...buy, price: 4171 })), wares: own.wares.map((ware) => ({ ...ware, price: 4172, residents: 4173 })) }] };
  const bookWith = (kinds: readonly string[]): BookSample => buildBook({ content, mission: task, picture: noPicture, keys, terms: callersOf(kinds) });
  const LATER = "treasury.caravan.soku_carter";

  it("has a page once it calls here, in the numbers of the mission, and the drover's page says which month is left to them", () => {
    const book = bookWith(["drover", "soku_carter"]);
    const missing: string[] = [];
    const [ru, en] = (["ru", "en"] as const).map((language) => plainDigits(words(book, language, missing).get(LATER) ?? ""));
    expect(missing).toEqual([]);
    for (const text of [ru, en]) {
      for (const number of ["4170", "4171", "4172", "4173", "4174"]) expect(text).toContain(number);
      expect(text).not.toMatch(/[{}[\]]/);
    }
    expect(ru).toContain("Росток");
    expect(page(book, "treasury.caravan")).toContain("месяц Ток");
    expect(page(book, "treasury.caravan")).not.toContain("Первый раз");
  });

  it("is nowhere in the book of a town on which it does not call", () => {
    for (const book of [bookOf(), bookWith(["drover"])]) {
      expect(entryIds(book)).not.toContain(LATER);
      expect([...words(book, "ru").values()].join()).not.toContain("Соку");
    }
  });
});

describe("the Almanac's numbers come from the data", () => {
  type Change = (data: ContentDb, task: MissionSpec) => { readonly data?: ContentDb; readonly task?: MissionSpec };
  const kind = (data: ContentDb, id: string, change: (old: ContentDb["buildings"][number]) => Partial<ContentDb["buildings"][number]>): ContentDb =>
    ({ ...data, buildings: data.buildings.map((old) => (old.id === id ? { ...old, ...change(old) } : old)) });
  const walker = (data: ContentDb, id: string, carry: number): ContentDb =>
    ({ ...data, walkers: { ...data.walkers, kinds: data.walkers.kinds.map((old) => (old.id === id ? { ...old, carry } : old)) } });
  /** Each rule number the book shows: a change of the data, the value it is given, and an entry that must then show it. */
  const cases: readonly (readonly [name: string, value: number, entry: string, change: Change])[] = [
    ["a question's rings", 4177, "treasury.question", (_, task) => ({ task: { ...task, councilQuestions: task.councilQuestions === null ? null : { ...task.councilQuestions, rows: task.councilQuestions.rows.map((row) => ({ ...row, rings: 4177 })) } } })],
    ["the days to answer a question", 4177, "treasury.question", (_, task) => ({ task: { ...task, councilQuestions: task.councilQuestions === null ? null : { ...task.councilQuestions, answerDays: 4177 } } })],
    ["the share a question of food asks for", 4177, "treasury.question", (_, task) => ({ task: { ...task, councilQuestions: task.councilQuestions === null ? null : { ...task.councilQuestions, rows: task.councilQuestions.rows.map((row) => ({ ...row, percent: 4177 })) } } })],
    ["the watchman's steps", 4177, "fire.watch", (data) => ({ data: kind(data, "watch_post", (old) => ({ patrol: old.patrol === null ? null : { ...old.patrol, stepBudget: 4177 } })) })],
    ["the watchman's days", 4177, "fire.watch", (data) => ({ data: kind(data, "watch_post", (old) => ({ patrol: old.patrol === null ? null : { ...old.patrol, intervalDays: 4177 } })) })],
    ["the post's workers", 4177, "buildings.watch_post", (data) => ({ data: kind(data, "watch_post", () => ({ workers: 4177 })) })],
    ["the post's price", 4177, "buildings.watch_post", (data) => ({ data: kind(data, "watch_post", () => ({ cost: 4177 })) })],
    ["the service radius", 4177, "fire.watch", (data) => ({ data: { ...data, walkers: { ...data.walkers, serviceRadius: 4177 } } })],
    ["the weight of an untrodden tile", 4177, "people.warden", (data) => ({ data: { ...data, walkers: { ...data.walkers, patrolFreshWeight: 4177 } } })],
    ["the warden's memory", 4177, "people.warden", (data) => ({ data: { ...data, walkers: { ...data.walkers, recentMemory: 4177 } } })],
    ["the carters' search", 4177, "people.carter", (data) => ({ data: { ...data, walkers: { ...data.walkers, cartSearchLimit: 4177 } } })],
    ["a carter's load", 4177, "people.carter", (data) => ({ data: walker(data, "carter", 4177) })],
    ["a buyer's load", 4177, "people.buyer", (data) => ({ data: walker(data, "buyer", 4177) })],
    ["a vendor's round allowance", 4177, "people.vendor", (data) => ({ data: walker(data, "vendor", 4177) })],
    ["the vendor's steps", 4177, "buildings.food_stall", (data) => ({ data: kind(data, "food_stall", (old) => ({ patrol: old.patrol === null ? null : { ...old.patrol, stepBudget: 4177 } })) })],
    ["a stall's room", 4177, "food.chain", (data) => ({ data: kind(data, "food_stall", (old) => ({ vendor: old.vendor === null ? null : { ...old.vendor, stockRoom: 4177 } })) })],
    ["a granary's room", 4177, "buildings.granary", (data) => ({ data: kind(data, "granary", (old) => ({ storage: old.storage === null ? null : { ...old.storage, capacity: 4177 } })) })],
    ["a well's reach", 4177, "buildings.well", (data) => ({ data: kind(data, "well", (old) => ({ water: old.water === null ? null : { ...old.water, radius: 4177 } })) })],
    ["the groundwater distance", 4177, "buildings.well", (data) => ({ data: { ...data, flood: { ...data.flood, groundwaterDistance: 4177 } } })],
    ["a lot's distance to a road", 4177, "buildings.house_lot", (data) => ({ data: kind(data, "house_lot", () => ({ roadDistance: 4177 })) })],
    ["a house's fire rate", 4177, "fire.risk", (data) => ({ data: kind(data, "house_lot", () => ({ fireRisePerMonth: 4177 })) })],
    ["a plot's price a tile", 4177, "buildings.flood_plot", (data) => ({ data: kind(data, "flood_plot", (old) => ({ plot: old.plot === null ? null : { ...old.plot, costPerTile: 4177 } })) })],
    ["a plot's tiles a worker", 4177, "buildings.flood_plot", (data) => ({ data: kind(data, "flood_plot", (old) => ({ plot: old.plot === null ? null : { ...old.plot, tilesPerWorker: 4177 } })) })],
    ["a plot's largest side", 4177, "buildings.flood_plot", (data) => ({ data: kind(data, "flood_plot", (old) => ({ plot: old.plot === null ? null : { ...old.plot, maxSide: 4177 } })) })],
    ["the harvest's share of the silt", 4177, "river.silt", (data) => ({ data: kind(data, "flood_plot", (old) => ({ plot: old.plot === null ? null : { ...old.plot, harvestSpendPercent: 4177 } })) })],
    ["the yield of a tile", 4177, "river.plots", (data) => ({ data: kind(data, "flood_plot", (old) => ({ plot: old.plot === null ? null : { ...old.plot, crops: old.plot.crops.map((crop) => ({ ...crop, yieldPerTile: 4177 })) } })) })],
    ["the silt kept into a new year", 4177, "river.silt", (data) => ({ data: { ...data, flood: { ...data.flood, fertilityCarryOverPercent: 4177 } } })],
    ["the forecast's accuracy", 4177, "river.flood", (data) => ({ data: { ...data, flood: { ...data.flood, forecastAccuracyPercent: 4177 } } })],
    ["a flood's height", 4177, "river.flood", (data) => ({ data: { ...data, flood: { ...data.flood, strengths: data.flood.strengths.map((strength) => (strength.id === "fair" ? { ...strength, peakLevelSteps: 4177 } : strength)) } } })],
    ["the fire sign's threshold", 4177, "fire.risk", (data) => ({ data: { ...data, risk: { ...data.risk, markerAt: 4177 } } })],
    ["full fire risk", 4177, "fire.risk", (data) => ({ data: { ...data, risk: { ...data.risk, eventAt: 4177 } } })],
    ["the chance of fire", 4177, "fire.risk", (data) => ({ data: { ...data, risk: { ...data.risk, eventChancePercentPerMonth: 4177 } } })],
    ["the days a fire burns", 4177, "fire.burning", (data) => ({ data: { ...data, risk: { ...data.risk, fireBurnDays: 4177 } } })],
    ["the chance to spread", 4177, "fire.burning", (data) => ({ data: { ...data, risk: { ...data.risk, fireSpreadPercentPerDay: 4177 } } })],
    ["the risk a fire spreads above", 4177, "fire.burning", (data) => ({ data: { ...data, risk: { ...data.risk, fireSpreadAboveRisk: 4177 } } })],
    ["the price of rebuilding", 4177, "fire.burning", (data) => ({ data: { ...data, risk: { ...data.risk, rebuildCostPercent: 4177 } } })],
    ["a shelter's room", 4177, "houses.tier.reed_shelter", (data) => ({ data: { ...data, housing: { ...data.housing, tiers: data.housing.tiers.map((tier, index) => (index === 0 ? { ...tier, capacity: 4177 } : tier)) } } })],
    ["a hut's workforce", 4177, "houses.hands", (data) => ({ data: { ...data, housing: { ...data.housing, tiers: data.housing.tiers.map((tier, index) => (index === 1 ? { ...tier, workforcePercent: 4177 } : tier)) } } })],
    ["the months to rise", 4177, "houses.steps", (data) => ({ data: { ...data, housing: { ...data.housing, riseDelayMonths: 4177 } } })],
    ["the months to fall", 4177, "houses.steps", (data) => ({ data: { ...data, housing: { ...data.housing, fallGraceMonths: 4177 } } })],
    ["the months to be abandoned", 4177, "houses.needs", (data) => ({ data: { ...data, housing: { ...data.housing, abandonMonths: 4177 } } })],
    ["the eaters of a measure", 4177, "food.eating", (data) => ({ data: { ...data, housing: { ...data.housing, foodResidentsPerUnitMonth: 4177 } } })],
    ["the larder's months", 4177, "food.eating", (data) => ({ data: { ...data, housing: { ...data.housing, larderMaxMonths: 4177 } } })],
    ["the mood below which nobody comes", 4177, "houses.arrivals", (data) => ({ data: { ...data, housing: { ...data.housing, migrationMinMood: 4177 } } })],
    ["the most families a month", 4177, "houses.arrivals", (data) => ({ data: { ...data, housing: { ...data.housing, migrationMaxFamiliesPerMonth: 4177 } } })],
    ["a family's size", 4177, "people.migrants", (data) => ({ data: { ...data, housing: { ...data.housing, migrationFamilySize: 4177 } } })],
    ["the mood's base", 4177, "houses.arrivals", (data) => ({ data: { ...data, mood: { ...data.mood, base: 4177 } } })],
    ["the mood's loss without water", -4177, "houses.arrivals", (data) => ({ data: { ...data, mood: { ...data.mood, dryPenalty: -4177 } } })],
    ["the residents from which a town can be lost", 4177, "houses.lost", (data) => ({ data: { ...data, trouble: { ...data.trouble, stoodAt: 4177 } } })],
    ["the residents of a nearly empty town", 4177, "houses.lost", (data) => ({ data: { ...data, trouble: { ...data.trouble, fewResidents: 4177 } } })],
    ["the months until a town is lost", 4177, "houses.lost", (data) => ({ data: { ...data, trouble: { ...data.trouble, fewMonths: 4177 } } })],
    ["the share fed in a hungry month", 4177, "houses.lost", (data) => ({ data: { ...data, trouble: { ...data.trouble, famine: { ...data.trouble.famine, townSharePercent: 4177 } } } })],
    ["the share watered in a dry month", 4177, "houses.lost", (data) => ({ data: { ...data, trouble: { ...data.trouble, thirst: { ...data.trouble.thirst, townSharePercent: 4177 } } } })],
    ["the hungry months until people leave", 4177, "houses.lost", (data) => ({ data: { ...data, trouble: { ...data.trouble, famine: { ...data.trouble.famine, months: 4177 } } } })],
    ["the dry months until people leave", 4177, "houses.lost", (data) => ({ data: { ...data, trouble: { ...data.trouble, thirst: { ...data.trouble.thirst, months: 4177 } } } })],
    ["the chance that a family leaves", 4177, "houses.lost", (data) => ({ data: { ...data, trouble: { ...data.trouble, famine: { ...data.trouble.famine, leaveChancePercent: 4177 } } } })],
    ["the smallest share of a crew", 4177, "houses.hands", (data) => ({ data: { ...data, labour: { ...data.labour, minEfficiencyPercent: 4177 } } })],
    ["the days of a full refund", 4177, "treasury.rings", (data) => ({ data: { ...data, economy: { ...data.economy, fullRefundDays: 4177 } } })],
    ["the limit of debt", 4177, "treasury.debt", (_, task) => ({ task: { ...task, debtLimit: -4177 } })],
    ["the limit of debt, where the mission names none", 4177, "treasury.debt", (data, task) => ({ data: { ...data, economy: { ...data.economy, debtLimit: -4177 } }, task: { ...task, debtLimit: null } })],
    ["the rescue gift", 4177, "treasury.debt", (_, task) => ({ task: { ...task, rescueGift: 4177 } })],
    ["the rings of a deed", 4177, "treasury.deeds", (_, task) => ({ task: { ...task, councilSteps: task.councilSteps.map((step) => ({ ...step, rings: 4177 })) } })],
    ["what a deed asks for", 4177, "treasury.deeds", (_, task) => ({ task: { ...task, councilSteps: [{ kind: "stock", good: 0, atLeast: 4177, rings: 5 }] } })],
    ["the days without a fire", 4177, "treasury.deeds", (_, task) => ({ task: { ...task, councilSteps: [{ kind: "fire_free_days", days: 4177, residents: 5, rings: 5 }] } })],
    ["the start funds", 4177, "treasury.rings", (_, task) => ({ task: { ...task, startFunds: 4177 } })],
    ["the yearly allowance", 4177, "treasury.rings", (_, task) => ({ task: { ...task, yearlyAllowance: 4177 } })],
    ["the yearly allowance, where debt is told", 4177, "treasury.debt", (_, task) => ({ task: { ...task, yearlyAllowance: 4177 } })],
    ["the line of low funds", 4177, "treasury.rings", (_, task) => ({ task: { ...task, lowFunds: 4177 } })],
    ["the Council's grain", 4177, "food.chain", (_, task) => ({ task: { ...task, councilGrain: 4177 } })],
    ["the goal of residents", 4177, "goals.mission", (_, task) => ({ task: { ...task, goals: task.goals.map((goal) => (goal.kind === "population" ? { ...goal, atLeast: 4177 } : goal)) } })],
    ["the goal of stored barley", 4177, "goals.mission", (_, task) => ({ task: { ...task, goals: task.goals.map((goal) => (goal.kind === "stock" ? { ...goal, atLeast: 4177 } : goal)) } })],
    ["the days of a month", 4177, "start.time", (data) => ({ data: { ...data, calendar: { ...data.calendar, daysPerMonth: 4177 } } })],
  ];

  it("the shipped book shows none of the test's values", () => {
    for (const language of ["ru", "en"] as const) for (const text of words(bookOf(), language).values()) expect(plainDigits(text)).not.toContain("4177");
  });

  it.each(cases)("%s", (_name, value, entry, change) => {
    const changed = change(content, mission);
    const book = bookOf(changed.data ?? content, changed.task ?? mission);
    for (const language of ["ru", "en"] as const) expect(plainDigits(page(book, entry, language)), language).toContain(String(Math.abs(value)));
  });

  it("the shipped values stand on the page where the owner looked for them: the watch", () => {
    const post = content.buildings.find((candidate) => candidate.id === "watch_post");
    const text = page(bookOf(), "fire.watch");
    expect(text).toContain(`${String(post?.patrol?.stepBudget)} клетки дороги`);
    expect(text).toContain(`раз в ${String(post?.patrol?.intervalDays)} дней`);
    expect(text).toContain(`не дальше ${String(content.walkers.serviceRadius)} клеток`);
    // One hand of three: the watchman leaves three times as seldom.
    const crew = smallestCrew(post?.workers ?? 0, content.labour.minEfficiencyPercent);
    expect(text).toContain(`когда работников ${String(crew)} из ${String(post?.workers)}, он выходит раз в ${String(intervalWith(post?.patrol?.intervalDays ?? 0, post?.workers ?? 0, crew))} дней`);
  });

  it("the treasury says that the town earns nothing in a mission whose wages the Council pays, and what comes in", () => {
    const text = page(bookOf(), "treasury.rings");
    expect(mission.councilPaysWages).toBe(true);
    expect(text).toContain("сам колец не зарабатывает");
    expect(plainDigits(text)).toContain(`присылает ${String(mission.yearlyAllowance)} колец`);
    expect(plainDigits(text)).toContain(`${String(mission.startFunds)} колец`);
    // A mission that pays its own wages gets other words; the book promises no rule that is not built.
    const later = page(bookOf(content, { ...mission, councilPaysWages: false }), "treasury.rings");
    expect(later).not.toContain("сам колец не зарабатывает");
  });

  it("the treasury lists the deeds of the mission, promises no gift that is not there, and tells an older town its own terms", () => {
    const deeds = bookOf().sections.flatMap((section) => section.entries).find((entry) => entry.id === "treasury.deeds");
    expect(deeds?.figures.length).toBe(mission.councilSteps.length);
    expect(page(bookOf(), "treasury.debt")).not.toContain("помощь");
    expect(page(bookOf(), "treasury.debt")).toContain("только на воду и хлеб");
    // No steps: no entry, and nothing leads to it.
    const plain = bookOf(content, { ...mission, councilSteps: [], debtOnlyFor: null });
    expect(entryIds(plain)).not.toContain("treasury.deeds");
    expect(plain.sections.flatMap((section) => section.entries).flatMap((entry) => entry.see)).not.toContain("treasury.deeds");
    expect(page(plain, "treasury.debt")).not.toContain("только на воду и хлеб");
    // A town founded before the steps (an old save) keeps the terms it was founded on.
    const old = buildBook({ content, mission, picture: () => null, keys, terms: { startFunds: 1500, debtLimit: -2000, debtSelective: false, rescueGift: 1500, steps: [] } });
    expect(entryIds(old)).not.toContain("treasury.deeds");
    expect(plainDigits(page(old, "treasury.debt"))).toContain("2000 колец");
    expect(plainDigits(page(old, "treasury.rings"))).toContain("1500 колец");
  });

  it("the treasury tells of the request of the year, with every question and its rings; a town or a mission without questions has no such page", () => {
    const asked = bookOf().sections.flatMap((section) => section.entries).find((entry) => entry.id === "treasury.question");
    expect(asked?.figures.map((figure) => figure.labelKey)).toEqual((mission.councilQuestions?.rows ?? []).map((row) => `book.fig.question.${row.kind}`));
    expect(asked?.sign).toBe("question");
    expect(page(bookOf(), "treasury.question")).toContain("Ячмень в житницах к концу месяца Пыльник");
    expect(page(bookOf(), "treasury.rings")).toContain("за исполненную просьбу года");
    const terms = { startFunds: 500, debtLimit: -100, debtSelective: true, rescueGift: 0, steps: [], questions: false };
    for (const none of [bookOf(content, { ...mission, councilQuestions: null }), buildBook({ content, mission, picture: () => null, keys, terms })]) {
      expect(entryIds(none)).not.toContain("treasury.question");
      expect(none.sections.flatMap((section) => section.entries).flatMap((entry) => entry.see)).not.toContain("treasury.question");
    }
  });

  it("the smallest crew and the slower round follow the rule's arithmetic", () => {
    expect([smallestCrew(3, 25), smallestCrew(6, 25), smallestCrew(2, 25), smallestCrew(4, 100)]).toEqual([1, 2, 1, 4]);
    expect([intervalWith(16, 3, 3), intervalWith(16, 3, 2), intervalWith(16, 3, 1), intervalWith(16, 0, 0)]).toEqual([16, 24, 48, 16]);
  });
});

describe("the Almanac of mission 2", () => {
  it("says everything in both catalogues, and nothing that is true of mission 1 alone", async () => {
    const own = await loadContentFor("m02_clay_and_reed");
    const book = bookOf(own, own.missions[0] as MissionSpec);
    for (const language of ["ru", "en"] as const) {
      const missing: string[] = [];
      const said = words(book, language, missing);
      expect(missing, language).toEqual([]);
      for (const [id, text] of said) {
        expect(text, `${language} ${id}`).not.toMatch(/\{[A-Za-z0-9]+\}/);
        expect(text, `${language} ${id}`).not.toMatch(language === "ru" ? /город сам колец не зарабатывает|налогов нет|Жалованье работникам платит Совет/ : /the town earns no rings|there are no taxes|The Council pays the workers/i);
      }
    }
  });

  it("names what each step of the houses wants, and what a hamlet begins with", async () => {
    const own = await loadContentFor("m02_clay_and_reed");
    const book = bookOf(own, own.missions[0] as MissionSpec);
    expect(page(book, "houses.tier.courtyard_house")).toMatch(/Вода: чистая, от водоноса[^]*Утварь: Корзины\nУтварь: Посуда\nОбход: Лечение/);
    expect(page(book, "houses.tier.mud_hut")).not.toContain("Утварь");
    expect(page(book, "start.first")).not.toContain("Палата управителя");
    expect(page(book, "river.plots")).toMatch(/600[^]*10–12/);
    // Who comes with the steward, whose hands go first, and how a street is paved (D_m2_early_years).
    expect(page(book, "houses.arrivals")).toContain(`первые семьи: ${String((own.missions[0] as MissionSpec).foundingFamilies)}.`);
    expect(page(book, "houses.sectors")).toContain("наименьшую смену вне очереди");
    expect(page(bookOf(), "houses.arrivals")).not.toContain("первые семьи:");
    // Mission 1 has none of it.
    expect(page(bookOf(), "houses.needs")).not.toContain("водонос");
    expect(page(bookOf(), "start.first")).toContain("Дозорная вышка: 30 колец");
  });
});

describe("the Almanac of mission 3 (D_mission_3, D_works)", async () => {
  const own = await loadContentFor("m03_keepers_hill");
  const task = own.missions[0] as MissionSpec;
  const texts = await loadAllTexts();
  const book = buildBook({ content: own, mission: task, keys, picture: (category, id) => `${category}/${id}` });
  const said = (id: string): string => words(book, "ru", [], texts).get(id) ?? "";

  it("says everything in both catalogues, leaves no building with numbers alone, and names no customer who does not come", () => {
    for (const language of ["ru", "en"] as const) {
      const missing: string[] = [];
      for (const [id, text] of words(book, language, missing, texts)) expect(text, `${language} ${id}`).not.toMatch(/\{[A-Za-z0-9]+\}/);
      expect(missing, language).toEqual([]);
    }
    const all = entries(book);
    expect(all.filter((entry) => entry.lines.some((one) => one.key === "book.building.unknown" || one.key === "book.building.yard.2" || one.key === "book.building.camp.2" && !["buildings.clay_pit", "buildings.reed_camp"].includes(entry.id)))).toEqual([]);
    for (const entry of all) for (const see of entry.see) expect(all.some((one) => one.id === see), `${entry.id} to ${see}`).toBe(true);
  });

  it("gives the people who come with it an entry and a portrait that is drawn", () => {
    const { portraits } = loadPortraits();
    for (const id of GREAT_WORKS) {
      expect(entries(book).find((one) => one.id === `people.${id}`), id).toMatchObject({ portrait: true, picture: `people/${id}`, lines: [{ key: `book.people.${id === "work_crew" ? "crew" : id}.1` }, {}, {}, ...(id === "work_crew" ? [] : [{}])] });
      expect(portraits[id], id).toBeDefined();
    }
  });

  it("tells how a great work goes in the numbers of the data", () => {
    const { works } = own;
    const lodge = own.buildings.find((kind) => kind.role === "lodge");
    expect(said("buildings.works")).toContain(`до ${String(works?.seasonalCrews)} артелей`);
    expect(said("buildings.works")).toMatch(/Ярус 1, Земля: Кирпич-сырец: 30 мер, смен: 120\nЯрус 2, Подъём: [^\n]*24 меры, смен: 80\nЯрус 3, Отделка/);
    expect(said("buildings.works_lodge")).toContain(`их ${String((lodge?.workers ?? 0) / (works?.crewSize ?? 1))}, в каждой рук: ${String(works?.crewSize)}`);
    expect(said("buildings.brickyard")).toMatch(/Сырьё: Ил: [^]*Сырьё: Глина: /);
    expect(said("river.crops")).toMatch(/Чечевица: 5 мер с клетки, ила на новый год остаётся 60 %/);
    expect(said("houses.arrivals")).toContain(`${String(task.maxFamiliesPerMonth)} семей`);
    // The towns before it have no such page.
    expect(entries(bookOf()).some((entry) => entry.id === "buildings.works" || entry.id === "river.crops")).toBe(false);
  });
});

describe("the Almanac of mission 4", () => {
  it("says everything in both catalogues, the great feast's months of mood too", async () => {
    const own = await loadContentFor("m04_road_keepers_port");
    const texts = await loadAllTexts();
    const book = bookOf(own, own.missions[0] as MissionSpec);
    for (const language of ["ru", "en"] as const) {
      const missing: string[] = [];
      for (const [id, text] of words(book, language, missing, texts)) expect(text, `${language} ${id}`).not.toMatch(/\{[A-Za-z0-9]+\}/);
      expect(missing, language).toEqual([]);
    }
  });
});

describe("the Almanac of mission 5", () => {
  it("says everything in both catalogues, and knows the teller, the grove and the house with terraces", async () => {
    const own = await loadContentFor("m05_thin_water");
    const texts = await loadAllTexts();
    const book = bookOf(own, own.missions[0] as MissionSpec);
    for (const language of ["ru", "en"] as const) {
      const missing: string[] = [];
      for (const [id, text] of words(book, language, missing, texts)) expect(text, `${language} ${id}`).not.toMatch(/\{[A-Za-z0-9]+\}/);
      expect(missing, language).toEqual([]);
    }
    expect(entryIds(book)).toEqual(expect.arrayContaining([`people.${TELLER}`, "buildings.date_grove", "buildings.drying_floor", "houses.tier.terrace_residence"]));
    expect(loadPortraits().portraits[TELLER]).toBeDefined();
  });
});
