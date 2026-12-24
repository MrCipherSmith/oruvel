// The map's layers (D_desktop_controls; PRD FR-OVER-02, 03, 05, 07): what each one shows, from
// facts the simulation's view already gives. Nothing is worked out here that a rule decides:
// which ground a well serves, how high a fire risk is, how far a walker goes and where a flood
// comes are the core's own answers.
//
//   water   the ground a well may be dug on, the ground the wells serve; homes with and without
//   food    the ground the vendors' rounds serve; what the larders hold; stalls and granaries
//   fire    the ground the wardens' rounds serve; the fire risk of every building; watch posts
//   silt    what the river left in the ground, in three steps
//   flood   the ground under water every year, this time (from the Reading on: the coming
//           year's forecast), and only at the city's strongest flood
//
// A layer is a step for every tile and a plate for every building it speaks of. The steps go
// from light to dark or from small to large with what they mean, so that none is told by its
// hue alone; the legend is made from the same list as the picture, so it cannot say otherwise.

import { slotAt, slotIndex, type SlotName } from "@rc/asset-kit";
import type { ContentDb, OverviewDef, TextKey } from "@rc/content";
import { RUIN_RUBBLE, type SimView } from "@rc/sim-core";
import type { LayerPlate } from "@rc/render-babylon";
import type { LayerStep } from "@rc/ui";

import type { FloodOutlook } from "../guide/floodOutlook";
import { roundOf } from "../refbook/watchFacts";

export type LayerId = "water" | "food" | "fire" | "silt" | "flood";

/** The layers in the order of their buttons and of their keys. */
export const LAYER_IDS: readonly LayerId[] = ["water", "food", "fire", "silt", "flood"];

export const LAYER_NAMES: Readonly<Record<LayerId, TextKey>> = {
  water: "ui.layer.water", food: "ui.layer.food", fire: "ui.layer.fire", silt: "ui.layer.silt", flood: "ui.layer.flood",
};

const ABOUT: Readonly<Record<LayerId, TextKey>> = {
  water: "ui.layer.water.about", food: "ui.layer.food.about", fire: "ui.layer.fire.about", silt: "ui.layer.silt.about", flood: "ui.layer.flood.about",
};

export interface LayerPicture {
  readonly id: LayerId;
  readonly aboutKey: TextKey;
  readonly steps: readonly LayerStep[];
  /** One entry per tile: 0, or the number of its step in `steps`, counted from 1. */
  readonly tiles: Uint8Array;
  readonly plates: readonly LayerPlate[];
}

const hexOf = (name: SlotName): string => slotAt(slotIndex(name)).hex.toLowerCase();

export interface LayerSource {
  readonly view: SimView;
  readonly content: ContentDb;
  readonly flood: Pick<FloodOutlook, "reachSure" | "reachNow">;
  readonly tuning: OverviewDef;
}

interface Rect { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export function layerPicture(id: LayerId, { view, content, flood, tuning }: LayerSource): LayerPicture {
  const { width, height } = view.grid;
  const { buildings } = view;
  const tiles = new Uint8Array(width * height);
  const plates: LayerPlate[] = [];
  const steps: LayerStep[] = [];
  /** Adds a step to the legend and gives its number. */
  const ground = (labelKey: TextKey, slot: SlotName): number => steps.push({ labelKey, colour: hexOf(slot), on: "ground", share: 1 });
  const plate = (labelKey: TextKey, slot: SlotName, percent: number): LayerStep => {
    const step: LayerStep = { labelKey, colour: hexOf(slot), on: "building", share: percent / 100 };
    steps.push(step);
    return step;
  };
  const wash = (rect: Rect | null, step: number): void => {
    if (rect === null) return;
    for (let y = Math.max(0, rect.y); y < Math.min(height, rect.y + rect.h); y++) tiles.fill(step, y * width + Math.max(0, rect.x), y * width + Math.min(width, rect.x + rect.w));
  };
  const washWhere = (mask: ArrayLike<number> | null, step: number): void => {
    if (mask !== null) for (let tile = 0; tile < tiles.length; tile++) if ((mask[tile] ?? 0) > 0 && tiles[tile] === 0) tiles[tile] = step;
  };
  const hang = (slot: number, step: LayerStep): void => {
    plates.push({
      building: buildings.idAt(slot), x: buildings.x[slot] ?? 0, y: buildings.y[slot] ?? 0, w: buildings.w[slot] ?? 1, h: buildings.h[slot] ?? 1, colour: step.colour, share: step.share,
    });
  };
  /** The buildings that stand (rubble does nothing and lacks nothing), with their kinds. */
  const standing = content.buildings.length === 0 ? [] : Array.from({ length: buildings.slots }, (_, slot) => ({ slot, kind: content.buildings[buildings.kind[slot] ?? -1] }))
    .flatMap(({ slot, kind }) => (buildings.alive[slot] === 1 && buildings.ruin[slot] !== RUIN_RUBBLE && kind !== undefined ? [{ slot, kind }] : []));
  const { plateLow, plateMid, plateHigh } = tuning;
  /** The ground of every round of this kind that somebody walks now. */
  const washRounds = (step: number, wanted: (kind: (typeof standing)[number]["kind"]) => boolean): void => {
    for (const { slot, kind } of standing) {
      if (kind.patrol === null || !wanted(kind)) continue;
      const round = roundOf(view, content, slot);
      if (round === null || round.block === "road" || round.block === "hands") continue;
      for (const rect of round.ground) wash(rect, step);
    }
  };

  switch (id) {
    case "water": {
      const can = ground("ui.layer.water.can", "river_clear");
      const reach = ground("ui.layer.water.reach", "accent_indigo");
      const source = plate("ui.layer.water.source", "accent_white", plateHigh);
      const has = plate("ui.layer.water.has", "accent_turquoise", plateLow);
      const none = plate("ui.layer.water.none", "accent_madder", plateHigh);
      washWhere(view.groundwater(), can);
      for (const { slot, kind } of standing) {
        if (kind.water !== null && kind.water !== undefined) {
          wash(buildings.reach(slot), reach);
          hang(slot, source);
        }
        const house = kind.role === "house" ? view.house(slot) : null;
        // A lot nobody lives on needs nothing yet: the ground under it says whether a well reaches it.
        if (house !== null && house.residents > 0) hang(slot, house.waterLevel > 0 ? has : none);
      }
      break;
    }
    case "food": {
      const reach = ground("ui.layer.food.reach", "accent_turquoise");
      const source = plate("ui.layer.food.source", "accent_white", plateHigh);
      const enough = plate("ui.layer.food.has", "reed_green", plateLow);
      const short = plate("ui.layer.food.short", "accent_saffron", plateMid);
      const none = plate("ui.layer.food.none", "accent_madder", plateHigh);
      washRounds(reach, (kind) => kind.role === "vendor");
      for (const { slot, kind } of standing) {
        if (kind.role === "vendor" || kind.role === "storage") hang(slot, source);
        const house = kind.role === "house" ? view.house(slot) : null;
        // A lot nobody lives on needs nothing yet.
        if (house === null || house.residents === 0) continue;
        let months = 0;
        for (const held of house.larder) if (content.goods[held.good]?.category === "food") months += held.monthsTenths;
        hang(slot, months === 0 ? none : months < tuning.foodMonthsTenths ? short : enough);
      }
      break;
    }
    case "fire": {
      const reach = ground("ui.layer.fire.reach", "accent_turquoise");
      const source = plate("ui.layer.fire.source", "accent_white", plateHigh);
      const low = plate("ui.layer.fire.low", "reed_green", plateLow);
      const rising = plate("ui.layer.fire.rising", "accent_saffron", plateMid);
      const high = plate("ui.layer.fire.high", "accent_madder", plateHigh);
      const { fireService } = content.risk;
      washRounds(reach, (kind) => kind.service === fireService);
      for (const { slot, kind } of standing) {
        if (kind.patrol !== null && kind.service === fireService) {
          hang(slot, source);
          continue;
        }
        if (kind.fireRisePerMonth <= 0) continue;
        const burns = (buildings.burnDays[slot] ?? 0) > 0;
        hang(slot, burns || buildings.fireMarked(slot) ? high : (buildings.fireRisk[slot] ?? 0) >= tuning.riskRising ? rising : low);
      }
      break;
    }
    case "silt": {
      const numbers = [ground("ui.layer.silt.some", "reed_green"), ground("ui.layer.silt.fair", "marsh_olive"), ground("ui.layer.silt.rich", "soil_wet")];
      const { fertility } = view.grid.layers;
      for (let tile = 0; tile < tiles.length; tile++) {
        const silt = fertility[tile] ?? 0;
        for (let i = numbers.length - 1; i >= 0; i--) {
          if (silt < (tuning.siltSteps[i] ?? 256)) continue;
          tiles[tile] = numbers[i] ?? 0;
          break;
        }
      }
      break;
    }
    case "flood": {
      const sure = ground("ui.layer.flood.sure", "accent_indigo");
      const now = ground(view.flood.forecastIsForNextYear ? "ui.layer.flood.next" : "ui.layer.flood.now", "river_clear");
      const most = ground("ui.layer.flood.most", "accent_saffron");
      if (!view.flood.active) break;
      washWhere(flood.reachSure(), sure);
      washWhere(flood.reachNow(), now);
      const weights = view.flood.weights();
      let strongest = -1;
      weights.forEach((weight, strength) => {
        if (weight > 0) strongest = strength;
      });
      if (strongest >= 0) washWhere(view.flood.reach(strongest), most);
      break;
    }
  }
  return { id, aboutKey: ABOUT[id], steps, tiles, plates };
}
