// What the town shows about itself (`pnpm shot --signs`): the dev town of `gameTown.ts` with a
// few buildings more, stepped through the simulation until each state is there.
//
//   signs-new.png, signs-new-near.png        a new town: marked-out lots, buildings nobody works in, one without a road
//   signs-lots.png, signs-lots-near.png      an empty, an awaited and a lived-in lot at once
//   signs-work.png, signs-work-near.png      the same buildings at work
//   signs-dry.png                            somebody of a house without water, named under the pointer's tile
//   signs-terraces.png, signs-terraces-near.png  a plot on two levels in hand, the terraces outlined
//   signs-mark.png                           the ring around a place a message points at
//
// Then the signs over buildings in the game itself, with a mouse and with a finger (signLabels.ts).
//
// It checks what a picture cannot: that the states are really there, that nobody of a dry house
// carries water home, and that the state hash was left alone.

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { openPage, type BrowserPage, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { GAME_SHOT_SEED, GAME_SHOT_TOWN, type TownCommand } from "./gameTown.js";
import { SHOTS_OUT_DIR } from "./paths.js";
import { shootSignLabels } from "./signLabels.js";

const WIDTH = 1280;
const HEIGHT = 800;
const lot = (x: number, y: number): TownCommand => ({ kind: "placeBuilding", building: "house_lot", x, y });
/** No well reaches these two. */
const DRY_LOTS = [lot(61, 34), lot(61, 39)] as const;
const EXTRA: readonly TownCommand[] = [
  ...DRY_LOTS, lot(58, 32),
  // Far from every road.
  { kind: "placeBuilding", building: "watch_post", x: 62, y: 31 },
];
const LOTS = [...GAME_SHOT_TOWN, ...EXTRA].filter((command) => command.building === "house_lot").map(({ x = 0, y = 0 }) => ({ x, y }));
const TOWN_VIEW = { x: 58, y: 36.5, headingDeg: 315 } as const;
const DEFAULT_STEP = 2;

interface Building { readonly residents: number; readonly arriving: number; readonly waterLevel: number; readonly report: string | null; readonly stock: number; readonly id: number }

export async function runSignShots(args: ReadonlyMap<string, string>): Promise<boolean> {
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const session = await openPage(
    {
      url: args.get("url") ?? null, rebuild: !args.has("no-build"), width: WIDTH, height: HEIGHT,
      query: `debug=1&game=1&seed=${String(GAME_SHOT_SEED)}&speed=0&size=${String(WIDTH)}x${String(HEIGHT)}&dpr=1&overlay=0&sw=0`,
      gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null, readyTimeoutMs: 120_000,
    },
    "__devGame",
    "Game page",
  );
  const page: BrowserPage = session.page;
  const problems: string[] = [];
  const ask = async <T>(script: string): Promise<T> => (await page.evaluate(`(() => { const g = window.__devGame; ${script} })()`)) as T;
  const shoot = async (name: string, zoomStep = DEFAULT_STEP, at: { readonly x: number; readonly y: number } = TOWN_VIEW): Promise<void> => {
    const frame = await ask<number>(`g.setCamera(${JSON.stringify({ headingDeg: 315, ...at, zoomStep })}); g.render(); return g.stats().frame;`);
    await page.waitForFunction(`window.__devGame.stats().frame >= ${String(frame + 3)} || window.__devGame.error`, undefined, { timeout: 60_000 });
    const file = resolve(SHOTS_OUT_DIR, `${name}.png`);
    writeFileSync(file, await page.locator("#view").screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }));
    const facts = await ask<Record<string, number>>("const s = g.stats(); return { tick: g.state().tick, working: s.workingSigns, idle: s.idleSigns, townspeople: s.townspeople };");
    console.log(`${file}\n  ${JSON.stringify(facts)}`);
  };
  const lots = (): Promise<Building[]> => ask<Building[]>(`return ${JSON.stringify(LOTS)}.map(({ x, y }) => g.building(x, y));`);
  try {
    const rejected = await ask<{ reason: string; x: number; y: number }[]>(`${JSON.stringify([...GAME_SHOT_TOWN, ...EXTRA])}.forEach((command) => g.enqueue(command)); return g.apply();`);
    for (const refusal of rejected) problems.push(`refused: ${refusal.reason} at ${String(refusal.x)},${String(refusal.y)}`);

    await ask("g.step(80);");
    if ((await lots()).some((house) => house.residents > 0)) problems.push("somebody lives there from the start");
    if ((await ask<number>("return g.stats().idleSigns;")) < 4) problems.push("the buildings of an empty town do not show that nobody works there");
    if ((await ask<number>("return g.stats().workingSigns;")) !== 0) problems.push("something is at work in a town without people");
    await shoot("signs-new");
    await shoot("signs-new-near", DEFAULT_STEP + 1);

    // Day by day until all three states of a lot stand side by side.
    let found = false;
    for (let day = 0; day < 400 && !found; day++) {
      await ask("g.step(10);");
      const now = await lots();
      found = now.some((h) => h.residents === 0 && h.arriving === 0) && now.some((h) => h.residents === 0 && h.arriving > 0) && now.some((h) => h.residents > 0);
    }
    if (!found) problems.push("never an empty, an awaited and a lived-in lot at once");
    await shoot("signs-lots");
    await shoot("signs-lots-near", DEFAULT_STEP + 1);

    const works = "[[53, 37], [56, 37], [58, 35], [58, 38]]";
    let atWork = false;
    for (let day = 0; day < 1500 && !atWork; day++) {
      await ask("g.step(40);");
      atWork = await ask<boolean>(`return ${works}.every(([x, y]) => g.building(x, y).report === null) && g.building(58, 38).stock > 0 && g.building(56, 37).stock > 0;`);
    }
    if (!atWork) problems.push(`not every building came to work: ${JSON.stringify(await ask(`return ${works}.map(([x, y]) => g.building(x, y));`))}`);
    await ask("g.step(40);"); // stock is looked at once a day
    await shoot("signs-work");
    await shoot("signs-work-near", DEFAULT_STEP + 1);

    // ---- People of the houses without water. ----
    const dry = (await ask<(Building | null)[]>(`return ${JSON.stringify(DRY_LOTS)}.map(({ x, y }) => g.building(x, y));`)).filter((house) => house !== null);
    if (dry.some((house) => house.waterLevel > 0)) problems.push("the dry houses have water");
    if (dry.every((house) => house.residents === 0)) problems.push("nobody lives in the dry houses");
    const seen = await ask<{ doings: Record<string, number>; at: { x: number; y: number; doing: string } | null }>(`
      const dry = ${JSON.stringify(dry.map((house) => house.id))}; const doings = {}; let at = null;
      g.setCamera({ x: 60, y: 37, zoomStep: 3, headingDeg: 315 });
      for (let i = 0; i < 160; i++) {
        g.step(6); g.render(1);
        for (let y = 20; y < ${String(HEIGHT - 20)}; y += 8) for (let x = 20; x < ${String(WIDTH - 20)}; x += 8) {
          const hit = g.personAt(x, y);
          if (!hit || hit.kind !== "resident" || !dry.includes(hit.house)) continue;
          doings[hit.doing] = (doings[hit.doing] ?? 0) + 1;
          if (hit.doing === "waitWater") { at = { x, y, doing: hit.doing }; }
        }
        if (at && i > 60) break;
        if (i <= 60) at = null;
      }
      return { doings, at };`);
    console.log(`  people of the dry houses: ${JSON.stringify(seen)}`);
    if ((seen.doings["fromWell"] ?? 0) + (seen.doings["toWell"] ?? 0) > 0) problems.push("somebody of a dry house goes to a well");
    if (seen.at === null) problems.push("nobody of a dry house stands with an empty jar");
    await shoot("signs-dry", DEFAULT_STEP + 1, { x: 60, y: 37 });

    // ---- A plot over a step of the bank. ----
    const reason = await ask<string | null>("g.setLevelLines(true); return g.setPlot('flood_plot', 40, 38, 43, 40) ;");
    console.log(`  the plot in hand: ${String(reason)}`);
    if (reason !== "reject.building.uneven") problems.push(`the plot over a step was answered with ${String(reason)}`);
    await shoot("signs-terraces", DEFAULT_STEP, { x: 43, y: 38 });
    await shoot("signs-terraces-near", DEFAULT_STEP + 1, { x: 43, y: 38 });
    await ask("g.setPlot(null); g.setLevelLines(false); g.markPlace({ x: 58, y: 38, w: 2, h: 3 });");
    await shoot("signs-mark");
    if (!(await ask<boolean>("return g.stats().markShown;"))) problems.push("the ring was gone at once");

    const stats = await ask<Record<string, number>>("return g.stats();");
    console.log(`  state hash checks ${String(stats["hashChecks"])}, failed ${String(stats["hashFailures"])}`);
    if (stats["hashFailures"] !== 0) problems.push("the view changed the state");
    if (session.consoleErrors.length > 0) problems.push(`page errors: ${session.consoleErrors.join(" | ")}`);
  } finally {
    await session.close();
  }
  problems.push(...(await shootSignLabels(args)));
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "sign checks: PASS" : "sign checks: FAIL");
  return problems.length === 0;
}
