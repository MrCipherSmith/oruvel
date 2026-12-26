// What a building's panel says more in a town that pays its own way (mission 2; D_m2_panels):
// what a workshop turns into what and how far it is, what a store holds in pictures, the one
// reason why it stands idle with the place where that is mended, and whether the steward
// switched it off. In a town without town rules nothing here is asked, and the panels stay
// as they are.

import type { BuildingKindDef, ContentDb, MissionSpec, TextKey } from "@rc/content";
import type { ProducerStock, SimView } from "@rc/sim-core";
import type { GoodRoomSample, MakingSample, ReasonLine, StoreSample, SwitchSample } from "@rc/ui";

import { craftWords, supplyWords } from "../refbook/craftFacts";
import type { GoodPicture } from "./cityReadings";

export interface TownBuildings {
  making(slot: number, kind: BuildingKindDef): MakingSample | undefined;
  store(slot: number, kind: BuildingKindDef): StoreSample | undefined;
  /** What it uses up beside the inputs of a recipe: the tools of a quarry, the cords of a school. */
  using(slot: number): GoodRoomSample | undefined;
  /** What is left in the ground it works in, where that runs out. */
  ground(slot: number): ReasonLine | undefined;
  switchOf(slot: number): SwitchSample | undefined;
  /** Why it stands idle, where this town knows more than the building's own report; null leaves the report as it is. */
  reason(slot: number, kind: BuildingKindDef, report: ReasonLine | null): ReasonLine | null;
}

export function createTownBuildings(view: SimView, content: ContentDb, mission: MissionSpec | null, picture: GoodPicture): TownBuildings {
  const { buildings } = view;
  const kindAt = (slot: number): BuildingKindDef | undefined => content.buildings[buildings.kind[slot] ?? -1];
  const goodKey = (good: number): TextKey => content.goods[good]?.nameKey ?? "";
  const pictureOf = (good: number): string | null => picture(content.goods[good]?.id ?? "");
  const roomOf = (stock: ProducerStock): GoodRoomSample => ({ goodKey: goodKey(stock.good), picture: pictureOf(stock.good), units: stock.units, room: stock.room });
  const allowed = (index: number): boolean => mission === null || mission.allowedBuildings.includes(index);

  return {
    making(slot, kind) {
      const now = kind.producer === null || kind.producer === undefined ? null : buildings.producer(slot);
      if (now === null) return undefined;
      const recipe = kind.producer?.recipes[now.recipe];
      return { inputs: now.inputs.map(roomOf), output: roomOf(now.output), percent: now.progressPercent, batch: recipe?.output.units ?? 0, days: recipe?.cycleDays ?? 0 };
    },
    using(slot) {
      const now = buildings.supplies(slot);
      return now === null ? undefined : roomOf(now);
    },
    ground(slot) {
      const now = buildings.producer(slot);
      if (now === null || now.ground === null) return undefined;
      const { left, yearly, low, growsBack } = now.ground;
      const about = { good: { key: goodKey(now.output.good) }, units: left };
      if (growsBack) return { key: "town.ground.grows", params: about };
      return low ? { key: "town.ground.low", params: about } : { key: "town.ground.left", params: { ...about, years: { key: "town.ground.years", count: Math.floor(left / Math.max(1, yearly)) } } };
    },
    store(slot, kind) {
      const room = kind.storage?.capacity ?? kind.vendor?.stockRoom;
      if (room === undefined) return undefined;
      return {
        goods: content.goods.flatMap((good, index) => (buildings.stock(slot, index) > 0 ? [{ goodKey: good.nameKey, picture: pictureOf(index), units: buildings.stock(slot, index) }] : [])),
        units: buildings.stockTotal(slot), room,
      };
    },
    switchOf(slot) {
      const off = buildings.switchedOff(slot);
      const sector = kindAt(slot)?.sector ?? -1;
      return sector < 0 || !view.labour().open ? undefined : { off };
    },
    reason(slot, kind, report) {
      const off = buildings.switchedOff(slot);
      if (off === "sector") return { key: "town.idle.sectorOff", params: { sector: { key: content.labour.sectors[kind.sector]?.nameKey ?? "" } }, showMe: { page: "hands" } };
      if (off === "building") return { key: "town.idle.off" };
      const craft = craftWords(view, content, slot, allowed);
      if (craft !== null) {
        return { key: `town.idle.${craft.why}`, params: { good: { key: craft.good }, help: craft.help }, ...(craft.building < 0 ? {} : { showMe: { select: { kind: "building", id: craft.building } } }) };
      }
      const supply = report?.key === "report.upkeep.missing" || report?.key === "report.service.withoutGoods" ? supplyWords(view, content, slot, allowed) : null;
      if (supply !== null) {
        return {
          key: report?.key === "report.upkeep.missing" ? "town.hills.slowly" : "town.hills.plainly", params: { good: { key: supply.good }, percent: kind.producer?.upkeep?.withoutPercent ?? 0, help: supply.help },
          ...(supply.building < 0 ? {} : { showMe: { select: { kind: "building", id: supply.building } } }),
        };
      }
      if (report !== null) {
        // Hands are shared out on a page of their own: that is where a want of them is mended.
        return report.showMe === undefined && (report.key === "report.noWorkers" || report.key === "report.idle") ? { ...report, showMe: { page: "hands" } } : report;
      }
      return null;
    },
  };
}
