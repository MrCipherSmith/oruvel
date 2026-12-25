// The second half of `pnpm shot --play`: fire and victory. Playing up to them would take the
// browser an hour, so `@rc/settler scenes` plays the same core in Node by ordinary commands
// and writes two saves. They are put where the game keeps its autosaves, and the page is
// opened as a returning player opens it. From there on everything is mouse and keyboard.
//
//   play-fire.png      a burning house, a warning sign and rubble, side by side
//   play-fire-risk.png, play-burning.png, play-ruin.png
//                      the drawers of the three
//   play-victory.png   the card after the last goal is met
//   play-governing.png the town goes on after "stay and govern"
//   streets-*.png      the people in the streets of that town (streets.ts)

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import type { BrowserPage } from "./browser.js";
import { REPO_ROOT, SHOTS_OUT_DIR } from "./paths.js";
import { shootStreets } from "./streets.js";

interface Point { readonly x: number; readonly y: number }

export interface SceneFacts {
  readonly paused: boolean;
  readonly continued: boolean;
  readonly funds: number;
  readonly fire: { readonly burning: number; readonly marked: number; readonly rubble: number };
  readonly missionStatus: string;
  readonly lastRefusal: string | null;
  readonly hashFailures: number;
}

/** What the played session lends: its page, its gestures and its list of problems. */
export interface SceneTools {
  readonly page: BrowserPage;
  readonly problems: string[];
  facts(): Promise<SceneFacts>;
  click(tile: Point): Promise<void>;
  shoot(name: string): Promise<void>;
  settle(): Promise<void>;
  waitFor(what: string, done: (now: SceneFacts) => boolean, longestMs: number): Promise<boolean>;
}

export interface SceneCamera { readonly centreX: number; readonly centreY: number; readonly zoomStep: number; readonly heading: number }

export interface Scene {
  readonly tiles: Readonly<Record<string, Point>>;
  readonly envelope: { readonly missionId: string; readonly ui: Record<string, unknown> };
  readonly payload: string;
}

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** Plays the scenes in Node and writes their saves; answers the folder they are in. */
export function writeScenes(only?: "voice-year" | "signs"): string {
  const folder = resolve(SHOTS_OUT_DIR, "scenes");
  execFileSync("pnpm", ["--filter", "@rc/settler", "scenes", "--out", folder, ...(only === undefined ? [] : ["--only", only])], { cwd: REPO_ROOT, stdio: ["ignore", 2, 2] });
  return folder;
}

/** Leaves the game and puts a scene's save in place of all autosaves; `ui` is laid over what the save keeps for the interface. */
export async function putScene(page: BrowserPage, game: URL, folder: string, name: string, ui: Readonly<Record<string, unknown>> = {}): Promise<Scene> {
  const scene = JSON.parse(readFileSync(resolve(folder, `${name}.json`), "utf8")) as Scene;
  Object.assign(scene.envelope.ui, ui);
  // A picture of the same site: no game runs there that could save over the scene.
  await page.goto(new URL("./icons/icon-192.png", game).href, { waitUntil: "load", timeout: 60_000 });
  await page.evaluate(`new Promise((done, failed) => {
    const { envelope, payload } = ${JSON.stringify(scene)};
    const bytes = Uint8Array.from(atob(payload), (letter) => letter.charCodeAt(0));
    const opening = indexedDB.open("rc", 1);
    opening.onerror = () => failed(opening.error);
    opening.onsuccess = () => {
      const change = opening.result.transaction(["saves", "meta"], "readwrite");
      change.objectStore("saves").clear();
      change.objectStore("meta").clear();
      change.objectStore("saves").put({ ...envelope, payload: bytes.buffer }, envelope.missionId + "/auto/1");
      change.oncomplete = () => { opening.result.close(); done(true); };
      change.onabort = () => failed(change.error);
    };
  })`);
  return scene;
}

/** Puts a scene's save in place (`putScene`) and opens the game again, with another camera if one is given. */
export async function openScene(page: BrowserPage, game: URL, folder: string, name: string, camera?: SceneCamera): Promise<Scene> {
  const scene = await putScene(page, game, folder, name, camera === undefined ? {} : { camera });
  await page.goto(game.href, { waitUntil: "load", timeout: 60_000 });
  await page.waitForFunction("window.__game && (window.__game.ready || window.__game.error)", undefined, { timeout: 120_000 });
  return scene;
}

export async function shootScenes(tools: SceneTools): Promise<void> {
  const { page, problems, facts } = tools;
  const folder = writeScenes();
  const game = new URL((await page.evaluate("window.location.href")) as string);
  game.searchParams.delete("new");
  game.searchParams.delete("lang");

  const open = async (name: string): Promise<Scene> => {
    const scene = await openScene(page, game, folder, name);
    if (!(await facts()).continued) throw new Error(`the scene "${name}" was not loaded`);
    return scene;
  };
  const drawer = async (part: string): Promise<string> =>
    (await page.evaluate(`document.querySelector('[data-testid="inspector"] ${part}')?.textContent ?? ""`)) as string;
  /** Opens the drawer of the building on a tile and checks that a part of it is there. */
  const inspect = async (tile: Point | undefined, part: string, name: string): Promise<void> => {
    if (tile === undefined) throw new Error(`the scene has no tile for ${name}`);
    // Not the corner itself: a click a little inside the footprint is surely on the building.
    await tools.click({ x: tile.x + 0.5, y: tile.y + 0.5 });
    await sleep(700);
    const text = await drawer(part);
    if (text === "") problems.push(`${name}: the drawer does not show ${part}`);
    else console.log(`  ${name}: "${text}"`);
    await tools.shoot(name);
  };

  // ---- Fire ----
  const { tiles } = await open("fire");
  await page.keyboard.press("Space");
  await tools.waitFor("the pause", (now) => now.paused, 10_000);
  await tools.settle();
  const before = await facts();
  console.log(`fire scene: ${JSON.stringify(before.fire)}`);
  if (before.fire.burning === 0 || before.fire.marked === 0 || before.fire.rubble === 0) problems.push("the fire scene lacks a fire, a mark or rubble");
  await tools.shoot("play-fire");
  await inspect(tiles["marked"], '[data-testid="inspector-fire-mark"]', "play-fire-risk");
  await inspect(tiles["burning"], '[data-reason="report.fire.burning"]', "play-burning");
  await inspect(tiles["rubble"], '[data-value="rebuild-cost"]', "play-ruin");
  await page.locator('[data-testid="inspector-action-rebuild"]').click({ timeout: 30_000 });
  if (await tools.waitFor("the rebuilding", (now) => now.fire.rubble === before.fire.rubble - 1, 10_000)) {
    console.log(`  rebuilt for ${String(before.funds - (await facts()).funds)} rings`);
  }
  if ((await facts()).lastRefusal !== null) problems.push("the rebuilding was refused");
  if ((await facts()).hashFailures !== 0) problems.push("the view changed simulation state in the fire scene");

  // ---- Victory ----
  await open("victory");
  const card = '[data-testid="victory-card"]';
  await tools.waitFor("the victory", (now) => now.missionStatus === "won", 120_000);
  for (let i = 0; i < 50 && (await page.locator(card).count()) === 0; i++) await sleep(100);
  if ((await page.locator(card).count()) === 0) problems.push("no victory card was shown");
  if (!(await facts()).paused) problems.push("the town does not stand still under the victory card");
  if ((await page.locator('[data-testid="victory-move-on"]:enabled').count()) !== 1) problems.push("moving on to mission 2 is not offered after the victory");
  await page.keyboard.press("Escape");
  await sleep(500);
  if ((await page.locator(card).count()) !== 1) problems.push("Escape closed the victory card without a choice");
  await tools.shoot("play-victory");
  await page.locator('[data-testid="victory-stay"]').click({ timeout: 30_000 });
  await tools.waitFor("the town to go on", (now) => now.missionStatus === "governing" && !now.paused, 10_000);
  await sleep(700);
  if ((await page.locator(card).count()) !== 0) problems.push("the victory card stayed after the choice");
  await tools.shoot("play-governing");

  // ---- The streets of the same town ----
  problems.push(...(await shootStreets(page, game, folder)));
}
