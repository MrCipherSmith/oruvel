// The buildings of mission 2 among those of mission 1, drawn by the game's own renderer before
// the game knows them (`pnpm shot --mission2`; needs `pnpm assets`).
//
// The kinds are not in the game's data yet. This starts a development server of the app that adds
// them on the fly: the building rules, the mission's permits and the table of models get a few entries
// more while they are served. No file changes, and no build of the game has any of it.
//
//   m2-street.png, m2-street-near.png     the staged street at the default zoom and nearer
//   m2-hall.png, m2-yards.png, m2-trades.png, m2-houses.png, m2-garden.png   close pictures
//   m2-idle.png                           the same kinds when nobody works there
//   m2-paved-hill.png                     the paved road up a terrace, joined to a dirt path
//   m2-fire.png, m2-rubble.png            some of them in full fire, and what is left

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { openPage } from "./browser.js";
import { GAME_SHOT_SEED, straightPath, type TownCommand } from "./gameTown.js";
import { REPO_ROOT, SHOTS_OUT_DIR } from "./paths.js";

const APP_DIR = resolve(REPO_ROOT, "apps/game");
const WIDTH = 1600;
const HEIGHT = 1000;
const HEADING = 315;

/** Footprints of the staged models; a kind is named after its file. */
const STAGED: Readonly<Record<string, readonly [w: number, h: number]>> = {
  steward_hall_working: [4, 4], steward_hall_idle: [4, 4],
  goods_yard_half: [4, 3], goods_yard_full: [4, 3], goods_yard_empty: [4, 3],
  trading_court_stocked: [2, 2], trading_court_bare: [2, 2],
  reckoner_office_working: [2, 2], reckoner_office_idle: [2, 2],
  mender_yard_working: [2, 2], mender_yard_idle: [2, 2],
  healer_hut_working: [1, 1], healer_hut_idle: [1, 1],
  kiln_working: [2, 2], kiln_idle: [2, 2],
  carrier_station: [2, 2], clay_pit: [2, 2], reed_camp: [2, 2], basket_weaver: [2, 2],
  house_lot_tier1: [2, 2], house_lot_tier2: [2, 2], house_lot_tier3: [2, 2], house_lot_tier3b: [2, 2], house_lot_tier4: [2, 2], house_lot_tier4b: [2, 2],
  granary_half: [2, 3], food_stall_stocked: [1, 1], watch_post: [1, 1], well: [1, 1],
  garden_bed: [1, 1], palm_row: [1, 1],
};
const PIECES = ["single", "end", "straight", "corner", "tee", "cross"];

/** Adds the staged kinds to the building rules: they cost one ring and do nothing. The houses are houses, so that their yards show bread and water. */
function withKinds(source: string): string {
  const doc = JSON.parse(source) as { kinds: unknown[] };
  for (const [id, [w, h]] of Object.entries(STAGED)) {
    const kind = { id: `staged_${id}`, nameKey: "building.well.name", footprint: { w, h }, cost: 1, placeOn: ["land"] };
    doc.kinds.push(id.startsWith("house_lot")
      ? { ...kind, role: "house", roadAccess: { rule: "within", distance: 2 }, fireRisePerMonth: 0 }
      : { ...kind, role: "water_source", roadAccess: { rule: "none" }, water: { level: 1, radius: 1 } });
  }
  return JSON.stringify(doc);
}

/** Lets the mission of the staged page build them, and the paved road. */
function withPermits(source: string): string {
  const doc = JSON.parse(source) as { allowedRoads: string[]; allowedBuildings: string[] };
  if (!doc.allowedRoads.includes("road_paved")) doc.allowedRoads.push("road_paved");
  doc.allowedBuildings.push(...Object.keys(STAGED).map((id) => `staged_${id}`));
  return JSON.stringify(doc);
}

/** Adds their files, and those of the paved road, to the table of models. */
function withModels(source: string): string {
  const kinds = Object.keys(STAGED).map((id) => `staged_${id}: { stages: ["buildings/${id}"], perTile: false },`).join("\n");
  const pieces = PIECES.map((piece) => `"ground/road_paved_${piece}"`).join(", ");
  const parts: readonly (readonly [string, string])[] = [
    ["export const RUBBLE_MODELS: Readonly<Record<string, string>> = {", `"4x3": "buildings/rubble_4x3", "4x4": "buildings/rubble_4x4",`],
    ["export const BUILDING_MODELS: Readonly<Record<string, BuildingModelSpec>> = {", kinds],
    ["export const ROAD_MODELS: Readonly<Record<string, readonly string[]>> = {", `road_paved: [${pieces}],`],
    ["export const RAMP_MODELS: Readonly<Record<string, RampModels>> = {", `road_paved: { whole: "ground/road_paved_ramp", short: "ground/road_paved_ramp_short" },`],
  ];
  let text = source;
  for (const [head, entries] of parts) {
    if (!text.includes(head)) throw new Error(`modelTable.ts has changed: "${head}" is not there`);
    // An entry the game has by now is written after ours and wins.
    text = text.replace(head, `${head}\n${entries}`);
  }
  return text;
}

interface DevServer {
  listen(): Promise<unknown>;
  readonly resolvedUrls: { readonly local: readonly string[] } | null;
  close(): Promise<void>;
}

async function serveStaged(cacheDir: string): Promise<DevServer> {
  const entry = createRequire(resolve(APP_DIR, "package.json")).resolve("vite");
  const { createServer } = (await import(pathToFileURL(entry).href)) as { createServer(config: object): Promise<DevServer> };
  const server = await createServer({
    root: APP_DIR,
    configFile: resolve(APP_DIR, "vite.config.ts"),
    cacheDir,
    logLevel: "warn",
    server: { port: 0, host: "127.0.0.1", hmr: false, watch: null },
    plugins: [{
      name: "rc-staged-kinds",
      enforce: "pre",
      load(id: string): string | null {
        const file = id.split("?")[0] ?? "";
        if (file.endsWith("packages/content/data/buildings/set-1.json")) return withKinds(readFileSync(file, "utf8"));
        if (file.endsWith("missions/m01_first_furrow/mission.json")) return withPermits(readFileSync(file, "utf8"));
        if (file.endsWith("render-babylon/src/game/modelTable.ts")) return withModels(readFileSync(file, "utf8"));
        return null;
      },
    }],
  });
  await server.listen();
  return server;
}

const road = (kind: "road_dirt" | "road_paved", x0: number, y0: number, x1: number, y1: number): TownCommand => ({ kind: "placeRoad", road: kind, path: straightPath(x0, y0, x1, y1) });
const at = (id: string, x: number, y: number): TownCommand => ({ kind: "placeBuilding", building: `staged_${id}`, x, y });

/** Two paved streets, a dirt one below them and a paved lane across, on the level plateau of seed 10 (tiles; a building by its north-west corner). */
const TOWN: readonly TownCommand[] = [
  road("road_dirt", 60, 28, 84, 28),
  road("road_paved", 57, 22, 84, 22),
  road("road_paved", 57, 25, 84, 25),
  road("road_paved", 74, 22, 74, 28),
  // North of the first street: the public buildings.
  at("steward_hall_working", 59, 18), at("goods_yard_half", 63, 19), at("trading_court_stocked", 67, 20), at("reckoner_office_working", 70, 20),
  at("mender_yard_working", 73, 20), at("healer_hut_working", 76, 21), at("food_stall_stocked", 78, 21), at("granary_half", 80, 19), at("watch_post", 83, 21),
  // Between the streets: every house, a garden.
  at("house_lot_tier1", 57, 23), at("house_lot_tier2", 59, 23), at("house_lot_tier3", 61, 23), at("house_lot_tier3b", 63, 23), at("house_lot_tier4", 65, 23), at("house_lot_tier4b", 67, 23),
  at("palm_row", 70, 24), at("palm_row", 71, 24), at("palm_row", 72, 24), at("palm_row", 73, 24), at("garden_bed", 70, 23), at("garden_bed", 71, 23), at("garden_bed", 72, 23), at("garden_bed", 73, 23),
  at("house_lot_tier4", 75, 23), at("house_lot_tier3b", 77, 23), at("house_lot_tier4b", 79, 23), at("house_lot_tier3", 81, 23), at("well", 83, 24),
  // North of the dirt road: the river trades, then buildings where nobody works.
  at("clay_pit", 60, 26), at("reed_camp", 62, 26), at("basket_weaver", 64, 26), at("kiln_working", 66, 26), at("carrier_station", 68, 26), at("house_lot_tier2", 70, 26), at("house_lot_tier3", 72, 26),
  at("kiln_idle", 75, 26), at("trading_court_bare", 77, 26), at("reckoner_office_idle", 79, 26), at("mender_yard_idle", 81, 26), at("healer_hut_idle", 83, 27),
];

/** South of the dirt road: the yard empty and full, the hall when nobody works there. */
const BELOW: readonly TownCommand[] = [
  road("road_dirt", 64, 33, 78, 33),
  at("steward_hall_idle", 64, 29), at("goods_yard_empty", 69, 30), at("goods_yard_full", 74, 30),
];

/** Down the bank to the fields: paved from the town to the foot of the slope, then a dirt path. */
const HILL: readonly TownCommand[] = [
  road("road_dirt", 36, 36, 63, 36),
  road("road_paved", 46, 36, 63, 36),
  road("road_paved", 57, 33, 57, 39),
];

interface Person { readonly kind: string; readonly loaded?: boolean; readonly carry?: string; readonly tier?: number; readonly look?: number; readonly x: number; readonly y: number; readonly faceX: number; readonly faceY: number; readonly walking: boolean; readonly phase: number }

/** A few people for the scale. */
const PEOPLE: readonly Person[] = ([
  ["carter", 63.5, 22.5, 1, {}], ["vendor", 68.4, 22.4, -1, {}], ["townsperson", 59.3, 22.6, -1, { carry: "none", tier: 3, look: 0.35 }],
  ["townsperson", 71.5, 22.5, 1, { carry: "basketInArms", tier: 2, look: 0.2 }], ["warden", 82.2, 22.5, 1, {}], ["buyer", 65.4, 25.5, 1, {}],
  ["townsperson", 61.8, 25.4, -1, { carry: "jarOnHead", tier: 1, look: 0.9 }], ["child", 70.6, 25.5, 1, { tier: 3, look: 0.4 }], ["townsperson", 80.3, 25.5, -1, { carry: "yokeFull", tier: 2, look: 0.15 }],
  ["carter", 67.4, 28.5, -1, {}], ["field_hand", 62.7, 28.5, 1, {}], ["vendor", 77.6, 28.5, 1, {}],
] as const).map(([kind, x, y, faceX, more], i) => ({ kind, x, y, faceX, faceY: 0, walking: true, phase: (i * 0.37) % 1, ...more }));

/** A picture: its name, its middle in tiles and its zoom step (2 is the default, 5 the closest). */
type Picture = readonly [name: string, x: number, y: number, zoomStep: number];
/** What is done before a group of pictures, as a script on the page's handle `g`, and the pictures. */
interface Scene { readonly commands: readonly TownCommand[]; readonly script: string; readonly pictures: readonly Picture[] }

const homes = TOWN.filter(({ building }) => building?.startsWith("staged_house_lot") === true)
  .map(({ x = 0, y = 0 }, i) => `g.staged.home(${String(x)}, ${String(y)}, { residents: 5, tier: 3, fed: ${String(i % 4 !== 3)}, watered: ${String(i % 3 !== 2)} });`).join(" ");

const SCENES: readonly Scene[] = [
  {
    commands: TOWN,
    script: `${homes} g.step(1); g.setFigureStage(${JSON.stringify({ people: PEOPLE })});`,
    pictures: [
      ["m2-street", 71, 24, 2], ["m2-street-near", 70, 24, 3], ["m2-street-east", 78, 24, 3],
      ["m2-hall", 61.5, 21, 4], ["m2-yards", 67.5, 21.5, 4], ["m2-services", 73.5, 21.5, 4], ["m2-houses", 64, 24.5, 4],
      ["m2-garden", 71.5, 24, 5], ["m2-trades", 66, 27, 4], ["m2-idle", 79, 27, 4], ["m2-paved-near", 74, 25.5, 5], ["m2-court", 68, 21, 5], ["m2-homes", 64, 24, 5],
    ],
  },
  { commands: [...BELOW, ...HILL], script: "g.step(1);", pictures: [["m2-below", 71, 31, 3], ["m2-paved-hill", 52, 36, 3]] },
  {
    commands: [],
    script: "g.setFigureStage({ people: [] }); [[59, 18], [63, 19], [67, 20], [70, 20], [73, 20], [76, 21], [61, 23], [67, 23]].forEach(([x, y]) => g.staged.ignite(x, y)); g.step(165);",
    pictures: [["m2-fire", 68, 22, 4]],
  },
  { commands: [], script: "g.step(400);", pictures: [["m2-rubble", 68, 22, 4]] },
];

export async function runMission2Shots(args: ReadonlyMap<string, string>): Promise<string[]> {
  const problems: string[] = [];
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const cacheDir = resolve(SHOTS_OUT_DIR, ".vite-staged");
  const only = (args.get("only") ?? "").split(",").filter((name) => name !== "");
  const server = await serveStaged(cacheDir);
  try {
    const session = await openPage(
      {
        url: server.resolvedUrls?.local[0] ?? "", rebuild: false, width: WIDTH, height: HEIGHT,
        query: `game=1&staged=1&seed=${String(GAME_SHOT_SEED)}&speed=0&size=${String(WIDTH)}x${String(HEIGHT)}&dpr=1&overlay=0&sw=0`,
        gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null, readyTimeoutMs: 180_000,
      },
      "__devGame",
      "Game page",
    );
    const ask = async <T>(script: string): Promise<T> => (await session.page.evaluate(`(() => { const g = window.__devGame; ${script} })()`)) as T;
    try {
      for (const { commands, script, pictures } of SCENES) {
        const refused = await ask<{ reason: string; x: number; y: number }[]>(`${JSON.stringify(commands)}.forEach((command) => g.enqueue(command)); return g.apply();`);
        for (const { reason, x, y } of refused) problems.push(`refused: ${reason} at ${String(x)},${String(y)}`);
        await ask(script);
        for (const [name, x, y, zoomStep] of pictures) {
          if (only.length > 0 && !only.includes(name)) continue;
          const picture = await ask<string>(`g.setCamera(${JSON.stringify({ x, y, zoomStep, headingDeg: HEADING })}); g.render(1); g.render(1); return document.getElementById("view").toDataURL("image/png");`);
          const file = resolve(SHOTS_OUT_DIR, `${name}.png`);
          writeFileSync(file, Buffer.from(picture.slice(picture.indexOf(",") + 1), "base64"));
          const stats = await ask<Record<string, number>>("return g.stats();");
          console.log(`${file}\n  draw calls ${String(stats["drawCalls"])}, triangles ${String(stats["triangles"])}`);
        }
      }
      const error = await ask<string | null>("return g.error;");
      if (error !== null) problems.push(`the view stopped: ${error}`);
      if (session.consoleErrors.length > 0) problems.push(`page errors: ${session.consoleErrors.join(" | ")}`);
    } finally {
      await session.close();
    }
  } finally {
    await server.close();
    rmSync(cacheDir, { recursive: true, force: true });
  }
  return problems;
}
