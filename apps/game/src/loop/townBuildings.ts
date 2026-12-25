// What a building's panel says more in a town that pays its own way (mission 2; D_m2_panels):
// what a workshop turns into what and how far it is, what a store holds in pictures, the one
// reason why it stands idle with the place where that is mended, and whether the steward
// switched it off. In a town without town rules nothing here is asked, and the panels stay
// as they are.

import type { BuildingKindDef, ContentDb, MissionSpec, TextKey } from "@rc/content";
import { RUIN_RUBBLE, type ProducerStock, type SimView } from "@rc/sim-core";
import type { GoodRoomSample, MakingSample, ReasonLine, ShowMeTarget, StoreSample, SwitchSample } from "@rc/ui";

import type { GoodPicture } from "./cityReadings";

export interface TownBuildings {
  making(slot: number, kind: BuildingKindDef): MakingSample | undefined;
  store(slot: number, kind: BuildingKindDef): StoreSample | undefined;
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
  const show = (slot: number): { showMe: ShowMeTarget } => ({ showMe: { select: { kind: "building", id: buildings.idAt(slot) } } });
  /** The buildings that pass, those at work first; -1 when there is none. */
  const pick = (test: (kind: BuildingKindDef, slot: number) => boolean): number => {
    let found = -1;
    for (let slot = 0; slot < buildings.slots; slot++) {
      const kind = kindAt(slot);
      if (kind === undefined || buildings.alive[slot] !== 1 || buildings.ruin[slot] === RUIN_RUBBLE || !test(kind, slot)) continue;
      if (buildings.efficiency(slot) === 0) return slot;
      if (found < 0) found = slot;
    }
    return found;
  };
  const makes = (kind: BuildingKindDef, good: number): boolean => kind.producer?.recipes.some((recipe) => recipe.output.good === good) === true;
  const takes = (kind: BuildingKindDef, good: number): boolean => kind.storage?.accepts.includes(content.goods[good]?.category ?? "food") === true;

  /** The good that is missing, and who gives it: a building to look at, or one to build. */
  const noInput = (good: number): ReasonLine => {
    const params = { good: { key: goodKey(good) } };
    const source = pick((kind) => makes(kind, good));
    if (source >= 0) return { key: "town.idle.noInput", params: { ...params, building: { key: kindAt(source)?.nameKey ?? "" } }, ...show(source) };
    const index = content.buildings.findIndex((kind, at) => allowed(at) && makes(kind, good));
    return index < 0 ? { key: "town.idle.noInput.none", params } : { key: "town.idle.noInput.build", params: { ...params, building: { key: content.buildings[index]?.nameKey ?? "" } } };
  };
  /** Where what it made should go: a store at fault, or one to build. */
  const outputFull = (good: number): ReasonLine => {
    const params = { good: { key: goodKey(good) } };
    const store = pick((kind) => takes(kind, good));
    if (store >= 0) return { key: "town.idle.full", params: { ...params, building: { key: kindAt(store)?.nameKey ?? "" } }, ...show(store) };
    const index = content.buildings.findIndex((kind, at) => allowed(at) && takes(kind, good));
    return { key: "town.idle.full.build", params: { ...params, building: { key: content.buildings[index]?.nameKey ?? "" } } };
  };

  return {
    making(slot, kind) {
      const now = kind.producer === null || kind.producer === undefined ? null : buildings.producer(slot);
      if (now === null) return undefined;
      const recipe = kind.producer?.recipes[now.recipe];
      return { inputs: now.inputs.map(roomOf), output: roomOf(now.output), percent: now.progressPercent, batch: recipe?.output.units ?? 0, days: recipe?.cycleDays ?? 0 };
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
      if (report !== null) {
        // Hands are shared out on a page of their own: that is where a want of them is mended.
        return report.showMe === undefined && (report.key === "report.noWorkers" || report.key === "report.idle") ? { ...report, showMe: { page: "hands" } } : report;
      }
      const now = kind.producer === null || kind.producer === undefined ? null : buildings.producer(slot);
      if (now?.idle === "noInput") return noInput(now.inputs.find((input) => input.units === 0)?.good ?? now.inputs[0]?.good ?? -1);
      if (now?.idle === "outputFull") return outputFull(now.output.good);
      return null;
    },
  };
}
