// SaveDoc: the decoded save payload (architecture.md, "Saves: Document model"). A plain
// object of scalars, strings and typed arrays holding simulation state only (SAV-X4). The
// save package wraps it in an envelope, encodes and stores it; it never looks inside.
import type { Command } from "../api/commands";
import type { SavedCells, SavedPaths } from "../entities/tables";
import type { IntArray } from "../kernel/hash";
import type { SavedGuests } from "../systems/mission/guest-state";
import type { SavedFamilies } from "../systems/families/family-state";
import type { SavedWorks } from "../systems/works/works-state";
import type { SavedTrade } from "../systems/trade/trade-state";
import type { SavedValley } from "../systems/mission/valley-state";
import type { SavedKeepers } from "../systems/keepers/keeper-state";
import type { SavedVisitors } from "../systems/mission/visitor-state";

/** Schema version of SaveDoc. +1 with every change of shape, together with a migration. */
// Version history:
//  1  M0: terrain, height, road, occupant; buildings; walkers; city scalars and rng.
//  2  M1-12/13/15: grid layers `resource` and `fertility`; city fields `floodStrength`,
//     `floodNextPlusOne`, `floodForecastPlusOne`, `floodWeights`; id table
//     `floodStrengths`; the `pathQueue` table. A version 1 save gets: both layers zero,
//     the three scalars 0, empty `floodWeights` and `floodStrengths`, an empty queue.
//     M1-14/16/17/18/19/20 extended version 2 without a new number: building columns `w`,
//     `h`, `builtDay`, `staff`, `walkersOut`, `report`, `tier`, `residents`, `arriving`,
//     `riseCount`, `fallCount`, `failCode`, `vacantMonths`, `cropPlusOne`, `work`; walker
//     columns `targetPlusOne`, `goodPlusOne`, `amount`, `routePos`, `waiting`; city fields
//     `lowWaterLevel`, `sandbox`, `funds`, `maxTierPlusOne`, `entryPlusOne`, `exitPlusOne`,
//     `migrantsDue`, `undoKind`, `undoRefund`, `undoUsed`, `undoPieces`, `freshRoads`; id
//     tables `goods`, `services`, `resources`; the section `stores` with `stock`,
//     `serviceUntil`, `routes`, `traces`. Two shapes of version 2 therefore exist; the
//     migration from 2 to 3 reads both.
//  3  M1-21/22/48: building columns `fireRisk`, `burnDays`, `ruin`; city fields
//     `floodPresetPlusOne`, `startTick`, `startFunds`, `councilPaysWages`, `missionLimits`,
//     `missionStatus`, `wonTickPlusOne`, `goalsMet`, `devCommandsUsed`, `ledgerThisYear`,
//     `ledgerLastYear`, `allowedBuildings`, `allowedRoads`, `goals`; id tables `ledgerLines`
//     and `goalKinds`. A version 2 save gets: the three columns zero, the scalars 0 (with
//     `councilPaysWages` 1 for a sandbox city), empty ledger tables, no goals and no limits
//     (packages/save/src/migrations/v2_to_v3.ts, which also completes the older shape of 2).
//  4  Treasury with a safety net (owner's decision after the first session): city fields
//     `yearlyAllowance`, `lowFunds`, `debtFails`, `rescueGiftSent`. A version 3 save of
//     mission 1 gets the mission's values (130, 100, 0), any other city 0, 0 and `debtFails`
//     1 when it is held to a purse; the rescue gift counts as not yet sent
//     (packages/save/src/migrations/v3_to_v4.ts). The ledger gained the line
//     `ledger.allowance`; lines are matched by name, so that is no change of shape.
//  5  Grain from the Council for the first granary (owner's decision "milder fire and grain
//     from the Council"): city field `councilGrainDue`. A version 4 save gets 0: its town
//     was founded before the Council promised any grain
//     (packages/save/src/migrations/v4_to_v5.ts).
//  6  The Council pays for deeds (decision D_council_pays_for_deeds): city fields `debtLimit`
//     and `rescueGift` (until then read from the content's economy), `debtSelective`,
//     `debtKinds`, `councilSteps`, `councilStepsPaid`, `fireFreeDays`; id table `stepKinds`. A version 5 save gets the
//     terms its town was founded on, a limit of -2000 for everything and a gift of 1500, and no steps
//     (packages/save/src/migrations/v5_to_v6.ts). The ledger gained the line `ledger.steps`;
//     lines are matched by name, so that is no change of shape.
//  7  A town can be lost (decision D_town_lost): city fields `townStood`, `famineMonths`,
//     `thirstMonths`, `fewMonths`, `annals`, `annalNow`; id table `annalFields`; the mission
//     status 4, lost; `debtFails` is gone, because debt ends no mission. A version 6 save gets
//     zeros and an empty table: nothing is counted yet, and its annals begin with the month in
//     which it is loaded (packages/save/src/migrations/v6_to_v7.ts).
//  8  The Council's question of the year (decision D_council_question): the city fields
//     `questionFromYear` to `questionsDeclined`, `councilQuestions`, `questionsAsked`; id table
//     `questionKinds`. A version 7 save of mission 1 gets the questions the mission had when
//     version 8 was released, none of them asked yet; any other city none
//     (packages/save/src/migrations/v7_to_v8.ts). The ledger gained the line `ledger.questions`.
//  9  A town that pays its own way (decision D_m2_purse): city fields `townRules`, `taxStep`,
//     `wageStep`, `maxFamilies`, `fullStoreYear`, `sectorOrder`, `sectorsOff`; building column
//     `off`; id table `sectors`. A version 8 save gets the state of a town that has none of it:
//     no town rules, the default steps and the default order, nothing switched off
//     (packages/save/src/migrations/v8_to_v9.ts). The ledger gained the lines `ledger.tax` and
//     `ledger.wages`, the annals the fields `tax`, `wages` and `wagesUnpaid`, the steps the
//     kind `housing_tier`; all of them are matched by name.
// 10  A town that makes things (decision D_m2_chains): city fields `bookNow`,
//     `bookLast`; id table `bookFields`; the section `stores.policy`. The cycle of a
//     workshop is counted in the building columns `work` and `state`, which every version has.
//     A version 9 save gets no policy and a book without an entry
//     (packages/save/src/migrations/v9_to_v10.ts).
// 11  Good streets and the crown (decision D_m2_streets_and_crown): city fields `orderNext` to
//     `orderLastDay`, `waveFamilies` to `waveDay`, `knotsOn`, `knotsTied`, `knotMonths`,
//     `orderTerms`, `orderGoods`; id tables `strands` and `knots`. A version 10 save gets a town
//     without orders, without a wave of families and without knots
//     (packages/save/src/migrations/v10_to_v11.ts). The ledger gained the line `ledger.orders`,
//     the book of goods the field `sold`, the goals the kind `strand`; all are matched by name.
// 12  Buildings the player turned (decision D_turn_buildings): building column `turnPlusOne`; a
//     pending "placeBuilding" may carry `turn`. A version 11 save gets the column zero: nobody
//     chose a heading, every building looks at its road (packages/save/src/migrations/v11_to_v12.ts).
// 13  Wear, health and discontent (decision D_m2_risks): building columns `wear` and `sickDays`; city
//     fields `lowHealthMonths` and `discontentMonths`. A version 12 save gets all of them zero, and a town
//     that may build the healer's hut may build the mender's yard as well
//     (packages/save/src/migrations/v12_to_v13.ts). The annals gained the fields `worn` to
//     `leftDiscontent`; they are matched by name.
// 14  A visiting caravan (decision D_visiting_caravan): the section `systems.visitors`, the building
//     column `packAnimal`, a pending "tradeWithVisitors". A version 13 save gets the column zero; a
//     running town of mission 1 gets the terms of that mission and its first caravan at the next month
//     of a visit, and `drover` at the end of `idTables.walkers`; any other town gets an empty section
//     (packages/save/src/migrations/v13_to_v14.ts). The ledger gained the line `ledger.trade`,
//     matched by name.
// 15  Naveth's caravan (decision D_naveth_caravan): a row of `systems.visitors.wares` has three more
//     numbers (the good, the load, the gift), the section two more (`loadLeft`, `giftGiven`), and there is
//     a third kind of ware, "good". A version 14 save gets zeros in all of them; a running town of
//     mission 2 gets the terms of that mission, its first caravan at the next month of a visit, and
//     `naveth_carter` at the end of `idTables.walkers` (packages/save/src/migrations/v14_to_v15.ts). The
//     book of goods gained the field `brought`, matched by name.
// 16  A second caller (decision D_soku_bend_caravan): what was one caravan in `systems.visitors` is the first
//     row of the list `callers`, with its own `purseNext` and `giftGiven`; the numbers of the visit gained
//     `turn` and `nextPlusOne`; a pending "admitVisitors". A version 15 save gets the list from what it has
//     and zeros in the two numbers: nobody has been admitted (packages/save/src/migrations/v15_to_v16.ts).
// 17  Guests from far lands (decision D_far_guests): the section `systems.guests`; in `systems.visitors` the
//     number `nextPlusOne` became the list `waiting`, and a caller may have neither months nor wares; a
//     pending "answerGuests". A version 16 save keeps who waits; a running town of mission 2 gets the
//     terms of that mission, with no year drawn yet, its three peoples behind its caravan and at the end
//     of `idTables.walkers`; any other town gets an empty section (packages/save/src/migrations/v16_to_v17.ts).
// 18  The Keepers (decision D_keepers): the section `systems.keepers`, a row for each who has arrived, by the
//     Keeper's id, and with a list of the names of its numbers, so that later numbers need no new version. A version 17
//     save gets an empty list: no mission had them (packages/save/src/migrations/v17_to_v18.ts).
// 19  Families and ages (decision D_families_and_ages): the section `systems.families`, the numbers of the town with a
//     list of their names, the people of each house by year of life and who of them seeks a home, as non-zero cells, and the four words the
//     rule draws from. A version 18 save gets the section of a town without the rule, and a pending
//     "raiseFamilies" cannot be in it (packages/save/src/migrations/v18_to_v19.ts).
// 20  Works (decision D_works): the section `systems.works`, the numbers of the town and, for each building, the
//     crop to come, the hands a field can spare, the silt gathered, the crews of a lodge and the stages of a monument, as
//     non-zero cells; both with a list of their names, so that later numbers need no new version. A version 19
//     save gets the section of a town without the rules (packages/save/src/migrations/v19_to_v20.ts).
// 21  The valley's share, requests and the Kept Word (decision D_valley_share_and_requests): the section `systems.valley`, its
//     numbers with a list of their names, and the requests with the ids of who asks and of the good; the ledger lines
//     `ledger.share` and `ledger.requests`; a pending "answerRequest" or "sendRequest". The trade routes
//     (decision D_trade_routes): the section `systems.trade` and a pending "openRoute" or "setTradePolicy". A version 20 save gets two empty
//     sections: no mission had them (packages/save/src/migrations/v20_to_v21.ts).
export const SAVE_VERSION = 21;

/** Columns or layers by name. Every array of one table has the same length. */
export type ArrayTable = Record<string, IntArray>;

export interface SaveDoc {
  saveVersion: number;
  /** ContentDb.dataVersion (the hash of every data document) of the build that wrote the save. Informative; not checked on load. */
  contentVersion: string;
  mapId: string;
  missionId: string;
  /**
   * Content string ids in the index order this save's numbers use (SAV-M2). On load every
   * stored index is remapped to the current content through these tables.
   */
  idTables: {
    terrain: string[];
    roads: string[];
    buildings: string[];
    walkers: string[];
    /** Random stream names in the order of `city.rng`. */
    rngStreams: string[];
    /** Flood strength ids, weakest first, in the order of `city.floodWeights`. Empty without a flood. */
    floodStrengths: string[];
    /** Goods in the order of the cells of `stores.stock` and of every stored good index. */
    goods: string[];
    /** Services in the order of the cells of `stores.serviceUntil`. */
    services: string[];
    /** The map's resource ids in the order the `resource` layer uses (value = index + 1). */
    resources: string[];
    /** Ledger lines in the order of `city.ledgerThisYear` and `city.ledgerLastYear`. */
    ledgerLines: string[];
    /** Goal kinds in the order the kind codes of `city.goals` use. */
    goalKinds: string[];
    /** Step kinds in the order the kind codes of `city.councilSteps` use. */
    stepKinds: string[];
    /** Question kinds in the order the kind codes of `city.councilQuestions` use. */
    questionKinds: string[];
    /** Fields of a row of the annals, in the order of `city.annals` and `city.annalNow`. */
    annalFields: string[];
    /** Fields of the book of goods in the order of `city.bookNow` and `city.bookLast`: one number per good of `goods` for each. */
    bookFields: string[];
    /** Labour sectors in the order of `city.sectorsOff` and of the numbers in `city.sectorOrder`. */
    sectors: string[];
    /** Strands of the reed crown, in the order the subject of a goal "strand" uses; empty without them. */
    strands: string[];
    /** Its knots in the order of `city.knotsOn`, `city.knotsTied` and `city.knotMonths`. */
    knots: string[];
  };
  grid: { width: number; height: number; layers: ArrayTable };
  /** `slots` is the store's high-water mark; each column holds exactly that many entries. */
  buildings: { slots: number; columns: ArrayTable };
  walkers: { slots: number; columns: ArrayTable };
  city: {
    seed: number;
    tick: number;
    seqInTick: number;
    floodStrength: number;
    floodNextPlusOne: number;
    floodForecastPlusOne: number;
    lowWaterLevel: number;
    sandbox: number;
    funds: number;
    maxTierPlusOne: number;
    entryPlusOne: number;
    exitPlusOne: number;
    migrantsDue: number;
    undoKind: number;
    undoRefund: number;
    undoUsed: number;
    floodPresetPlusOne: number;
    startTick: number;
    startFunds: number;
    councilPaysWages: number;
    missionLimits: number;
    missionStatus: number;
    wonTickPlusOne: number;
    goalsMet: number;
    devCommandsUsed: number;
    yearlyAllowance: number;
    lowFunds: number;
    rescueGiftSent: number;
    councilGrainDue: number;
    debtLimit: number;
    debtSelective: number;
    rescueGift: number;
    councilStepsPaid: number;
    fireFreeDays: number;
    townStood: number;
    famineMonths: number;
    thirstMonths: number;
    fewMonths: number;
    lowHealthMonths: number;
    discontentMonths: number;
    questionFromYear: number;
    questionAskDays: number;
    questionAnswerDays: number;
    questionYear: number;
    questionStage: number;
    questionRowPlusOne: number;
    questionTarget: number;
    questionSinceDay: number;
    questionAnswerBy: number;
    questionLastDay: number;
    questionBroken: number;
    questionsMet: number;
    questionsMissed: number;
    questionsDeclined: number;
    townRules: number;
    taxStep: number;
    wageStep: number;
    maxFamilies: number;
    fullStoreYear: number;
    orderNext: number;
    orderStage: number;
    orderAsked: number;
    orderTaken: number;
    orderSent: number;
    orderValue: number;
    orderLastDay: number;
    waveFamilies: number;
    waveAtResidents: number;
    waveLeadMonths: number;
    waveStage: number;
    waveDay: number;
    /** Rings booked per ledger line, this calendar year and the one before; one entry per `idTables.ledgerLines`. */
    ledgerThisYear: Int32Array;
    ledgerLastYear: Int32Array;
    /** 1 per allowed kind, in the order of `idTables.buildings` and `idTables.roads`. */
    allowedBuildings: Uint8Array;
    allowedRoads: Uint8Array;
    /** 1 per building kind that may be bought on debt, in the order of `idTables.buildings`. */
    debtKinds: Uint8Array;
    /** Position to index into `idTables.sectors`. */
    sectorOrder: Uint8Array;
    /** 1 per sector that is switched off, in the order of `idTables.sectors`. */
    sectorsOff: Uint8Array;
    /** The goals as triples (kind, subject, target); a "stock" subject is an index into `idTables.goods` plus one. */
    goals: Int32Array;
    /** The Council's steps as fours (kind, subject, target, rings); a "stock" subject is an index into `idTables.goods` plus one. */
    councilSteps: Int32Array;
    /** The Council's questions, QUESTION_FIELDS numbers each (systems/mission/question.ts); a "stock" subject is an index into `idTables.goods` plus one. */
    councilQuestions: Int32Array;
    /** How often each was asked. */
    questionsAsked: Int32Array;
    /** One row per closed month, oldest first; one entry per `idTables.annalFields` in each. */
    annals: Int32Array;
    /** The counters of the running month, in the same order. */
    annalNow: Int32Array;
    /** The book of goods of the running month and of the last closed one: per entry of `idTables.bookFields` one number per good. */
    bookNow: Int32Array;
    bookLast: Int32Array;
    knotsOn: Uint8Array;
    knotsTied: Uint8Array;
    knotMonths: Int32Array;
    orderTerms: Int32Array;
    /** One flag per good of `idTables.goods`. */
    orderGoods: Uint8Array;
    /** The pieces of the last placement (kernel/state.ts). */
    undoPieces: Int32Array;
    /** Road tiles laid within the refund window as pairs (tile, day laid), oldest first. */
    freshRoads: Int32Array;
    /** One weight per entry of `idTables.floodStrengths`. */
    floodWeights: Int32Array;
    /** Four words per stream, in `idTables.rngStreams` order. */
    rng: Uint32Array;
  };
  /** Waiting path requests in service order; each column holds exactly `count` entries. */
  pathQueue: { count: number; columns: ArrayTable };
  /** Side stores keyed by building or walker slot, in their saved forms (entities/tables.ts). */
  stores: {
    /** Goods held per building slot; the columns are the goods of `idTables.goods`. */
    stock: SavedCells<Uint16Array>;
    /** What a store does with a good, per building slot; the columns are the goods of `idTables.goods`. */
    policy: SavedCells<Uint16Array>;
    /** Service timers per house slot; the columns are the services of `idTables.services`. */
    serviceUntil: SavedCells<Int32Array>;
    /** Per walker slot: its route. */
    routes: SavedPaths;
    /** Per building slot: its patrol traces. */
    traces: SavedPaths;
  };
  /** Per-system sections, each written, read and hashed by the file of its system. */
  systems: {
    /** The visiting caravan (systems/mission/visitor-state.ts). */
    visitors: SavedVisitors;
    /** The guests from far lands (systems/mission/guest-state.ts). */
    guests: SavedGuests;
    /** The Keepers who have arrived (systems/keepers/keeper-state.ts). */
    keepers: SavedKeepers;
    /** Families and ages (systems/families/family-state.ts). */
    families: SavedFamilies;
    /** Crops, field hands, silt, crews and monuments (systems/works/works-state.ts). */
    works: SavedWorks;
    /** The valley's share, the requests and the Kept Word (systems/mission/valley-state.ts). */
    valley: SavedValley;
    /** The trade routes (systems/trade/trade-state.ts). */
    trade: SavedTrade;
  };
  /** Commands that were queued and not yet applied when the save was taken. */
  pendingCommands: Command[];
}
