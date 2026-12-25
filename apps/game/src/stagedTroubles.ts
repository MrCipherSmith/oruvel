// Dev page only (`?debug=1&game=1`, `pnpm shot --fire`): shows the game view troubles that the simulation did
// not bring about, so that a picture of a burning street does not need three years of play. The
// view is handed a read-only view of the real city in which a few columns are replaced; the
// city itself is never touched, and its state hash proves it. A staged fire keeps the rules'
// calendar: it burns `risk.fire.burnDays` day changes and is rubble on the last, or is put out.

import type { ContentDb } from "@rc/content";
import { RUIN_RUBBLE, type SimView } from "@rc/sim-core";

/** What a house is made to show; what is left out stays as it is. */
export interface StagedHome {
  readonly residents?: number;
  readonly tier?: number;
  readonly fed?: boolean;
  readonly watered?: boolean;
}

export interface StagedTroubles {
  /** The city as the game view sees it. */
  readonly view: SimView;
  /** Sets fire to the building on a tile, from the one on another tile if that is given. */
  ignite(x: number, y: number, from?: { readonly x: number; readonly y: number }): void;
  putOut(x: number, y: number): void;
  home(x: number, y: number, home: StagedHome): void;
  /** Fills a store or stall to a share of what it holds, 0 to 1, and lets it be at work. */
  stock(x: number, y: number, share: number): void;
  /** Sends the hands of a building home. */
  idle(x: number, y: number): void;
  /** The people of a house give it up. */
  abandon(x: number, y: number): void;
  /** After every step: the events that the staged troubles add to it. */
  step(): { readonly kind: string }[];
}

type Column = "burnDays" | "ruin" | "residents" | "arriving" | "tier" | "fireRisk";
const COLUMNS: readonly Column[] = ["burnDays", "ruin", "residents", "arriving", "tier", "fireRisk"];

export function createStagedTroubles(real: SimView, content: ContentDb): StagedTroubles {
  const { ticksPerDay } = content.calendar;
  const food = content.goods.findIndex((good) => good.category === "food");
  /** By building id. */
  const fires = new Map<number, number>();
  const ruins = new Set<number>();
  const homes = new Map<number, StagedHome>();
  const stocks = new Map<number, number>();
  const idle = new Set<number>();
  const pending: { readonly kind: string }[] = [];
  const at = (x: number, y: number): number => real.grid.layers.occupant[y * real.grid.width + x] ?? -1;
  let lastDay = Math.floor(Math.max(0, real.tick - 1) / ticksPerDay);

  const put = (column: Column, id: number): number | undefined => {
    if (column === "burnDays") return fires.get(id);
    if (column === "ruin") return ruins.has(id) ? RUIN_RUBBLE : undefined;
    if (ruins.has(id) && column !== "fireRisk") return 0;
    const home = homes.get(id);
    if (home === undefined) return column === "fireRisk" && (fires.has(id) || homes.size > 0) ? 0 : undefined;
    return column === "residents" ? home.residents : column === "tier" ? home.tier : 0;
  };
  const copies = {} as Record<Column, Int32Array>;
  const columnOf = (column: Column): Int32Array => {
    const from = real.buildings[column];
    let copy = copies[column];
    if (copy === undefined || copy.length !== from.length) copy = copies[column] = new Int32Array(from.length);
    for (let slot = 0; slot < real.buildings.slots; slot++) copy[slot] = put(column, real.buildings.idAt(slot)) ?? from[slot] ?? 0;
    return copy;
  };
  let columns = {} as Record<Column, Int32Array>;
  const refresh = (): void => {
    columns = Object.fromEntries(COLUMNS.map((column) => [column, columnOf(column)])) as Record<Column, Int32Array>;
  };
  refresh();

  const buildings = Object.create(real.buildings, {
    ...Object.fromEntries(COLUMNS.map((column) => [column, { get: () => columns[column] }])),
    report: { value: (slot: number) => (stocks.has(real.buildings.idAt(slot)) ? null : columns.ruin[slot] === RUIN_RUBBLE ? "report.fire.rubble" : (columns.burnDays[slot] ?? 0) > 0 ? "report.fire.burning" : real.buildings.report(slot)) },
    stockTotal: {
      value: (slot: number) => {
        const share = stocks.get(real.buildings.idAt(slot));
        const kind = content.buildings[real.buildings.kind[slot] ?? -1];
        return share === undefined ? real.buildings.stockTotal(slot) : Math.round(share * (kind?.storage?.capacity ?? kind?.vendor?.stockRoom ?? 0));
      },
    },
    efficiency: { value: (slot: number) => (idle.has(real.buildings.idAt(slot)) ? 0 : stocks.has(real.buildings.idAt(slot)) ? 100 : real.buildings.efficiency(slot)) },
    fireMarked: { value: (slot: number) => (columns.fireRisk[slot] ?? 0) >= content.risk.markerAt },
  }) as SimView["buildings"];
  const view = Object.create(real, {
    buildings: { value: buildings },
    house: {
      value: (slot: number) => {
        const house = real.house(slot);
        const home = homes.get(real.buildings.idAt(slot));
        if (house === null || home === undefined) return house;
        return {
          ...house, residents: home.residents ?? house.residents, tier: home.tier ?? house.tier,
          larder: home.fed === undefined ? house.larder : home.fed ? [{ good: food, monthsTenths: 20 }] : [],
          waterLevel: home.watered === undefined ? house.waterLevel : home.watered ? 1 : 0,
        };
      },
    },
  }) as SimView;

  return {
    view,
    ignite(x, y, from) {
      const id = at(x, y);
      if (id < 0) return;
      fires.set(id, content.risk.fireBurnDays);
      pending.push({ kind: "fireStarted", id, x, y, spreadFrom: from === undefined ? -1 : at(from.x, from.y) } as { kind: string });
      refresh();
    },
    putOut(x, y) {
      const id = at(x, y);
      if (!fires.delete(id)) return;
      pending.push({ kind: "fireOut", id, by: -1 } as { kind: string });
      refresh();
    },
    home(x, y, home) {
      const id = at(x, y);
      if (id < 0) return;
      homes.set(id, home);
      pending.push({ kind: "buildingStaged", id } as { kind: string });
      refresh();
    },
    stock(x, y, share) {
      const id = at(x, y);
      stocks.set(id, share);
      pending.push({ kind: "buildingStaged", id } as { kind: string });
    },
    idle(x, y) {
      const id = at(x, y);
      idle.add(id);
      pending.push({ kind: "buildingStaged", id } as { kind: string });
    },
    abandon(x, y) {
      const id = at(x, y);
      if (id < 0) return;
      homes.set(id, { ...homes.get(id), residents: 0, tier: 0 });
      pending.push({ kind: "houseAbandoned", id } as { kind: string });
      refresh();
    },
    step() {
      const day = Math.floor(Math.max(0, real.tick - 1) / ticksPerDay);
      if (day !== lastDay) {
        lastDay = day;
        for (const [id, left] of [...fires]) {
          if (left > 1) {
            fires.set(id, left - 1);
            continue;
          }
          fires.delete(id);
          ruins.add(id);
          pending.push({ kind: "buildingBurnt", id, previous: id } as { kind: string });
        }
      }
      refresh();
      return pending.splice(0);
    },
  };
}
