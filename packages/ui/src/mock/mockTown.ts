// A town that pays its own way, with invented values, for the component tests (mission 2). The
// values are placeholders, not rule numbers.

import type { GoodRowSample, KnotSample, OrderSample, SectorSample, StoresSample, TownOverviewSample, TownSample } from "../town";

const sector = (id: string, have: number, need: number, more: Partial<SectorSample> = {}): SectorSample =>
  ({ id, nameKey: `labour.sector.${id}.name`, on: true, have, need, needOff: 0, buildings: need === 0 ? 0 : 2, ...more });

const knot = (id: string, state: KnotSample["state"], months = 0): KnotSample => ({
  id, nameKey: `knot.${id}.name`, state, months, monthsNeeded: 3,
  ask: { key: "council.ask.water", params: { percent: 80 } }, now: { key: "council.now.percent", params: { value: 62 } },
  figure: { key: "ui.inspector.percent", params: { percent: 62 } },
  help: { key: "council.help.water", params: { building: { key: "building.carrier_station.name" } }, showMe: { select: { kind: "building", id: 7 } } },
});

export const mockOrder = (patch: Partial<OrderSample> = {}): OrderSample => ({
  asked: 60, taken: null, sent: 0, monthKey: "calendar.month.dust", daysLeft: 88,
  wares: [{ good: "baskets", nameKey: "good.baskets.name", picture: null, rings: 6.4, ready: 14, spare: 0 }, { good: "pottery", nameKey: "good.pottery.name", picture: null, rings: 8, ready: 0, spare: 0 }],
  offers: [{ share: "all", units: 60, rings: 384 }, { share: "half", units: 30, rings: 192 }, { share: "none", units: 0, rings: 0 }],
  sendUnits: 0, sendRings: 0, allUnits: 0, allRings: 0, kept: null, blocked: null, ...patch,
});

export const mockGood = (good: string, patch: Partial<GoodRowSample> = {}): GoodRowSample => ({
  good, nameKey: `good.${good}.name`, picture: null, stored: 20, room: 380, trend: "up", harvest: false, made: 12, used: 5, usedBy: "homes", sold: 0, lost: 0, monthsTenths: 45, overYear: false, waiting: 0, gap: null, ...patch,
});

export const mockStores = (patch: Partial<StoresSample> = {}): StoresSample => ({
  food: {
    state: "lasts", line: { key: "council.stores.food.lasts" }, storesTenths: 71, allTenths: 93, harvestTenths: 58, fields: { key: "council.stores.fields", params: { feeds: { key: "council.span.people", count: 220 }, people: 190 } }, fieldsShort: false,
  },
  goods: [
    mockGood("barley", { stored: 312, room: 288, harvest: true, made: 410, used: 19, monthsTenths: 164, overYear: true }), mockGood("clay", { usedBy: "workshops", trend: "even" }),
    mockGood("baskets", { trend: "down", sold: 9, waiting: 6, gap: { key: "council.stores.gap.homes", params: { homes: 6 } } }),
    mockGood("pottery", { stored: 0, room: null, trend: null, made: 0, used: 0, monthsTenths: null, gap: { key: "council.stores.gap.nobody", params: { building: { key: "building.kiln.name" } } } }),
  ],
  reserves: null, fieldsFirst: null,
  ...patch,
});

export const mockOverview = (patch: Partial<TownOverviewSample> = {}): TownOverviewSample => ({
  advice: [], holds: [], residents: 190, tiers: [{ tierKey: "housing.tier.mud_hut.name", homes: 20, residents: 150 }, { tierKey: "housing.tier.brick_cottage.name", homes: 4, residents: 40 }],
  lastMonth: { came: 12, left: 3 }, families: null,
  mood: { value: 63, reasons: [{ id: "tax", nameKey: "council.mood.tax", points: -10, page: "treasury" }, { id: "work", nameKey: "council.mood.work", points: 28, page: "hands" }] },
  years: [{ id: "residents", nameKey: "council.years.residents", now: 190, last: 120 }, { id: "harvest", nameKey: "council.years.harvest", now: 410, last: null }], ...patch,
});

export function mockTown(patch: Partial<TownSample> = {}): TownSample {
  return {
    overview: mockOverview(), stores: mockStores(),
    treasury: {
      tax: 50, wages: 65, unpaid: 0, lastUnpaid: 0, paysWages: true, daysToMonthEnd: 9, taxStep: 2,
      taxSteps: [[0, 0, 70, 1], [50, 25, 66, 1], [100, 50, 60, 2], [150, 75, 40, null]].map(([percent = 0, rings = 0, mood = 0, riseMonths = null]) => ({ percent: percent ?? 0, rings: rings ?? 0, mood: mood ?? 0, riseMonths })),
      wageStep: 1, wageSteps: [{ rings: 6, cost: 49, mood: 52, short: false }, { rings: 8, cost: 65, mood: 60, short: false }, { rings: 10, cost: 82, mood: 68, short: true }],
      perHands: 10, faults: [], loan: null, share: null, way: null, year: [{ key: "ledger.tax", amount: 210 }, { key: "ledger.wages", amount: -260 }], yearTotal: -50,
      byTier: [{ tierKey: "housing.tier.mud_hut.name", houses: 33, rings: 50 }], housesOnCord: 35, houses: 43,
    },
    hands: {
      open: true, workforce: 97, employed: 82, seasonal: 0, idle: 15, vacant: 4, manyIdle: true, manyVacant: false, helps: [],
      sectors: [sector("water_food", 40, 40), sector("safety_health", 0, 0), sector("storage_trade", 20, 24, { showMe: { select: { kind: "building", id: 3 } } }), sector("workshops", 22, 22)],
    },
    care: {
      score: 41, low: true,
      parts: [["healer", 12, 40], ["water", 14, 25], ["food", 9, 15], ["room", 6, 20]].map(([id, points, most]) => ({ id: String(id), nameKey: `council.care.part.${String(id)}`, points: Number(points), most: Number(most) })),
      state: { key: "council.care.state.low", params: { mark: 45, months: { key: "guide.span.months", count: 1 } } }, help: { key: "ui.care.help.healer", showMe: { select: { kind: "building", id: 11 } } },
      sick: 0, worn: 2, unhappy: null,
      cover: [
        { id: "fire", nameKey: "council.care.cover.fire", cared: 30, all: 30, gap: null },
        { id: "wear", nameKey: "council.care.cover.wear", cared: 12, all: 34, gap: { key: "ui.mender.cause.noPost", showMe: { select: { kind: "building", id: 12 } } } },
      ],
      years: [{ id: "fires", nameKey: "council.care.year.fires", now: 1, last: 0 }, { id: "left", nameKey: "council.care.year.left", now: 0, last: 4 }],
    },
    crown: {
      strands: [
        { id: "hearth", nameKey: "strand.hearth.name", tied: 1, goal: 2, knots: [knot("clean_cups", "slipping", 1), knot("full_larders", "tying", 2), knot("tended", "loose")] },
        { id: "memory", nameKey: "strand.memory.name", tied: 0, goal: null, knots: [] },
      ],
      next: "clean_cups",
    },
    keepers: null, trade: null, requests: null, map: null, order: null, wave: null, ...patch,
  };
}
