// Who is seen at the harvest: plays a town with the settler and looks at every plot on every day of
// the month in which the picture shows its crop being cut (`@rc/render-babylon/figure-count`).
// The people counted are the ones the map draws, after everybody's limits.
import { harvestersSeen, type CrewSeen } from "@rc/render-babylon/figure-count";
import { runSettler } from "./run";
import type { World } from "./world";

/** One plot in one harvest. A day counts with the hands the plot has at its end. */
export interface PlotHarvestRow {
  readonly year: number;
  readonly at: readonly [number, number];
  readonly size: readonly [number, number];
  readonly handsNeeded: number;
  /** Days of the ripe month on which the crop stood and the plot had hands, those of them on which its crew was seen on it, and on which somebody reaped. */
  readonly crewDays: number;
  readonly seenDays: number;
  readonly reapDays: number;
  /** The same for days without hands: nobody should be seen. */
  readonly emptyDays: number;
  readonly seenOnEmptyDays: number;
  /** The most who were seen at one time, on any day. */
  readonly most: number;
  /** Days on which the plot's hands were other than the day before. */
  readonly changes: number;
}

export interface HarvestWatch {
  readonly rows: readonly PlotHarvestRow[];
  readonly peakFigures: number;
  readonly population: number;
}

/** Looks at the picture taken in a day. */
const LOOKS = 5;

export function watchHarvest(world: World, seed: number, years: number): HarvestWatch {
  const { content } = world.start;
  const { calendar } = content;
  const rows = new Map<string, { -readonly [K in keyof PlotHarvestRow]: PlotHarvestRow[K] } & { last: number }>();
  let look: ReturnType<typeof harvestersSeen> | null = null;
  const { report, sim } = runSettler(world, seed, {
    years,
    onDay: (view) => {
      const { buildings } = view;
      // The day that has just ended.
      const day = Math.floor((view.tick - 1) / calendar.ticksPerDay);
      const month = Math.floor(day / calendar.daysPerMonth) % calendar.months.length;
      const year = Math.floor(day / (calendar.daysPerMonth * calendar.months.length)) + 1;
      look ??= harvestersSeen(view, content);
      let seen: Map<number, CrewSeen> | null = null;
      for (let slot = 0; slot < buildings.slots; slot++) {
        const plot = buildings.alive[slot] === 1 ? (content.buildings[buildings.kind[slot] ?? -1]?.plot ?? null) : null;
        if (plot === null || month !== plot.harvestMonth - 1) continue;
        const forecast = view.plot(slot);
        if (forecast?.state !== 1) continue;
        if (seen === null) {
          seen = new Map();
          for (let i = 1; i <= LOOKS; i++) {
            const at = look((day + i / (LOOKS + 1)) * calendar.ticksPerDay);
            for (const [id, people] of at) {
              const before = seen.get(id);
              seen.set(id, { reaping: Math.max(before?.reaping ?? 0, people.reaping), all: Math.max(before?.all ?? 0, people.all) });
            }
          }
        }
        const id = buildings.idAt(slot);
        const key = `${String(year)}/${String(id)}`;
        let row = rows.get(key);
        if (row === undefined) {
          row = {
            year, at: [buildings.x[slot] ?? 0, buildings.y[slot] ?? 0], size: [buildings.w[slot] ?? 0, buildings.h[slot] ?? 0], handsNeeded: forecast.handsNeeded,
            crewDays: 0, seenDays: 0, reapDays: 0, emptyDays: 0, seenOnEmptyDays: 0, most: 0, changes: 0, last: -1,
          };
          rows.set(key, row);
        }
        const { reaping, all: people } = seen.get(id) ?? { reaping: 0, all: 0 };
        const hands = buildings.workers(slot);
        if (row.last >= 0 && row.last !== hands) row.changes++;
        row.last = hands;
        if (hands > 0) row.crewDays++;
        else row.emptyDays++;
        if (people > 0 && hands > 0) row.seenDays++;
        if (reaping > 0 && hands > 0) row.reapDays++;
        if (people > 0 && hands === 0) row.seenOnEmptyDays++;
        row.most = Math.max(row.most, people);
      }
    },
  });
  const without = ({ year, at, size, handsNeeded, crewDays, seenDays, reapDays, emptyDays, seenOnEmptyDays, most, changes }: PlotHarvestRow): PlotHarvestRow =>
    ({ year, at, size, handsNeeded, crewDays, seenDays, reapDays, emptyDays, seenOnEmptyDays, most, changes });
  return { rows: [...rows.values()].map(without), peakFigures: report.peakFigures.all, population: sim.view.city().population };
}
