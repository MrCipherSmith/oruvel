// The turn of mission 6, played on today's core: the river is closed for the four months of the Swell and Mudfoot.
//   cd tools/drafts && npx tsx missions/m06_copper_hills/turn.ts --year 9 [--seeds 1,2,3] [--ready]
// The scripted settler plays the town; this script stands between the two. While the river is closed the exchange yards
// are switched off and the visit of Firstwater, which stands in for the boats, sells nothing. With --ready the store
// is filled at the visits of Ear and Thresh before, as a player would who has read the letter.
// It prints the same months of the same town with an open river beside it.
import { parseArgs } from "node:util";
import { createSettler, countFood, runSettler } from "@rc/settler";
import type { Settler, SettlerPort } from "@rc/settler";
import { quoteDeal } from "@rc/sim-core";
import type { Command, SimView } from "@rc/sim-core";
import { readDraft } from "../../src/draft";
import { worldOf } from "../../src/world";

const YARDS = ["lentil_landing", "flax_landing", "sesame_landing", "blue_stone_landing"];
const CLOSED = ["firstwater", "brim", "ebb", "mudfoot"];
const STORING = ["ear", "sickle", "thresh"];

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: { year: { type: "string", default: "9" }, seeds: { type: "string", default: "1,2,3" }, ready: { type: "boolean", default: false } },
});
const world = worldOf(readDraft("m06_copper_hills"));
const { content, mission } = world.start;
const closing = Number(values.year);
const months = content.calendar.months.map((month) => month.id);

const monthOf = (view: SimView): string => months[view.date().monthIndex] ?? "";
/** Counted as the game shows it: the town is founded in year 1. */
const yearOf = (view: SimView): number => view.date().yearIndex + 1;
/** The Swell opens the calendar year, so the four closed months lie in one year; the store is filled in the year before. */
const isClosed = (view: SimView): boolean => yearOf(view) === closing && CLOSED.includes(monthOf(view));
const isStoring = (view: SimView): boolean => yearOf(view) === closing - 1 && STORING.includes(monthOf(view));

function steward(seed: number, closes: boolean, ready: boolean): Settler {
  const inner = createSettler(content, mission, world.plan, seed);
  return {
    plan: inner.plan,
    log: inner.log,
    refusals: inner.refusals,
    get site() { return inner.site; },
    decide(port: SettlerPort): void {
      const { view } = port;
      const shut = closes && isClosed(view);
      const b = view.buildings;
      for (let i = 0; closes && i < b.slots; i++) {
        const id = content.buildings[b.kind[i] as number]?.id ?? "";
        if (b.alive[i] === 1 && YARDS.includes(id)) port.give({ kind: "switchBuilding", x: b.x[i] as number, y: b.y[i] as number, on: !shut });
      }
      const offer = ready && isStoring(view) ? view.mission.visitors()?.offer : undefined;
      if (offer) {
        const row = offer.buys.findIndex((ware) => ware.ware === "good");
        const most = quoteDeal(offer, [], []).buys[row]?.most ?? 0;
        if (most > 0) port.give({ kind: "tradeWithVisitors", sell: [], buy: [{ ware: "good", units: most }] });
      }
      inner.decide({ view, give: (command: Command) => (shut && command.kind === "tradeWithVisitors" ? "the river is closed" : port.give(command)) });
    },
  };
}

interface Row { readonly month: string; people: number; food: number; rings: number; tier4: number }
function months12(seed: number, closes: boolean): { rows: Row[]; won: number | null } {
  const rows: Row[] = [];
  let last = "";
  const { report } = runSettler(world, seed, {
    years: closing + 2,
    by: steward(seed, closes, closes && values.ready),
    onDay: (view) => {
      const year = yearOf(view);
      const month = monthOf(view);
      if (year < closing - 1 || year > closing + 1 || month === last) return;
      last = month;
      let tier4 = 0;
      const b = view.buildings;
      for (let i = 0; i < b.slots; i++) if (b.alive[i] === 1 && content.buildings[b.kind[i] as number]?.role === "house" && (b.tier[i] as number) >= 3) tier4++;
      rows.push({ month: `${String(year)} ${month}`, people: view.city().population, food: countFood(content, view).stored, rings: view.funds, tier4 });
    },
  });
  return { rows, won: report.wonDay };
}

for (const seed of values.seeds.split(",").map(Number)) {
  const open = months12(seed, false);
  const shut = months12(seed, true);
  const text = (row: Row | undefined): string => (row === undefined ? "-" : `${String(row.people)} / ${String(row.food)} / ${String(row.rings)} / ${String(row.tier4)}`);
  console.log(`\nseed ${String(seed)}, the river closes in year ${String(closing)}${values.ready ? ", store filled before" : ""}: people / food in store / rings / houses of tier 4 or better`);
  console.table(shut.rows.map((row, i) => ({ month: row.month, open: text(open.rows[i]), closed: text(row) })));
  console.log(`won on day ${String(open.won)} with an open river, ${String(shut.won)} with a closed one`);
}
