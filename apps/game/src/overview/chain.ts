// The way of one good on the map (D_stores_and_overview; PRD FR-STOR-05): a plate over every
// building that has a part in it, as the layers hang theirs. Who has which part is read where the
// stores' page of the town's sheet reads it (loop/goodChain.ts), so the two count alike.
//
// The parts are told apart by the size of the plate as well as by its colour; the dark bars of
// the layers mean trouble here too, and only who waits in vain has them.

import type { MissionSpec } from "@rc/content";
import { slotAt, slotIndex, type SlotName } from "@rc/asset-kit";
import type { LayerStep } from "@rc/ui";

import { CHAIN_ROLES, chainRole, highestTier, type ChainRole } from "../loop/goodChain";
import type { LayerSource, LayerValue, PicturePlate } from "./layers";

export interface ChainPicture {
  readonly good: number;
  /** The parts that somebody has, in the order of the way, each with the ids of its buildings. */
  readonly parts: readonly { readonly role: ChainRole; readonly step: LayerStep; readonly buildings: readonly number[] }[];
  readonly steps: readonly LayerStep[];
  readonly plates: readonly PicturePlate[];
}

const COLOURS: Readonly<Record<ChainRole, SlotName>> = { makes: "terracotta", stores: "accent_white", sells: "accent_turquoise", uses: "reed_green", waits: "accent_saffron" };

export function chainPicture({ view, content, tuning }: Pick<LayerSource, "view" | "content" | "tuning">, mission: Pick<MissionSpec, "maxHousingTier"> | null, good: number): ChainPicture {
  const { buildings } = view;
  const highest = highestTier(content, mission);
  const sizes: Readonly<Record<ChainRole, number>> = { makes: tuning.plateHigh, stores: tuning.plateHigh, sells: tuning.plateMid, uses: tuning.plateLow, waits: tuning.plateMid };
  const found = new Map<ChainRole, number[]>();
  for (let slot = 0; slot < buildings.slots; slot++) {
    const role = chainRole(view, content, good, slot, highest);
    if (role === null) continue;
    const list = found.get(role);
    if (list === undefined) found.set(role, [slot]);
    else list.push(slot);
  }
  const parts = CHAIN_ROLES.filter((role) => found.has(role)).map((role) => ({
    role, slots: found.get(role) ?? [],
    step: { labelKey: `ui.chain.${role}`, colour: slotAt(slotIndex(COLOURS[role])).hex.toLowerCase(), on: "building", share: sizes[role] / 100, bars: role === "waits" ? 2 : 0 } satisfies LayerStep,
  }));
  return {
    good, steps: parts.map((part) => part.step), parts: parts.map(({ role, step, slots }) => ({ role, step, buildings: slots.map((slot) => buildings.idAt(slot)) })),
    plates: parts.flatMap(({ slots, step }, i) => slots.map((slot) => ({
      building: buildings.idAt(slot), x: buildings.x[slot] ?? 0, y: buildings.y[slot] ?? 0, w: buildings.w[slot] ?? 1, h: buildings.h[slot] ?? 1,
      colour: step.colour, share: step.share, bars: step.bars, step: i + 1,
    }))),
  };
}

/** What a building of the way holds of the good, for its panel; null where it holds none. */
export function chainValue({ view, content }: Pick<LayerSource, "view" | "content">, good: number, slot: number): LayerValue | null {
  const house = view.house(slot);
  if (house !== null) {
    const tenths = house.larder.find((held) => held.good === good)?.monthsTenths ?? 0;
    return tenths === 0 ? null : { key: "ui.chain.larder", params: { months: Math.floor(tenths / 10) } };
  }
  const units = view.buildings.stock(slot, good);
  return units === 0 ? null : { key: "ui.chain.holds", params: { units, good: { key: content.goods[good]?.nameKey ?? "" } } };
}
