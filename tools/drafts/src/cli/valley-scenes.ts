// `pnpm --filter @rc/drafts valley-scenes --out <folder> [--seed 1]`
// Writes towns of the trial of trade, requests and the share (draft.ts, VALLEY_TRIAL) as `pnpm shot --valley` opens them. A settler
// plays one town by ordinary commands; the caravan rest, the route, the rules and the answers are given here, as a player would.
//
//   val-closed   year 2: rings enough for a route, and no building that receives one
//   val-ready    the same day with a caravan rest: a route may be opened
//   val-here     a caravan stands in the town and has traded
//   val-asked    the day a neighbour asks
//   val-last     the last days of a word that was given, with a part sent
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { SIGN_KINDS } from "@rc/content";
import { createSettler, sceneWriter } from "@rc/settler";
import { createSim } from "@rc/sim-core";
import type { Command } from "@rc/sim-core";
import { VALLEY_TRIAL, readDraft } from "../draft";
import { worldOf } from "../world";

const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { out: { type: "string" }, seed: { type: "string", default: "1" } } });
if (values.out === undefined) throw new Error("--out <folder> is missing");
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const world = worldOf(readDraft(VALLEY_TRIAL));
const { content, map, mission } = world.start;
const { ticksPerDay } = content.calendar;
const sim = createSim(content, map, mission, Number(values.seed));
const { view } = sim;
const settler = createSettler(content, mission, world.plan, Number(values.seed));
const give = (command: Command): string | null => {
  const receipt = sim.enqueue(command);
  return receipt.queued ? (sim.applyCommands().rejected[0]?.reason ?? null) : receipt.reason;
};
const must = (command: Command): void => {
  const refused = give(command);
  if (refused !== null) throw new Error(`${command.kind}: ${refused}`);
};
const play = (what: string, until: () => boolean): void => {
  const end = view.tick + 4 * 240 * ticksPerDay;
  while (!until()) {
    if (view.tick >= end) throw new Error(`not reached in four years: ${what}`);
    if (view.tick % ticksPerDay === 0) settler.decide({ view, give });
    sim.step();
  }
};

const write = sceneWriter(content, out);
/** What the core says in each scene: the walk compares the pages with it. */
const told: Record<string, unknown> = {};
const keep = async (name: string, look?: { x: number; y: number }): Promise<void> => {
  await write(name, { doc: sim.serialize(), population: view.city().population, calendar: view.date() }, look);
  told[name] = { trade: view.mission.trade(), request: view.mission.request(), word: view.mission.word(), share: view.mission.share(), funds: view.funds };
  console.log(`  ${JSON.stringify(view.mission.request())} ${JSON.stringify(view.mission.trade()?.routes.map((route) => [route.partner, route.open, route.here]))}`);
};

play("the second year", () => view.date().yearIndex === 1 && view.date().monthIndex === 6);
must({ kind: "devGrantFunds", amount: 2000 });
await keep("val-closed");

/** A caravan rest at the first place beside a road that takes one, from the middle of the town outwards. */
const placeRest = (): { x: number; y: number } => {
  const { road } = view.grid.layers;
  const at = (tile: number): { x: number; y: number } => ({ x: tile % map.width, y: Math.floor(tile / map.width) });
  const roads = Array.from(road).flatMap((kind, tile) => (kind === 0 ? [] : [at(tile)]));
  for (const { x, y } of roads) {
    for (const [dx, dy] of [[-3, 0], [1, 0], [0, -3], [0, 1], [-3, -2], [1, -2], [-2, -3], [-2, 1]] as const) {
      if (give({ kind: "placeBuilding", building: "caravan_rest", x: x + dx, y: y + dy }) === null) return { x: x + dx, y: y + dy };
    }
  }
  throw new Error("no place for a caravan rest");
};
const rest = placeRest();
play("hands at the rest", () => view.mission.trade()?.routes[0]?.post === "works");
await keep("val-ready", rest);

must({ kind: "openRoute", partner: "karsh_heights" });
must({ kind: "setTradePolicy", good: "barley", policy: "export", units: 60 });
must({ kind: "setTradePolicy", good: "dates", policy: "import", units: 40 });
play("a caravan that has traded", () => {
  const route = view.mission.trade()?.routes[0];
  return route?.here === true && route.buys.some((row) => row.used > 0) && route.sells.some((row) => row.used > 0);
});
await keep("val-here", rest);

play("a request", () => view.mission.request() !== null);
await keep("val-asked");
must({ kind: "answerRequest", take: true });
must({ kind: "sendRequest", units: 15 });
play("its last days", () => (view.mission.request()?.daysLeft ?? 0) === 25 && view.tick % ticksPerDay === ticksPerDay - 1);
await keep("val-last");
writeFileSync(resolve(out, "valley-facts.json"), JSON.stringify({ towns: told, signs: SIGN_KINDS }, null, 1));
