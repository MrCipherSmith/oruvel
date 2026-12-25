// `pnpm shot --caravan-figures`: the visiting drover and his pack donkeys in a street of the game, without the
// rules that would send them: the dev entry walks a stand-in (`setCaravan`). Writes to `shots-out/`:
//
//   caravan-figures-street-<zoom>.png   the file on its way and standing by the granary, from four sides, at the
//                               default zoom step (near enough to play at) and at the next to closest one
//   caravan-figures-turn.png            twelve moments of the turn about: he comes back past his donkeys, they turn and follow
//   caravan-figures-corner.png          six moments of a corner
//   caravan-figures-yard.png            the donkey left in a granary's yard, the building with each of its four headings
//   caravan-figures-phone-<n>.png       a phone's window (402 x 874) at the default zoom step and one step nearer, as played
//   caravan-figures.mp4                 the whole visit at 1x (with ffmpeg on the machine; `--no-clip` leaves it out)
//
// It prints what the file costs in triangles, draw calls and time to place it, against the same frame without it.

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { openPage, SCREENSHOT_TIMEOUT_MS, type BrowserPage } from "./browser.js";
import { GAME_SHOT_TOWN, straightPath } from "./gameTown.js";
import { SHOTS_OUT_DIR } from "./paths.js";

const WIDTH = 1280;
const HEIGHT = 800;
const PHONE = { width: 402, height: 874 } as const;
type Tile = readonly [number, number];

/** Tiles along straight pieces of road, corner to corner. */
function over(...corners: readonly Tile[]): Tile[] {
  const tiles: Tile[] = [];
  corners.forEach(([x, y], i) => {
    const [fromX, fromY] = corners[i - 1] ?? [x, y];
    const path = straightPath(fromX, fromY, x, y);
    for (let k = i === 0 ? 0 : 2; k < path.length; k += 2) tiles.push([path[k] ?? 0, path[k + 1] ?? 0]);
  });
  return tiles;
}

// Down the ring road to the granary of the pictures' town, a while in front of it, and back the way they came.
const IN = over([57, 30], [57, 36], [63, 36], [63, 41], [59, 41]);
const STAY = 4;
const VISIT: readonly Tile[] = [...IN, ...Array.from({ length: STAY }, (): Tile => [59, 41]), ...over([60, 41], [63, 41], [63, 36], [58, 36])];
const ARRIVED = IN.length - 1;
/** Four granaries on open ground, in a valley of their own, one with each heading, and the road before each: x, y of the building, its heading, the road's ends. */
const YARDS: readonly { readonly x: number; readonly y: number; readonly turn: number; readonly road: readonly [number, number, number, number]; readonly middle: Tile }[] = [
  { x: 66, y: 43, turn: 0, road: [65, 46, 68, 46], middle: [66.5, 44.5] },
  { x: 71, y: 43, turn: 1, road: [70, 42, 70, 45], middle: [72, 43.5] },
  { x: 58, y: 38, turn: 2, road: [57, 37, 60, 37], middle: [58.5, 39] },
  { x: 66, y: 49, turn: 3, road: [69, 48, 69, 51], middle: [67, 49.5] },
];

async function call<T>(page: BrowserPage, expression: string): Promise<T> {
  return (await page.evaluate(`JSON.parse(JSON.stringify(${expression} ?? null))`)) as T;
}

async function settle(page: BrowserPage, frames = 3): Promise<void> {
  const frame = await call<number>(page, "window.__devGame.stats().frame");
  await page.waitForFunction(`window.__devGame.stats().frame >= ${String(frame + frames)} || window.__devGame.error`, undefined, { timeout: 120_000 });
}

async function look(page: BrowserPage, x: number, y: number, zoomStep: number, headingDeg = 315): Promise<void> {
  await page.evaluate(`window.__devGame.setCamera(${JSON.stringify({ x, y, zoomStep, headingDeg })})`);
  await settle(page, 6);
}

async function caravan(page: BrowserPage, at: number | null, yards: readonly Tile[] = []): Promise<void> {
  await page.evaluate(`window.__devGame.setCaravan(${JSON.stringify(at === null ? null : { way: VISIT, at, yards })})`);
  await settle(page);
}

interface Cell { readonly caption: string; readonly image: string; readonly width: number }

/** A piece of the picture of `width` x `height` about a tile. */
async function cut(page: BrowserPage, x: number, y: number, width: number, height: number): Promise<string> {
  const at = await call<{ x: number; y: number }>(page, `window.__devGame.tileToClient(${String(x)}, ${String(y)})`);
  const clip = { x: Math.max(0, Math.min(WIDTH - width, at.x - width / 2)), y: Math.max(0, Math.min(HEIGHT - height, at.y - height / 2)), width, height };
  return `data:image/png;base64,${Buffer.from(await page.screenshot({ clip, timeout: SCREENSHOT_TIMEOUT_MS })).toString("base64")}`;
}

function put(name: string, bytes: Uint8Array): void {
  const file = resolve(SHOTS_OUT_DIR, name);
  writeFileSync(file, bytes);
  console.log(file);
}

/** Sheets are laid out in a page of their own, so that the game's page stays. */
type Sheet = (name: string, title: string, rows: readonly { readonly label: string; readonly cells: readonly Cell[] }[]) => void;

async function build(page: BrowserPage, orders: readonly object[], problems: string[]): Promise<void> {
  const refused = await call<unknown[]>(page, `(() => { const g = window.__devGame; ${JSON.stringify(orders)}.forEach((command) => g.enqueue(command)); return g.apply(); })()`);
  for (const one of refused) problems.push(`refused: ${JSON.stringify(one)}`);
}

async function town(page: BrowserPage, problems: string[]): Promise<void> {
  await build(page, GAME_SHOT_TOWN, problems);
  // Until a good many people are out, so that the drover is seen among them.
  await page.evaluate("(() => { const g = window.__devGame; for (let i = 0; i < 90; i++) { g.step(100); if (i % 10 === 0) g.render(1); } })()");
}

async function pictures(page: BrowserPage, problems: string[], sheet: Sheet): Promise<void> {
  await town(page, problems);
  for (const [name, step, width, height] of [["default", 2, 330, 250], ["near", 4, 620, 470]] as const) {
    const rows = [];
    for (const [label, at, x, y] of [["on their way", 8.6, 59.2, 36.5], ["by the granary", ARRIVED + 2, 60.4, 41.2]] as const) {
      const cells: Cell[] = [];
      for (const heading of [315, 45, 135, 225]) {
        await caravan(page, at);
        await look(page, x, y, step, heading);
        cells.push({ caption: `seen towards ${String(heading)}°`, image: await cut(page, x, y, width, height), width });
      }
      rows.push({ label, cells });
    }
    sheet(`caravan-figures-street-${name}`, `The caravan in the street, ${name} zoom`, rows);
  }
  const moments = async (from: number, to: number, count: number, x: number, y: number): Promise<Cell[]> => {
    const cells: Cell[] = [];
    await look(page, x, y, 4);
    for (let i = 0; i < count; i++) {
      const at = from + ((to - from) * i) / (count - 1);
      await caravan(page, at);
      cells.push({ caption: `${at.toFixed(1)} tiles`, image: await cut(page, x, y, 420, 330), width: 420 });
    }
    return cells;
  };
  const turn = await moments(ARRIVED + STAY - 0.2, ARRIVED + STAY + 5.3, 12, 61, 41);
  sheet("caravan-figures-turn", "Turning about", [0, 1, 2].map((row) => ({ label: `${String(row + 1)}`, cells: turn.slice(row * 4, row * 4 + 4) })));
  const corner = await moments(ARRIVED - 5.4, ARRIVED - 1.4, 6, 62.5, 40.2);
  sheet("caravan-figures-corner", "Round a corner", [0, 1].map((row) => ({ label: `${String(row + 1)}`, cells: corner.slice(row * 3, row * 3 + 3) })));
}

async function yardPictures(page: BrowserPage, problems: string[], sheet: Sheet): Promise<void> {
  await build(page, YARDS.flatMap(({ x, y, turn, road }) => [
    { kind: "placeRoad", road: "road_dirt", path: straightPath(...road) }, { kind: "placeBuilding", building: "granary", x, y, turn },
  ]), problems);
  const yards = YARDS.map(({ x, y }): Tile => [x, y]);
  const rows = [];
  for (const [step, width, height] of [[2, 260, 230], [4, 420, 400]] as const) {
    for (const heading of [315, 135]) {
      const cells: Cell[] = [];
      for (const { turn: front, middle } of YARDS) {
        await caravan(page, 1, yards);
        await look(page, middle[0], middle[1], step, heading);
        cells.push({ caption: `front to the ${["south", "west", "north", "east"][front] ?? ""}`, image: await cut(page, middle[0], middle[1], width, height), width });
      }
      rows.push({ label: `step ${String(step)}, towards ${String(heading)}°`, cells });
    }
  }
  sheet("caravan-figures-yard", "The donkey a caravan has left in a granary's yard", rows);
}

async function phone(page: BrowserPage, problems: string[]): Promise<void> {
  await town(page, problems);
  let n = 1;
  for (const [step, at, x, y] of [[2, 8.6, 59.5, 37.5], [2, ARRIVED + 2, 60, 40.5], [3, ARRIVED + 2, 60.3, 40.6]] as const) {
    await caravan(page, at, [[58, 38]]);
    await look(page, x, y, step);
    put(`caravan-figures-phone-${String(n++)}.png`, await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }));
  }
}

async function cost(page: BrowserPage, problems: string[]): Promise<void> {
  await town(page, problems);
  interface Sums { readonly triangles: number; readonly drawCalls: number; readonly peopleMs: number }
  for (const [name, step] of [["farthest", 0], ["default", 2], ["closest", 5]] as const) {
    await look(page, 60, 40, step);
    const sums: Sums[] = [];
    for (const at of [null, ARRIVED + 2]) {
      await caravan(page, at, [[58, 38]]);
      sums.push(await call<Sums>(page, `(() => {
        const g = window.__devGame;
        const sums = { triangles: 0, drawCalls: 0, peopleMs: 0 };
        for (let i = -20; i < 80; i++) {
          g.render(((i + 20) % 10) / 10);
          const s = g.stats();
          if (i >= 0) for (const key of Object.keys(sums)) sums[key] += s[key] / 80;
        }
        return sums;
      })()`));
    }
    const [without, having] = sums;
    if (without === undefined || having === undefined) continue;
    console.log(`  ${name}: ${having.triangles.toFixed(0)} triangles, ${having.drawCalls.toFixed(0)} draw calls; the caravan and a yard donkey are ${(having.triangles - without.triangles).toFixed(0)} triangles, ${(having.drawCalls - without.drawCalls).toFixed(1)} calls, ${(having.peopleMs - without.peopleMs).toFixed(3)} ms with the rehearsal of the stand-in`);
    if (having.triangles > 600_000 || having.drawCalls > 200) problems.push(`${name}: over the budget of a frame`);
  }
}

/** The whole visit: every frame is worked out, not filmed, so the pace is right however slow the machine is. */
async function film(page: BrowserPage, problems: string[]): Promise<void> {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
  } catch {
    console.log("  no ffmpeg on this machine: no film");
    return;
  }
  await town(page, problems);
  await look(page, 60.5, 38.8, 3);
  const folder = mkdtempSync(join(tmpdir(), "caravan-"));
  const fps = 25;
  try {
    const count = (VISIT.length - 1) * fps;
    for (let from = 0; from < count; from += fps * 4) {
      const frames = await call<string[]>(page, `(() => {
        const g = window.__devGame;
        const canvas = document.querySelector("canvas");
        const out = [];
        for (let i = ${String(from)}; i < ${String(Math.min(count, from + fps * 4))}; i++) {
          const time = (i * 10) / ${String(fps)};
          if (i > 0 && Math.floor(time) > Math.floor(((i - 1) * 10) / ${String(fps)})) g.step(1);
          g.setCaravan({ way: ${JSON.stringify(VISIT)}, at: i / ${String(fps)}, yards: i > ${String((ARRIVED + 2) * fps)} ? [[58, 38]] : [] });
          g.render(time - Math.floor(time));
          out.push(canvas.toDataURL("image/jpeg", 0.92).slice(23));
        }
        return out;
      })()`);
      frames.forEach((frame, i) => {
        writeFileSync(join(folder, `${String(from + i).padStart(4, "0")}.jpg`), Buffer.from(frame, "base64"));
      });
    }
    const file = resolve(SHOTS_OUT_DIR, "caravan-figures.mp4");
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(fps), "-i", join(folder, "%04d.jpg"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", file]);
    console.log(file);
  } finally {
    rmSync(folder, { recursive: true });
  }
}

/** The sheet as a document: the browser lays it out and one picture is made of it. */
const sheetMarkup = (title: string, rows: readonly { readonly label: string; readonly cells: readonly Cell[] }[]): string => `<!doctype html><meta charset="utf-8"><style>
  body { margin: 0; padding: 18px 22px; background: #f4efe2; color: #2c241d; font: 14px/1.35 system-ui, sans-serif; width: max-content; }
  h1 { font-size: 19px; margin: 0 0 10px; } .row { display: flex; gap: 10px; margin-bottom: 12px; } .label { width: 110px; font-weight: 600; align-self: center; }
  figure { margin: 0; } figcaption { font-size: 12px; color: #5a4c3e; text-align: center; } img { display: block; border: 1px solid #cdbf9f; }
</style><h1>${title}</h1>${rows.map(({ label, cells }) => `<div class="row"><div class="label">${label}</div>${cells.map((cell) => `<figure><img src="${cell.image}" width="${String(cell.width)}"><figcaption>${cell.caption}</figcaption></figure>`).join("")}</div>`).join("")}`;

export async function runCaravanFigureShots(args: ReadonlyMap<string, string>): Promise<boolean> {
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const problems: string[] = [];
  let rebuild = !args.has("no-build");
  const run = async (what: (page: BrowserPage) => Promise<void>, size: { readonly width: number; readonly height: number }, deviceScaleFactor: number, dpr: string): Promise<void> => {
    const session = await openPage(
      {
        url: args.get("url") ?? null, rebuild, width: size.width, height: size.height,
        query: `debug=1&game=1&seed=10&speed=0&time=12&size=${String(size.width)}x${String(size.height)}&dpr=${dpr}&overlay=0&sw=0`,
        gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null, readyTimeoutMs: 120_000, deviceScaleFactor,
      },
      "__devGame",
      "The game view",
    );
    rebuild = false;
    try {
      await session.page.evaluate("window.__devGame.setGhost(null)");
      await what(session.page);
      const error = await call<string | null>(session.page, "window.__devGame.error");
      if (error !== null) problems.push(`page error: ${error}`);
      const end = await call<Record<string, number>>(session.page, "window.__devGame.stats()");
      if ((end["hashChecks"] ?? 0) === 0 || end["hashFailures"] !== 0) problems.push("the view changed simulation state, or the hash check did not run");
      if (session.consoleErrors.length > 0) problems.push(`console errors: ${session.consoleErrors.join(" | ")}`);
    } catch (error) {
      problems.push(error instanceof Error ? error.message : String(error));
    } finally {
      await session.close();
    }
  };
  const only = args.get("only");
  const wanted = (part: string): boolean => only === undefined || only.split(",").includes(part);
  const large = { width: WIDTH, height: HEIGHT };
  for (const [part, make] of [["pictures", pictures], ["yard", yardPictures]] as const) {
    if (!wanted(part)) continue;
    await run(async (page) => {
      const sheets: (readonly [string, string])[] = [];
      await make(page, problems, (name, title, rows) => sheets.push([name, sheetMarkup(title, rows)]));
      const end = await call<Record<string, number>>(page, "window.__devGame.stats()");
      for (const [name, markup] of sheets) {
        await page.setContent(markup, { waitUntil: "load" });
        put(`${name}.png`, await page.screenshot({ fullPage: true, timeout: SCREENSHOT_TIMEOUT_MS }));
      }
      // The game's page is gone under the sheets: what `run` asks of it at the end is answered from before.
      await page.evaluate(`window.__devGame = { error: null, stats: () => (${JSON.stringify(end)}) }`);
    }, large, 1.5, "1.5");
  }
  if (wanted("phone")) await run((page) => phone(page, problems), PHONE, 2, "2");
  if (wanted("cost")) await run((page) => cost(page, problems), large, 1, "1");
  if (wanted("clip") && !args.has("no-clip")) await run((page) => film(page, problems), large, 1, "1");
  for (const problem of problems) console.error(`problem: ${problem}`);
  return problems.length === 0;
}
