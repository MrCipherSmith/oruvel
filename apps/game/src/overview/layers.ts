// The map's layers (D_desktop_controls, D_layers_and_routes; PRD FR-OVER-02, 03, 05, 07): what
// each one shows, from facts the simulation's view already gives. Nothing is worked out here that
// a rule decides: which ground a well serves, how high a fire risk is, how far a walker goes, how
// long a service lasts and how wanted a place is are the core's own answers.
//
// One table, `LAYERS`, holds them all, by the question they answer:
//
//   homes     water    the ground a well may be dug on, the ground the wells and the carriers
//                      serve; homes with and without
//             food     the ground the vendors' rounds serve; what the larders hold; the stores
//   services  carriers, watch, healing: the ground the rounds of one service cover, and
//                      for every home how long the last visit still counts
//             tax      the same for the reckoner: who is on the cord
//   works     fire     the ground the wardens' rounds serve; the fire risk of every building
//             wear     the ground the menders' rounds serve; how worn every building is
//             staffing which buildings have all their hands, some, none
//   ground    silt     what the river left in the ground, in three steps
//             flood    the ground under water every year, this time (from the Reading on: the
//                      coming year's forecast), and only at the city's strongest flood
//             wanted   how a place draws or repels the families, in five steps, and the homes
//                      that would rise if their place were better
//
// A new layer is one more entry of the table and its texts: buttons, keys, legend, the value on a press and the checks of the ramps follow.
//
// A layer is a step for every tile and a plate for every building it speaks of. The steps go
// from light to dark or from small to large with what they mean, and a plate carries dark bars
// (none, one, two), so that none is told by its hue alone; the legend is made from the same
// list as the picture, so it cannot say otherwise, and so is the line in the panel of what is
// pressed (`layerValue`).

import { slotAt, slotIndex, type SlotName } from "@rc/asset-kit";
import { givesService } from "@rc/content";
import type { BuildingKindDef, ContentDb, OverviewDef, TextKey } from "@rc/content";
import { RUIN_RUBBLE, type SimView } from "@rc/sim-core";
import type { LayerPlate } from "@rc/render-babylon";
import type { LayerStep, TextParams } from "@rc/ui";

import type { FloodOutlook } from "../guide/floodOutlook";
import { roundOf } from "../refbook/watchFacts";

export const LAYER_IDS = ["water", "food", "carriers", "watch", "healing", "tax", "fire", "wear", "staffing", "silt", "flood", "wanted"] as const;
export type LayerId = (typeof LAYER_IDS)[number];

/** The groups of the list, in its order. */
export const LAYER_GROUPS = ["homes", "services", "works", "ground"] as const;
export type LayerGroup = (typeof LAYER_GROUPS)[number];

export interface PicturePlate extends LayerPlate {
  /** The number of its step in `steps`, counted from 1. */
  readonly step: number;
}

export interface LayerPicture {
  readonly id: LayerId;
  readonly aboutKey: TextKey;
  readonly steps: readonly LayerStep[];
  /** One entry per tile: 0, or the number of its step in `steps`, counted from 1. */
  readonly tiles: Uint8Array;
  readonly plates: readonly PicturePlate[];
}

export interface LayerSource {
  readonly view: SimView;
  readonly content: ContentDb;
  readonly flood: Pick<FloodOutlook, "reachSure" | "reachNow">;
  readonly tuning: OverviewDef;
}

export interface LayerValue { readonly key: TextKey; readonly params: TextParams }

interface Rect { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
interface Standing { readonly slot: number; readonly kind: BuildingKindDef }

/** What a layer paints with. Steps are numbered from 1 in the order they are named: the order of the legend. */
interface Brush extends LayerSource {
  /** Names a step of the ground. */
  ground(labelKey: TextKey, slot: SlotName): number;
  /** Names a step of buildings: `size` in percent of the footprint, `bars` across it. */
  plate(labelKey: TextKey, slot: SlotName, size: number, bars?: 0 | 1 | 2): number;
  wash(rect: Rect | null, step: number): void;
  /** The ground where the mask is above 0 and no step lies yet. */
  washWhere(mask: ArrayLike<number> | null, step: number): void;
  washTile(tile: number, step: number): void;
  /** The ground of every round of this kind that somebody walks now. */
  washRounds(step: number, wanted: (kind: BuildingKindDef) => boolean): void;
  hang(slot: number, step: number): void;
  /** The buildings that stand (rubble does nothing and lacks nothing), and the homes people live in: an empty lot needs nothing yet. */
  readonly standing: readonly Standing[];
  readonly homes: readonly number[];
}

interface LayerDef {
  readonly group: LayerGroup;
  readonly nameKey: TextKey;
  readonly aboutKey: TextKey;
  /** Whether this town has what the layer speaks of: the kinds are those the mission lets the player build. */
  offered(content: ContentDb, kinds: readonly BuildingKindDef[]): boolean;
  paint(brush: Brush): void;
  /** The exact value under a press, in words: of the building in a slot, or of a tile. Null where the step's own word is exact. */
  value?(source: LayerSource, at: { readonly slot: number; readonly tile: number }): LayerValue | null;
}

const hexOf = (name: SlotName): string => slotAt(slotIndex(name)).hex.toLowerCase();
const daysOf = (ticks: number, content: ContentDb): TextParams[string] => ({ key: "guide.span.days", count: Math.max(1, Math.ceil(ticks / content.calendar.ticksPerDay)) });
const serviceAt = (content: ContentDb, id: string): number => content.services.findIndex((service) => service.id === id);
const isHome = ({ view, content }: LayerSource, slot: number): boolean =>
  slot >= 0 && content.buildings[view.buildings.kind[slot] ?? -1]?.role === "house" && (view.buildings.residents[slot] ?? 0) > 0;
const always = (): boolean => true;

/** Tenths of a month of food in the larder of a home. */
function foodTenths({ view, content }: LayerSource, slot: number): number {
  let months = 0;
  for (const held of view.house(slot)?.larder ?? []) if (content.goods[held.good]?.category === "food") months += held.monthsTenths;
  return months;
}

/** One service of the patrols: the ground its rounds cover, and how long the last visit still counts in every home. */
function serviceLayer(id: "carriers" | "watch" | "healing" | "tax", serviceOf: (content: ContentDb) => number): LayerDef {
  const word = (part: string): TextKey => `ui.layer.${id}.${part}`;
  return {
    group: "services", nameKey: `ui.layer.${id}`, aboutKey: word("about"),
    offered: (content, kinds) => {
      const service = serviceOf(content);
      return service >= 0 && kinds.some((kind) => kind.patrol !== null && givesService(kind, service));
    },
    paint(brush) {
      const { view, content, tuning } = brush;
      const service = serviceOf(content);
      const reach = brush.ground(word("reach"), "accent_turquoise");
      const source = brush.plate(word("source"), "accent_white", tuning.plateHigh);
      const covered = brush.plate("ui.layer.service.covered", "reed_green", tuning.plateLow);
      const low = brush.plate("ui.layer.service.low", "accent_saffron", tuning.plateMid, 1);
      const none = brush.plate("ui.layer.service.none", "accent_madder", tuning.plateHigh, 2);
      const fades = ((content.services[service]?.durationDays ?? 0) * content.calendar.ticksPerDay * tuning.serviceLowPercent) / 100;
      brush.washRounds(reach, (kind) => givesService(kind, service));
      for (const { slot, kind } of brush.standing) if (kind.patrol !== null && givesService(kind, service)) brush.hang(slot, source);
      for (const slot of brush.homes) {
        const left = view.buildings.serviceTicksLeft(slot, service);
        brush.hang(slot, left <= 0 ? none : left < fades ? low : covered);
      }
    },
    value(source, { slot }) {
      if (!isHome(source, slot)) return null;
      const left = source.view.buildings.serviceTicksLeft(slot, serviceOf(source.content));
      return left <= 0 ? null : { key: "ui.layer.service.value", params: { days: daysOf(left, source.content) } };
    },
  };
}

const LAYERS: Readonly<Record<LayerId, LayerDef>> = {
  water: {
    group: "homes", nameKey: "ui.layer.water", aboutKey: "ui.layer.water.about", offered: always,
    paint(brush) {
      const { view, content, tuning } = brush;
      const carrying = view.mission.allowsBuilding(content.buildings.find((kind) => kind.carriedWaterLevel > 0)?.id ?? "");
      const can = brush.ground("ui.layer.water.can", "river_clear");
      const carried = carrying ? brush.ground("ui.layer.water.carried", "chalkstone_pale") : 0;
      const reach = brush.ground("ui.layer.water.reach", "accent_indigo");
      const source = brush.plate("ui.layer.water.source", "accent_white", tuning.plateHigh);
      const has = brush.plate("ui.layer.water.has", "accent_turquoise", tuning.plateLow);
      const none = brush.plate("ui.layer.water.none", "accent_madder", tuning.plateHigh, 2);
      brush.washWhere(view.groundwater(), can);
      if (carried > 0) brush.washRounds(carried, (kind) => kind.carriedWaterLevel > 0);
      for (const { slot, kind } of brush.standing) {
        if (kind.water === null) continue;
        brush.wash(view.buildings.reach(slot), reach);
        brush.hang(slot, source);
      }
      for (const slot of brush.homes) brush.hang(slot, (view.house(slot)?.waterLevel ?? 0) > 0 ? has : none);
    },
  },
  food: {
    group: "homes", nameKey: "ui.layer.food", aboutKey: "ui.layer.food.about", offered: always,
    paint(brush) {
      const { tuning } = brush;
      const reach = brush.ground("ui.layer.food.reach", "accent_turquoise");
      const source = brush.plate("ui.layer.food.source", "accent_white", tuning.plateHigh);
      const enough = brush.plate("ui.layer.food.has", "reed_green", tuning.plateLow);
      const short = brush.plate("ui.layer.food.short", "accent_saffron", tuning.plateMid, 1);
      const none = brush.plate("ui.layer.food.none", "accent_madder", tuning.plateHigh, 2);
      brush.washRounds(reach, (kind) => kind.role === "vendor");
      for (const { slot, kind } of brush.standing) if (kind.role === "vendor" || (kind.role === "storage" && kind.storage?.accepts.includes("food") === true)) brush.hang(slot, source);
      for (const slot of brush.homes) {
        const months = foodTenths(brush, slot);
        brush.hang(slot, months === 0 ? none : months < tuning.foodMonthsTenths ? short : enough);
      }
    },
    value(source, { slot }) {
      if (!isHome(source, slot)) return null;
      const tenths = foodTenths(source, slot);
      return tenths === 0 ? null : { key: "ui.layer.food.value", params: { months: Math.floor(tenths / 10), tenth: tenths % 10 } };
    },
  },
  carriers: serviceLayer("carriers", (content) => serviceAt(content, "clean_water")),
  watch: serviceLayer("watch", (content) => content.risk.fireService),
  healing: serviceLayer("healing", (content) => serviceAt(content, "healing")),
  tax: serviceLayer("tax", (content) => content.town?.taxService ?? -1),
  fire: {
    group: "works", nameKey: "ui.layer.fire", aboutKey: "ui.layer.fire.about", offered: always,
    paint(brush) {
      const { view, content, tuning } = brush;
      const { fireService } = content.risk;
      const reach = brush.ground("ui.layer.fire.reach", "accent_turquoise");
      const source = brush.plate("ui.layer.fire.source", "accent_white", tuning.plateHigh);
      const low = brush.plate("ui.layer.fire.low", "reed_green", tuning.plateLow);
      const rising = brush.plate("ui.layer.fire.rising", "accent_saffron", tuning.plateMid, 1);
      const high = brush.plate("ui.layer.fire.high", "accent_madder", tuning.plateHigh, 2);
      const { buildings } = view;
      brush.washRounds(reach, (kind) => givesService(kind, fireService));
      for (const { slot, kind } of brush.standing) {
        if (kind.patrol !== null && givesService(kind, fireService)) brush.hang(slot, source);
        else if (kind.fireRisePerMonth > 0) {
          const burns = (buildings.burnDays[slot] ?? 0) > 0;
          brush.hang(slot, burns || buildings.fireMarked(slot) ? high : (buildings.fireRisk[slot] ?? 0) >= tuning.riskRising ? rising : low);
        }
      }
    },
    value({ view, content }, { slot }) {
      const kind = content.buildings[view.buildings.kind[slot] ?? -1];
      if (slot < 0 || kind === undefined || kind.fireRisePerMonth <= 0 || (view.buildings.burnDays[slot] ?? 0) > 0) return null;
      return { key: "ui.layer.fire.value", params: { percent: view.buildings.fireRisk[slot] ?? 0 } };
    },
  },
  wear: {
    group: "works", nameKey: "ui.layer.wear", aboutKey: "ui.layer.wear.about",
    offered: (content, kinds) => content.townRisk !== null && kinds.some((kind) => kind.patrol !== null && kind.service === serviceAt(content, "building_care")),
    paint(brush) {
      const { view, content, tuning } = brush;
      const care = serviceAt(content, "building_care");
      const reach = brush.ground("ui.layer.wear.reach", "accent_turquoise");
      const source = brush.plate("ui.layer.wear.source", "accent_white", tuning.plateHigh);
      const low = brush.plate("ui.layer.wear.low", "reed_green", tuning.plateLow);
      const rising = brush.plate("ui.layer.wear.rising", "accent_saffron", tuning.plateMid, 1);
      const high = brush.plate("ui.layer.wear.high", "accent_madder", tuning.plateHigh, 2);
      const { buildings } = view;
      brush.washRounds(reach, (kind) => givesService(kind, care));
      for (const { slot, kind } of brush.standing) {
        if (kind.patrol !== null && givesService(kind, care)) brush.hang(slot, source);
        else if (buildings.canWear(slot)) brush.hang(slot, buildings.wearMarked(slot) ? high : (buildings.wear[slot] ?? 0) >= tuning.riskRising ? rising : low);
      }
    },
    value({ view }, { slot }) {
      return slot < 0 || !view.buildings.canWear(slot) ? null : { key: "ui.layer.wear.value", params: { percent: view.buildings.wear[slot] ?? 0 } };
    },
  },
  staffing: {
    group: "works", nameKey: "ui.layer.staffing", aboutKey: "ui.layer.staffing.about", offered: always,
    paint(brush) {
      const { view, tuning } = brush;
      const full = brush.plate("ui.layer.staffing.full", "reed_green", tuning.plateLow);
      const some = brush.plate("ui.layer.staffing.some", "accent_saffron", tuning.plateMid, 1);
      const nobody = brush.plate("ui.layer.staffing.nobody", "accent_madder", tuning.plateHigh, 2);
      const { buildings } = view;
      for (const { slot } of brush.standing) {
        const need = buildings.workersNeeded(slot);
        // One that the player switched off lacks nobody.
        if (need === 0 || buildings.switchedOff(slot)) continue;
        const have = buildings.workers(slot);
        brush.hang(slot, have === 0 ? nobody : have < need ? some : full);
      }
    },
    value({ view }, { slot }) {
      const need = slot < 0 ? 0 : view.buildings.workersNeeded(slot);
      return need === 0 ? null : { key: "ui.inspector.building.workers", params: { have: view.buildings.workers(slot), need } };
    },
  },
  silt: {
    group: "ground", nameKey: "ui.layer.silt", aboutKey: "ui.layer.silt.about", offered: always,
    paint(brush) {
      const numbers = [brush.ground("ui.layer.silt.some", "reed_green"), brush.ground("ui.layer.silt.fair", "marsh_olive"), brush.ground("ui.layer.silt.rich", "soil_wet")];
      const { fertility } = brush.view.grid.layers;
      for (let tile = 0; tile < fertility.length; tile++) brush.washTile(tile, numbers[brush.tuning.siltSteps.filter((step) => (fertility[tile] ?? 0) >= step).length - 1] ?? 0);
    },
    value({ view, content }, { tile }) {
      const silt = view.grid.layers.fertility[tile] ?? 0;
      // The same percent as in the panel of a tile.
      return silt === 0 || content.flood.fertilityCap <= 0 ? null : { key: "ui.layer.silt.value", params: { percent: Math.min(100, Math.round((silt * 100) / content.flood.fertilityCap)) } };
    },
  },
  flood: {
    group: "ground", nameKey: "ui.layer.flood", aboutKey: "ui.layer.flood.about", offered: always,
    paint(brush) {
      const { view, flood } = brush;
      const sure = brush.ground("ui.layer.flood.sure", "accent_indigo");
      const now = brush.ground(view.flood.forecastIsForNextYear ? "ui.layer.flood.next" : "ui.layer.flood.now", "river_clear");
      const most = brush.ground("ui.layer.flood.most", "accent_saffron");
      if (!view.flood.active) return;
      brush.washWhere(flood.reachSure(), sure);
      brush.washWhere(flood.reachNow(), now);
      const strongest = view.flood.weights().reduce((last, weight, strength) => (weight > 0 ? strength : last), -1);
      if (strongest >= 0) brush.washWhere(view.flood.reach(strongest), most);
    },
  },
  wanted: {
    group: "ground", nameKey: "ui.layer.wanted", aboutKey: "ui.layer.wanted.about",
    offered: (_content, kinds) => kinds.some((kind) => kind.desirability !== null),
    paint(brush) {
      const { view, tuning } = brush;
      const worst = brush.ground("ui.layer.wanted.worst", "soil_wet");
      const poor = brush.ground("ui.layer.wanted.poor", "rock_umber");
      const some = brush.ground("ui.layer.wanted.some", "reed_green");
      const good = brush.ground("ui.layer.wanted.good", "crop_gold");
      const best = brush.ground("ui.layer.wanted.best", "lime_wash");
      const held = brush.plate("ui.layer.wanted.held", "accent_saffron", tuning.plateMid, 1);
      const [low = 0, mid = 0, high = 0] = tuning.desirabilitySteps;
      const { desirability } = view.grid.layers;
      for (let tile = 0; tile < desirability.length; tile++) {
        const value = desirability[tile] ?? 0;
        if (value !== 0) brush.washTile(tile, value <= low ? worst : value < 0 ? poor : value < mid ? some : value < high ? good : best);
      }
      for (const slot of brush.homes) {
        const house = view.house(slot);
        if ([...(house?.needs ?? []), ...(house?.nextNeeds ?? [])].some((need) => need.need === "need.desirability" && !need.met)) brush.hang(slot, held);
      }
    },
    value({ view }, { slot, tile }) {
      const value = slot >= 0 ? view.buildings.desirability(slot) : (view.grid.layers.desirability[tile] ?? 0);
      return { key: "ui.layer.wanted.value", params: { value: signed(value) } };
    },
  },
};

/** "+8", "0", "−12": the sign is said, with the minus of the typesetter. */
export const signed = (value: number): string => (value > 0 ? `+${String(value)}` : value < 0 ? `\u2212${String(-value)}` : "0");

export const LAYER_NAMES = Object.fromEntries(LAYER_IDS.map((id) => [id, LAYERS[id].nameKey])) as Readonly<Record<LayerId, TextKey>>;
export const groupOf = (id: LayerId): LayerGroup => LAYERS[id].group;

/** The layers this town has something to show for, in the order of the list. */
export function offeredLayers(view: SimView, content: ContentDb): readonly LayerId[] {
  const kinds = content.buildings.filter((kind) => view.mission.allowsBuilding(kind.id));
  return LAYER_IDS.filter((id) => LAYERS[id].offered(content, kinds));
}

/** The layer that answers the question a kind of building raises, or null: a well asks about water, a kiln about the place around it. */
export function layerOfKind(kind: BuildingKindDef, content: ContentDb): LayerId | null {
  const { town } = content;
  if (kind.role === "house") return null;
  if (kind.plot !== null) return "silt";
  if (kind.role === "vendor" || (kind.role === "storage" && kind.storage?.accepts.includes("food") === true)) return "food";
  if (kind.water !== null) return "water";
  if (kind.role === "hall" && town !== null) return "tax";
  if (kind.patrol !== null) {
    const services: readonly (readonly [LayerId, number])[] = [
      ["watch", content.risk.fireService], ["tax", town?.taxService ?? -1],
      ["carriers", serviceAt(content, "clean_water")], ["healing", serviceAt(content, "healing")], ["wear", serviceAt(content, "building_care")],
    ];
    const found = services.find(([, service]) => service >= 0 && service === kind.service);
    if (found !== undefined) return found[0];
  }
  return kind.desirability !== null ? "wanted" : null;
}

export function layerPicture(id: LayerId, source: LayerSource): LayerPicture {
  const { view, content } = source;
  const { width, height } = view.grid;
  const { buildings } = view;
  const tiles = new Uint8Array(width * height);
  const plates: PicturePlate[] = [];
  const steps: LayerStep[] = [];
  const standing: Standing[] = [];
  const homes: number[] = [];
  for (let slot = 0; slot < buildings.slots; slot++) {
    const kind = content.buildings[buildings.kind[slot] ?? -1];
    if (buildings.alive[slot] !== 1 || buildings.ruin[slot] === RUIN_RUBBLE || kind === undefined) continue;
    standing.push({ slot, kind });
    if (kind.role === "house" && (buildings.residents[slot] ?? 0) > 0) homes.push(slot);
  }
  const wash = (rect: Rect | null, step: number): void => {
    if (rect === null) return;
    for (let y = Math.max(0, rect.y); y < Math.min(height, rect.y + rect.h); y++) tiles.fill(step, y * width + Math.max(0, rect.x), y * width + Math.min(width, rect.x + rect.w));
  };
  LAYERS[id].paint({
    ...source, standing, homes, wash,
    ground: (labelKey, slot) => steps.push({ labelKey, colour: hexOf(slot), on: "ground", share: 1 }),
    plate: (labelKey, slot, size, bars = 0) => steps.push({ labelKey, colour: hexOf(slot), on: "building", share: size / 100, bars }),
    washTile(tile, step) {
      tiles[tile] = step;
    },
    washWhere(mask, step) {
      if (mask !== null) for (let tile = 0; tile < tiles.length; tile++) if ((mask[tile] ?? 0) > 0 && tiles[tile] === 0) tiles[tile] = step;
    },
    washRounds(step, wanted) {
      for (const { slot, kind } of standing) {
        if (kind.patrol === null || !wanted(kind)) continue;
        const round = roundOf(view, content, slot);
        if (round === null || round.block === "road" || round.block === "hands") continue;
        for (const rect of round.ground) wash(rect, step);
      }
    },
    hang(slot, number) {
      const step = steps[number - 1];
      if (step === undefined) return;
      plates.push({
        building: buildings.idAt(slot), x: buildings.x[slot] ?? 0, y: buildings.y[slot] ?? 0, w: buildings.w[slot] ?? 1, h: buildings.h[slot] ?? 1,
        colour: step.colour, share: step.share, bars: step.bars ?? 0, step: number,
      });
    },
  });
  return { id, aboutKey: LAYERS[id].aboutKey, steps, tiles, plates };
}

/** What the layer says of what is pressed: its step, and the exact value where there is one. Null when it says nothing there. */
export function layerValue(picture: LayerPicture, source: LayerSource, at: { readonly slot: number; readonly tile: number }): { readonly step: LayerStep | null; readonly value: LayerValue | null } | null {
  const id = at.slot < 0 ? -1 : source.view.buildings.idAt(at.slot);
  const plate = at.slot < 0 ? undefined : picture.plates.find((one) => one.building === id);
  const step = picture.steps[(plate === undefined ? (picture.tiles[at.tile] ?? 0) : plate.step) - 1] ?? null;
  const value = LAYERS[picture.id].value?.(source, at) ?? null;
  // That a well is a well its own panel says already.
  if (value === null && step?.labelKey.endsWith(".source") === true) return null;
  return step === null && value === null ? null : { step, value };
}
