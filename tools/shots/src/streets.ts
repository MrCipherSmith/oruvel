// The people in the streets (the last part of `pnpm shot --play`, or alone with
// `pnpm shot --streets`): the settler's own town of about 250 residents, a few seconds before
// its victory, opened from its save at fixed places and stopped at once.
//
//   streets-far.png, streets-wide.png, streets-default.png, streets-near.png,
//   streets-near2.png, streets-close.png
//                      the same street at the six zoom steps, from the farthest to the closest
//   streets-name.png   a townsperson named under the pointer
//   streets-follow.png the view following that person
//   streets-fire.png   the small town of the fire scene: people who keep away from it
//
// It checks what a picture cannot: that townspeople are there and within the figure budget, that
// an adult has the wanted height on the screen, that nobody moves in a pause, that a
// click on a townsperson opens the house, and that the view left the state hash alone. It prints what a frame costs with the townspeople and without them.

import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { ZOOM_STEPS_PIXELS_PER_UNIT } from "@rc/render-babylon";

import { openPage, type BrowserPage, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { SHOTS_OUT_DIR } from "./paths.js";
import { openScene, writeScenes, type SceneCamera } from "./playScenes.js";
import { decodePng, differingPixelShare } from "./png.js";

const WIDTH = 1280;
const HEIGHT = 800;
/** A street of the settler's town with a well, a stall and houses on both sides. */
const STREET = { x: 60, y: 18 };
const HEADING = 3;
/** The view counts its zoom steps from the farthest, a save from the nearest. */
const NEAREST = ZOOM_STEPS_PIXELS_PER_UNIT.length - 1;
/** Least height of a standing adult without headwear at the default step, in CSS pixels. */
const DEFAULT_STEP_PIXELS = 23;
const FIGURES_MAX = 300;
const FRAMES_TIMED = 120;

interface People {
  readonly walkers: number;
  readonly townspeople: number;
  readonly figures: number;
  readonly figurePixels: number;
  readonly peopleMs: number;
  readonly cpuFrameMs: number;
  readonly drawCalls: number;
  readonly triangles: number;
}

interface Facts {
  readonly tick: number;
  readonly paused: boolean;
  readonly population: number;
  readonly people: People;
  readonly hashChecks: number;
  readonly hashFailures: number;
  readonly error: string | null;
}

/** The height of the top bar in the pictures, with its shadow. */
const TOP_BAR_PIXELS = 72;

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

async function factsOf(page: BrowserPage): Promise<Facts> {
  return (await page.evaluate(
    "(() => { const { tick, paused, population, people, hashChecks, hashFailures, error } = window.__game; return JSON.parse(JSON.stringify({ tick, paused, population, people, hashChecks, hashFailures, error })); })()",
  )) as Facts;
}

export async function shootStreets(page: BrowserPage, game: URL, folder: string): Promise<string[]> {
  const problems: string[] = [];
  const at = (zoomStep: number, place = STREET): SceneCamera => ({ centreX: place.x, centreY: place.y, zoomStep: NEAREST - zoomStep, heading: HEADING });

  /** Opens a scene and stops it before its first tick or a few after it. */
  const open = async (scene: string, camera: SceneCamera, url = game): Promise<Facts> => {
    await openScene(page, url, folder, scene, camera);
    if (!(await factsOf(page)).paused) await page.keyboard.press("Space");
    await page.waitForFunction("window.__game.paused", undefined, { timeout: 10_000 });
    await sleep(700);
    return factsOf(page);
  };
  const shoot = async (name: string): Promise<Uint8Array> => {
    const png = await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS });
    writeFileSync(resolve(SHOTS_OUT_DIR, `${name}.png`), png);
    const { tick, population, people } = await factsOf(page);
    console.log(`${resolve(SHOTS_OUT_DIR, `${name}.png`)}\n  tick ${String(tick)}, ${String(population)} residents; drawn: ${String(people.walkers)} walkers, ${String(people.townspeople)} townspeople, ${String(people.figures)} figures, an adult ${people.figurePixels.toFixed(1)} px tall`);
    return png;
  };

  const heights: string[] = [];
  for (const [step, name] of ["streets-far", "streets-wide", "streets-default", "streets-near", "streets-near2", "streets-close"].entries()) {
    const { people, population } = await open("victory", at(step));
    heights.push(people.figurePixels.toFixed(1));
    await shoot(name);
    if (people.townspeople < population * 0.15) problems.push(`${name}: only ${String(people.townspeople)} townspeople for ${String(population)} residents`);
    if (people.figures > FIGURES_MAX) problems.push(`${name}: ${String(people.figures)} figures, more than ${String(FIGURES_MAX)}`);
    if (step === 2) {
      if (people.figurePixels < DEFAULT_STEP_PIXELS) problems.push(`an adult is ${people.figurePixels.toFixed(1)} px tall at the default step`);
      // A pause: a second later every pixel of the map is the same. The top bar is left out:
      // its menu button wears the pen while the town is being saved.
      const map = { x: 0, y: TOP_BAR_PIXELS, width: 1280, height: 800 - TOP_BAR_PIXELS };
      const before = await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS, clip: map });
      await sleep(1000);
      const later = await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS, clip: map });
      const share = differingPixelShare(decodePng(before), decodePng(later));
      console.log(`  a second later in the pause: ${(share * 100).toFixed(3)}% of the pixels differ`);
      if (share > 0.0005) {
        writeFileSync(resolve(SHOTS_OUT_DIR, `${name}-before.png`), before);
        writeFileSync(resolve(SHOTS_OUT_DIR, `${name}-later.png`), later);
        problems.push(`something moved in the streets during a pause (${(share * 100).toFixed(3)}% of the pixels; compare ${name}-before.png with ${name}-later.png)`);
      }
    }
  }
  console.log(`  height of an adult at the six zoom steps, px: ${heights.join(", ")}`);

  // ---- A townsperson is named, and a click opens the house. ----
  const found = (await page.evaluate(`(() => {
    for (let y = 160; y < ${String(HEIGHT - 200)}; y += 6) for (let x = 120; x < ${String(WIDTH - 420)}; x += 6) {
      const hit = window.__game.personAt(x, y);
      if (hit && hit.kind === "resident") return { x, y, house: hit.house, doing: hit.doing };
    }
    return null;
  })()`)) as { x: number; y: number; house: number; doing: string } | null;
  if (found === null) problems.push("no townsperson can be pointed at from near");
  else {
    await page.mouse.move(found.x - 1, found.y);
    await page.mouse.move(found.x, found.y);
    await sleep(500);
    const label = (await page.evaluate("document.querySelector('[data-testid=\"place-label\"]')?.textContent ?? ''")) as string;
    console.log(`  under the pointer: "${label}" (${found.doing})`);
    if (label === "") problems.push("a townsperson is not named under the pointer");
    await shoot("streets-name");
    await page.mouse.down();
    await page.mouse.up();
    await sleep(700);
    const slot = await page.evaluate("document.querySelector('[data-testid=\"inspector\"]')?.dataset.slot ?? null");
    if (slot !== "house") problems.push(`a click on a townsperson opened "${String(slot)}", not the house`);
    // ---- The view follows a townsperson like any walker. ----
    const middle = async (): Promise<{ x: number; y: number; following: unknown }> =>
      (await page.evaluate("JSON.parse(JSON.stringify({ ...window.__game.camera, following: window.__game.following }))")) as { x: number; y: number; following: unknown };
    const from = await middle();
    await page.locator('[data-testid="inspector-action-follow"]').click({ timeout: 10_000 });
    await page.keyboard.press("Space");
    await sleep(3000);
    await page.keyboard.press("Space");
    const to = await middle();
    console.log(`  following: the view went from ${from.x.toFixed(2)}, ${from.y.toFixed(2)} to ${to.x.toFixed(2)}, ${to.y.toFixed(2)}`);
    if (to.following === null || Math.hypot(to.x - from.x, to.y - from.y) < 0.2) problems.push("the view did not follow the townsperson");
    if ((await page.evaluate("document.querySelector('[data-testid=\"inspector-action-follow\"]')?.getAttribute('aria-pressed')")) !== "true") problems.push("the button does not show that the view follows");
    await sleep(500);
    await shoot("streets-follow");
  }

  // ---- What they cost: frames of the running town, with them and without them. ----
  const measure = async (url: URL): Promise<People> => {
    await openScene(page, url, folder, "victory", at(1));
    return (await page.evaluate(`new Promise((done) => {
      const sums = {}; let frames = 0;
      const next = () => {
        const people = window.__game.people;
        for (const key of Object.keys(people)) sums[key] = (sums[key] ?? 0) + people[key];
        if (++frames < ${String(FRAMES_TIMED)} && !window.__game.paused) requestAnimationFrame(next);
        else done(Object.fromEntries(Object.entries(sums).map(([key, sum]) => [key, sum / frames])));
      };
      next();
    })`)) as People;
  };
  const without = new URL(game);
  without.searchParams.set("townspeople", "0");
  const bare = await measure(without);
  const full = await measure(game);
  const line = (people: People): string =>
    `${people.figures.toFixed(0)} figures (${people.townspeople.toFixed(0)} townspeople), placing them ${people.peopleMs.toFixed(3)} ms, whole frame on the processor ${people.cpuFrameMs.toFixed(2)} ms, ${people.drawCalls.toFixed(0)} draw calls, ${people.triangles.toFixed(0)} triangles`;
  console.log(`  a frame without townspeople: ${line(bare)}\n  a frame with them:           ${line(full)}`);

  // ---- Fire ----
  await open("fire", at(3, { x: 54, y: 8 }));
  await shoot("streets-fire");

  const end = await factsOf(page);
  if (end.error !== null) problems.push(`the game stopped: ${end.error}`);
  if (end.hashChecks === 0 || end.hashFailures !== 0) problems.push(`state hash: ${String(end.hashChecks)} checks, ${String(end.hashFailures)} failed`);
  console.log(`  state hash checks since the last page load ${String(end.hashChecks)}, failed ${String(end.hashFailures)}`);
  return problems;
}

export async function runStreetShots(args: ReadonlyMap<string, string>): Promise<boolean> {
  const session = await openPage(
    {
      url: args.get("url") ?? null, rebuild: !args.has("no-build"), width: WIDTH, height: HEIGHT,
      // Not "new city": looking for a save makes the store that the scenes are put into.
      query: "debug=1&sw=0",
      gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null, readyTimeoutMs: 120_000,
    },
    "__game",
    "The game",
  );
  const problems: string[] = [];
  try {
    const folder = args.has("keep-scenes") ? resolve(SHOTS_OUT_DIR, "scenes") : writeScenes();
    const game = new URL((await session.page.evaluate("window.location.href")) as string);
    problems.push(...(await shootStreets(session.page, game, folder)));
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  } finally {
    if (session.consoleErrors.length > 0) problems.push(`console errors: ${session.consoleErrors.join(" | ")}`);
    await session.close();
  }
  for (const problem of problems) console.log(`PROBLEM ${problem}`);
  console.log(problems.length === 0 ? "street checks: PASS" : "street checks: FAIL");
  return problems.length === 0;
}
