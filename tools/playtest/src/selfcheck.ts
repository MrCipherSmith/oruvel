// `pnpm --filter @rc/playtest selfcheck [--no-build] [--url <address>]`: proves the runner in
// a real browser. Two parts:
//
//   errors   a page made to fail: every kind of problem must reach the log;
//   game     the production bundle, served locally with the live site's headers: every helper
//            does to a real town what the README says it does.
//
// With --url only a short session is played, on that address, for a look at the live site.
// Exit code 1 when a check fails.

import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

import type { Facts } from "./facts.js";
import { NotReachable, sleep, type Player, type Point } from "./player.js";
import { buildGame, serveFolder } from "./servers.js";
import { TOOLS, type ToolName } from "./uiContract.js";
import { attach, startSession, type Session, type SessionOptions } from "./session.js";

/** What the first mission starts with, from its own file, so that a change of the balance does not fail the runner. */
const START_FUNDS = (JSON.parse(readFileSync(new URL("../../../packages/content/data/missions/m01_first_furrow/mission.json", import.meta.url), "utf8")) as { readonly start: { readonly funds: number } }).start.funds;

let passed = 0;
let failed = 0;
function check(what: string, pass: boolean, seen: unknown = ""): void {
  if (pass) passed += 1;
  else failed += 1;
  console.log(`${pass ? "ok  " : "FAIL"} ${what}${seen === "" ? "" : ` (${typeof seen === "string" ? seen : JSON.stringify(seen)})`}`);
}

async function withSession(options: SessionOptions, part: (player: Player, session: Session) => Promise<void>): Promise<void> {
  const session = await startSession(options);
  try {
    await part(session.player, session);
  } finally {
    await session.finish();
  }
  console.log(`     evidence: ${session.folder}`);
}

const refusedAs = async (action: Promise<void>): Promise<string> => {
  try {
    await action;
    return "";
  } catch (error) {
    if (error instanceof NotReachable) return error.message;
    throw error;
  }
};

async function errorsPart(): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), "rc-selfcheck-"));
  writeFileSync(join(root, "index.html"), '<!doctype html><title>errors</title><canvas id="view"></canvas><script src="fail.js"></script>');
  writeFileSync(
    join(root, "fail.js"),
    'console.error("planned console error"); fetch("missing.json"); fetch("http://127.0.0.1:9/").catch(() => {}); setInterval(() => { throw new Error("planned exception"); }, 20);',
  );
  const server = await serveFolder(root);
  try {
    await withSession({ name: "selfcheck-errors", url: server.url, waitForGame: false }, async (player, session) => {
      await sleep(700);
      const seen = session.problems().join("\n");
      for (const text of ["console: planned console error", "exception: Error: planned exception", "http: 404", "request: GET http://127.0.0.1:9/"]) {
        check(`the session records "${text}"`, seen.includes(text));
      }
      const log = readFileSync(player.recorder.log, "utf8");
      const written = log.split("\n").filter((line) => line.startsWith("- **ERROR**") && line.includes("planned exception")).length;
      check("a repeated exception is written three times only", written === 3, written);
      check("a page without a debug handle has no facts", (await player.facts()) === null);
    });
  } finally {
    await server.close();
    rmSync(root, { recursive: true });
  }
}

const factsOf = async (player: Player): Promise<Facts> => {
  const facts = await player.facts();
  if (facts === null) throw new Error("the page has no debug handle");
  return facts;
};
const kinds = (facts: Facts, kind: string): number => (facts.raw["buildingsByKind"] as Record<string, number>)[kind] ?? 0;
const near = (a: Point, b: Point): boolean => Math.hypot(a.x - b.x, a.y - b.y) < 3;
/** What an action that must fail says. */
const failure = async (action: Promise<unknown>): Promise<string> => action.then(() => "", (error: unknown) => String(error));

/** Building in a paused town: tools, hints, refusals, undo, demolish. Leaves a small town. */
async function buildPart(player: Player): Promise<void> {
  const start = await factsOf(player);
  check("waitForGame returns with a town that is ready", start.raw["ready"] === true && start.funds === START_FUNDS, { tick: start.tick, funds: start.funds });
  const firstStep = (await player.readControl("guide")) ?? "";
  check("the letter and the first step of the guide can be read", ((await player.readControl("letter")) ?? "").length > 100 && firstStep.length > 20, firstStep);
  check("both goals can be read", (await player.readControl("goalPopulation"))?.includes("250") === true && (await player.readControl("goalBarley"))?.includes("60") === true);
  // The first Space closes the Council's letter and does nothing else; the second pauses.
  await player.pressKey("Space");
  check("the space bar closes the letter and the clock goes on", (await player.readControl("letter")) === null && (await factsOf(player)).paused === false);
  await player.pressKey("Space");
  check("the space bar pauses", (await factsOf(player)).paused === true);

  const outside = await refusedAs(player.clickTile(0, 95));
  check("a tile outside the window is refused with advice", outside.includes("outside the window"), outside);
  await player.wheelZoom(-1);
  await player.lookAt(60, 8);
  const middle = await player.tileOnScreen(60, 8);
  check("lookAt brings a tile to the middle", Math.hypot(middle.x - 640, middle.y - 380) < 40, middle);

  await player.chooseTool("house_lot");
  // The tray folds when the card is taken; the bar above the dock names what is in hand.
  const inHand = await player.readControl("inHand");
  check("chooseTool opens the category and takes the card", (await player.readControl("tray")) === null && inHand?.includes("House lot") === true, inHand ?? "null");
  await player.hoverTile(52, 4);
  const hint = await player.readControl("hint");
  const tooFar = "Too far from a road. House lot: no more than 2 tiles from a road.";
  check("the hint says why a place is refused, and how near a road must be", hint === tooFar, hint ?? "null");
  await player.clickTile(52, 4);
  const refusal = await player.readControl("refusal");
  await player.shot("refusal", "A house lot far from every road is refused");
  const refused = await factsOf(player);
  check("a refusal is read back as text", refusal === tooFar && refused.lastRefusal === "ui.refuse.tooFarFromRoad" && refused.buildings === 0, refusal ?? "null");

  await player.chooseTool("road_dirt");
  await player.dragTiles({ x: 72, y: 0 }, { x: 72, y: 8 }, { hold: ["Shift"] });
  const first = await factsOf(player);
  await player.dragTiles({ x: 72, y: 8 }, { x: 45, y: 8 });
  const second = await factsOf(player);
  check("chooseTool and dragTiles draw a road, and Shift keeps the tool", first.funds === START_FUNDS - 27 && second.funds === START_FUNDS - 108, [first.funds, second.funds]);
  check("the letter is gone and the guide has moved on", (await player.readControl("letter")) === null && (await player.readControl("guide")) !== firstStep, (await player.readControl("guide")) ?? "null");

  await player.lookAt(50, 8);
  await player.chooseTool("house_lot");
  // Level ground: a lot across a terrace step is refused.
  await player.dragTiles({ x: 52, y: 9 }, { x: 57, y: 10 });
  check("a drag places a row of house lots", kinds(await factsOf(player), "house_lot") === 3);
  await player.chooseTool("well");
  await player.hoverTile(52, 5);
  const price = await player.readControl("hint");
  check("the hint says the price", price === "20 rings", price ?? "null");
  await player.clickTile(52, 5);
  check("a click places a well", kinds(await factsOf(player), "well") === 1);
  await player.chooseTool("flood_plot");
  await player.dragTiles({ x: 41, y: 7 }, { x: 44, y: 10 });
  const plot = await factsOf(player);
  check("a drag places a flood plot", kinds(plot, "flood_plot") === 1);

  check("the undo chip names the placement", (await player.readControl("undo"))?.includes("Flood plot") === true);
  await player.clickControl("undo");
  const back = await factsOf(player);
  check("the undo chip takes it back and pays it back", kinds(back, "flood_plot") === 0 && back.funds === (plot.funds as number) + 32, back.funds);
  await player.chooseTool("granary");
  await player.clickTile(50, 9);
  const granary = kinds(await factsOf(player), "granary");
  await player.pressKey("Ctrl+KeyZ");
  check("Ctrl+Z takes back a placement", granary === 1 && kinds(await factsOf(player), "granary") === 0);
  await player.pressKey("Ctrl+KeyZ");
  const nothing = await player.readControl("refusal");
  check("a second undo is refused in words", nothing === "There is nothing to take back.", nothing ?? "null");

  // The refusal stands in the hint's place for 4 seconds.
  for (let i = 0; i < 100 && (await player.readControl("refusal")) !== null; i++) await sleep(100);
  const silent: string[] = [];
  for (const tool of Object.keys(TOOLS) as ToolName[]) {
    await player.chooseTool(tool);
    await player.hoverTile(48, 7);
    if ((await player.readControl("hint")) === null) silent.push(tool);
  }
  check("chooseTool takes every tool in hand", silent.length === 0, silent);

  // More than eight buildings ask first; an empty house alone does not.
  await player.chooseTool("house_lot");
  await player.dragTiles({ x: 55, y: 9 }, { x: 62, y: 10 }, { hold: ["Shift"] });
  await player.dragTiles({ x: 53, y: 6 }, { x: 62, y: 7 });
  const many = kinds(await factsOf(player), "house_lot");
  await player.chooseTool("demolish");
  await player.dragTiles({ x: 49, y: 5 }, { x: 62, y: 10 });
  const question = await player.readControl("confirm");
  await player.shot("confirm", "Clearing many buildings asks first");
  check("clearing many buildings asks first", question !== null && kinds(await factsOf(player), "house_lot") === many, question ?? "null");
  const covered = await refusedAs(player.clickControl("pause"));
  check("a control under the question cannot be clicked", covered.includes("confirm"), covered);
  await player.clickControl("confirmDecline");
  check("\"keep\" clears nothing", (await player.readControl("confirm")) === null && kinds(await factsOf(player), "house_lot") === many, many);
  await player.pressKey("Escape");
  await player.chooseTool("demolish");
  await player.dragTiles({ x: 61, y: 9 }, { x: 62, y: 10 });
  check("one empty house is cleared without a question", (await player.readControl("confirm")) === null && kinds(await factsOf(player), "house_lot") === many - 1);
}

/** Pause, speeds and waiting. Leaves the town running at 4x. */
async function timePart(player: Player): Promise<void> {
  const paused = await failure(player.waitTicks(1));
  check("waitTicks says that the game is paused", paused.includes("is paused at tick"), paused);
  const took: number[] = [];
  for (const [name, key, speed] of [["speed1", "KeyZ", 1], ["speed2", "KeyX", 2], ["speed4", "KeyC", 4]] as const) {
    await player.clickControl(name);
    const before = await factsOf(player);
    const since = Date.now();
    await player.waitTicks(80);
    took.push(Date.now() - since);
    const after = await factsOf(player);
    check(`waitTicks at ${String(speed)}x, chosen by button`, before.paused === false && before.speed === speed && (after.tick ?? 0) >= (before.tick ?? 0) + 80, `80 ticks in ${String(took.at(-1))} ms`);
    await player.pressKey("Space");
    await player.pressKey(speed === 4 ? "KeyZ" : "KeyC");
    await player.pressKey(key);
    const held = await factsOf(player);
    check(`the key for ${String(speed)}x changes the speed and leaves the pause`, held.paused === true && held.speed === speed);
  }
  check("a higher speed waits less", (took[0] ?? 0) > (took[1] ?? 0) && (took[1] ?? 0) > (took[2] ?? 0), took);
  await player.pressKey("Space");
  check("the space bar goes on at the speed chosen", (await factsOf(player)).paused === false);
}

/** View and keyboard, in a paused town. */
async function viewPart(player: Player, session: Session): Promise<void> {
  const width = async (): Promise<number> => {
    const [a, b] = [await player.tileOnScreen(50, 8), await player.tileOnScreen(51, 8)];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  await player.wheelZoom(-6);
  const widths = [await width()];
  for (let step = 2; step <= 6; step++) {
    await player.wheelZoom(1);
    widths.push(await width());
    await player.shot(`zoom ${String(step)}`, `Zoom step ${String(step)} of 6`);
  }
  await player.wheelZoom(1);
  const steps = widths.map((value) => Math.round(value));
  check("wheelZoom goes through all six steps, one a notch", widths.every((value, index) => index === 0 || value > (widths[index - 1] ?? 0) * 1.3), steps);
  check("a seventh notch changes nothing", Math.abs((await width()) - (widths[5] ?? 0)) < 0.5);
  await player.pressKey("Minus");
  check("the key - goes one step back", Math.abs((await width()) - (widths[4] ?? 0)) < 0.5);
  await player.wheelZoom(-2);

  await player.lookAt(50, 8);
  const before = await player.tileOnScreen(50, 8);
  await player.holdKey("KeyD", 500);
  const moved = await player.tileOnScreen(50, 8);
  check("holdKey D moves the view to the right", moved.x < before.x - 20, [before.x, moved.x].map(Math.round));
  await player.lookAt(50, 8);
  const [centre, side] = [await player.tileOnScreen(50, 8), await player.tileOnScreen(54, 8)];
  await player.pressKey("KeyE");
  const turned = await player.tileOnScreen(54, 8);
  await player.pressKey("KeyQ");
  check("the keys E and Q turn the view there and back", !near(side, turned) && near(side, await player.tileOnScreen(54, 8)), [side, turned].map((point) => Math.round(point.x)));

  // With a tool in hand the left button builds: put it down first.
  await player.pressKey("Escape");
  await player.pressKey("Escape");
  await player.dragPoints(centre, { x: centre.x + 120, y: centre.y + 60 });
  check("dragPoints moves the ground with the left button", near(await player.tileOnScreen(50, 8), { x: centre.x + 120, y: centre.y + 60 }));
  await player.lookAt(50, 8);
  await player.pressKey("Digit2");
  const tray = await player.readControl("tray");
  await player.pressKey("KeyF");
  const place = await player.tileOnScreen(48, 12);
  await player.hoverTile(48, 12);
  check("a category key and a card letter take a tool", tray !== null && (await player.readControl("hint")) !== null, tray ?? "null");
  // The card's letter folded the tray; one Escape is one step back: the tool is put down.
  const folded = await player.readControl("tray");
  await player.pressKey("Escape");
  check("taking the card folds the tray, and one Escape puts the tool down", folded === null && (await player.readControl("hint")) === null && (await player.readControl("inHand")) === null);
  await player.clickPoint(place.x, place.y);
  check("clickPoint reaches the ground there", (await player.readControl("inspector"))?.includes("48") === true, (await player.readControl("inspector")) ?? "null");
  await player.clickControl("inspectorClose");

  // A road drag let go outside the window, as a hand does that slips.
  const { buildings, funds } = await factsOf(player);
  await player.chooseTool("road_dirt");
  // Let go outside the window, the drag builds nothing, so there is nothing to take back.
  await player.dragPoints(place, { x: -40, y: place.y });
  await player.pressKey("Escape");
  const slipped = await factsOf(player);
  check("a drag that ends outside the window builds nothing", slipped.buildings === buildings && slipped.funds === funds, [funds, slipped.funds]);

  // A second hand on the same page, as the step scripts of the command line have it.
  const second = await attach(session.folder);
  await second.player.resizeWindow(1440, 900);
  await second.player.lookAt(50, 8);
  await second.player.shot("attached", "Taken by an attached script, window 1440x900");
  check("an attached script sees the same town", (await second.player.facts())?.buildings === buildings);
  await second.player.resizeWindow(1280, 800);
  await second.detach();
  check("the page stays open after the script leaves", (await player.facts())?.buildings === buildings);
}

/** The saved town, a lived-in house, language and a new town. */
async function savePart(player: Player): Promise<void> {
  await player.clickControl("speed4");
  await player.waitForAutosave();
  await player.pressKey("Space");
  const saved = await factsOf(player);
  await player.reload();
  const again = await factsOf(player);
  check("reload with new=1 in the address begins a new town", again.continued === false && again.buildings === 0);
  await player.openWith({ new: null });
  const continued = await factsOf(player);
  check("without new=1 the town goes on from the autosave", continued.continued === true && continued.buildings === saved.buildings && (continued.tick ?? 0) <= (saved.tick ?? 0) + 40, [saved.tick, continued.tick]);
  await player.reload();
  check("reload goes on from the autosave", (await factsOf(player)).continued === true);

  await player.clickControl("speed4");
  for (let i = 0; i < 40 && (await factsOf(player)).population === 0; i++) await player.waitTicks(80);
  await player.waitTicks(400);
  await player.pressKey("Space");
  await player.lookAt(50, 8);
  await player.clickTile(53, 10);
  const house = await player.readControl("inspector");
  await player.shot("house", "The panel of a house");
  // The heading is the house's tier once somebody lives there.
  check("the inspector of a house can be read", house !== null && (house.includes("House lot") || house.includes("Reed shelter")) && house.includes("Residents:"), house ?? "null");
  check("its close button closes it", await player.clickControl("inspectorClose").then(async () => (await player.readControl("inspector")) === null));
  const lived = await factsOf(player);
  check("people have come", (lived.population as number) > 0, lived.population);
  await player.chooseTool("demolish");
  await player.dragTiles({ x: 52, y: 9 }, { x: 57, y: 10 });
  const question = await player.readControl("confirm");
  await player.clickControl("confirmAccept");
  await player.shot("cleared", "After clearing the lived-in houses");
  check("lived-in houses are cleared only after the question", question !== null && kinds(await factsOf(player), "house_lot") === kinds(lived, "house_lot") - 3, question ?? "null");

  await player.openWith({ lang: "ru" });
  check("openWith lang=ru shows the town in Russian", (await player.screenText()).includes("Казна"));
  await player.openWith({ lang: "en" });
  check("openWith lang=en shows it in English", (await player.screenText()).includes("Treasury") && (await factsOf(player)).continued === true);
  await player.openWith({ new: "1" });
  const fresh = await factsOf(player);
  check("openWith new=1 begins a new town", fresh.continued === false && fresh.buildings === 0 && fresh.funds === START_FUNDS);
}

/** The menu, saves by hand, the quick load, the title and "Continue". Starts on a new town with its letter open. */
async function menuPart(player: Player): Promise<void> {
  await player.clickControl("letterBegin");
  await player.pressKey("Space");
  await player.clickControl("menuButton");
  const menu = await player.readControl("menu");
  await player.shot("menu", "The menu of the running game");
  check("the menu button opens the menu", menu !== null && menu.includes("Save with a name") && menu.includes("Quick load") && menu.includes("To the main menu"), menu ?? "null");
  await player.clickControl("menuSaveAs");
  check("the menu asks for the name of a save", (await player.readControl("saveName")) !== null);
  await player.typeText("Self check");
  await player.pressKey("Enter");
  const named = await player.waitForControl("saveNotice");
  check("a save under a name is written and said", named.includes("Self check") && (await player.readControl("menu")) === null, named);
  await player.clickControl("saveNoticeClose");
  await player.pressKey("Ctrl+KeyS");
  const quick = await factsOf(player);
  const quickSaid = await player.waitForControl("saveNotice");
  check("Ctrl+S writes the quick save and says so", quickSaid.includes("Quick save"), quickSaid);
  await player.pressKey("Escape");
  const untouched = await player.readControl("menu");
  await player.clickControl("menuButton");
  await player.pressKey("Escape");
  check("Escape closes the menu, and with nothing open it opens none", untouched === null && (await player.readControl("menu")) === null);

  // The town goes on; the quick load brings the saved one back.
  await player.pressKey("Space");
  await player.waitTicks(60);
  await player.pressKey("Space");
  await player.pressKey("Ctrl+KeyL");
  const question = await player.readControl("quickLoad");
  await player.restartingPage(() => player.clickControl("quickLoadAccept"));
  const loaded = await factsOf(player);
  check("Ctrl+L asks, then loads the quick save", question !== null && loaded.continued === true && loaded.raw["openedTick"] === quick.tick && String(loaded.raw["openedFrom"]).endsWith("/quick/0"), [quick.tick, loaded.raw["openedTick"], loaded.raw["openedFrom"]]);

  // The saves list of the menu, then the title. A loaded town runs at once: stop it, so that it is left as it is read here.
  await player.pressKey("Space");
  const left = await factsOf(player);
  await player.clickControl("menuButton");
  await player.clickControl("menuSaves");
  const rows = (await player.screenText()).split("\n").filter((line) => line.includes("Self check") || line === "Quick save" || line === "Autosave");
  await player.shot("saves", "The saves list opened from the menu");
  check("the saves list shows the save under a name, the quick save and an autosave", rows.some((row) => row.includes("Self check")) && rows.includes("Quick save") && rows.includes("Autosave"), rows);
  await player.clickControl("savesClose");
  await player.restartingPage(() => player.clickControl("menuTitle"), "title");
  // The title stands before it has read the saves: "Continue" comes a moment after it.
  let title = await player.readControl("titleContinue");
  for (let i = 0; i < 50 && title === null; i++) {
    await sleep(100);
    title = await player.readControl("titleContinue");
  }
  await player.shot("title", "The title after the menu's way back");
  check("the menu leads to the title, which offers to continue the town", title !== null && title.includes("Continue") && title.includes("Naveth"), title ?? "null");
  await player.clickControl("titleContinue");
  await player.waitForGame();
  const again = await factsOf(player);
  check('"Continue" opens the town as it was left', again.continued === true && again.raw["openedTick"] === left.tick && again.raw["openedHash"] === left.hash, [left.tick, again.raw["openedTick"]]);
  await player.openTitle();
  check("openTitle shows the title on the runner's address too", (await player.readControl("titleNew")) !== null && (await player.readControl("titleLoad")) !== null);
  await player.clickControl("titleContinue");
  await player.waitForGame();
}

async function gamePart(): Promise<void> {
  await withSession({ name: "selfcheck-game", lang: "en", query: "new=1" }, async (player, session) => {
    await buildPart(player);
    await timePart(player);
    await player.pressKey("Space");
    await viewPart(player, session);
    await savePart(player);
    await menuPart(player);
    await player.say("the tester's own words");
    const end = await player.noteFacts();
    if (end === null) throw new Error("the page has no debug handle");
    const log = readFileSync(player.recorder.log, "utf8");
    check("say and noteFacts write to the log", log.includes("NOTE the tester's own words") && log.includes("FACTS tick"));
    check("the state-hash check of the build found nothing", (end.raw["hashChecks"] as number) > 0 && end.raw["hashFailures"] === 0);
    check("the game logs no problem", session.problems().length === 0, session.problems());
    check("screenshots are numbered in order", readdirSync(session.folder).some((file) => file.startsWith("010-") && file.endsWith(".png")));
  });
}

/** One short look at an address that somebody else serves. */
async function visit(url: string): Promise<void> {
  await withSession({ name: "selfcheck-visit", url, lang: "en" }, async (player, session) => {
    await player.shot("start", "The first view");
    await buildPart(player);
    await player.clickControl("speed4");
    await player.waitTicks(80);
    await player.shot("end", "The town after two days");
    check("the game logs no problem", session.problems().length === 0, session.problems());
  });
}

const { values } = parseArgs({ options: { "no-build": { type: "boolean" }, url: { type: "string" } } });
if (values.url !== undefined) {
  await visit(values.url);
} else {
  if (values["no-build"] !== true) buildGame();
  await errorsPart();
  await gamePart();
}
console.log(failed === 0 ? `selfcheck: PASS (${String(passed)} checks)` : `selfcheck: ${String(failed)} of ${String(passed + failed)} checks FAILED`);
if (failed > 0) process.exitCode = 1;
