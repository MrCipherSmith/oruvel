/// <reference types="vite/client" />
// Dev entry `?debug=1&game=1` (M1-27, M1-28): the game view on a real simulation, so that the
// renderer core can be seen and driven before the shell exists.
//
//   ?debug=1&game=1    a city on a generated mission 1 map
//   &seed=<n>          map seed and simulation seed (default 10, the recommended candidate)
//   &speed=<n>         ticks per real tick time (default 1; 60 shows a year in 16 seconds;
//                      0 stands still until test code steps)
//   &tool=<building>   hover shows the placement ghost of that kind, a click places it
//   &cam=x,y,step,deg  camera: tile, zoom step 0..3, heading (default: the town site, 2, 315)
//   &time=<seconds>    freeze animation time (screenshots)
//   &staged=1          fires and homes in want can be staged for pictures (stagedTroubles.ts)
//   &fires=light|still the form of fires for phones, or for reduced motion
//   size, dpr, overlay, scroll, sw as on the spike page
//
// TEMPORARY: everything between "temporary loop" and "end of temporary loop" below is a
// stand-in for the real game loop (`src/loop/`, M1-31) and is the only place here that steps
// the simulation by the clock. Replace it by `createGameLoop` with `view.sync` on its events
// and `view.render(alpha)` on its frames.
//
// Test code drives the page through `window.__devGame` (this dev entry only).

import { loadBaseContent } from "@rc/content";
import { contentForMap, generateMap, parseMissionMapSpec, toSimMapDoc } from "@rc/map-tools";
import {
  createGameView, loadGameKit, modelFilesFor,
  type AreaRect, type StagedCaravan, type FigureStage, type GameCameraPose, type GameView, type GameViewInfo, type GameViewStats, type PersonHit, type SignOnScreen,
} from "@rc/render-babylon";
import { createSim, type Command, type CommandReceipt, type Rejection } from "@rc/sim-core";

import missionMapText from "../../../packages/map-tools/data/missions/m01-naveth.json?raw";

import type { SpikeParams } from "./params.js";
import { createStagedTroubles, type StagedTroubles } from "./stagedTroubles.js";
import { pageBox } from "./window/pageBox.js";

/** At most this many ticks are stepped in one frame; time beyond that is dropped. */
const MAX_STEPS_PER_FRAME = 240;
/** The purse of a town that is staged for pictures. */
const STAGED_FUNDS = 5000;

export interface DevGameHandle {
  ready: boolean;
  error: string | null;
  readonly seed: number;
  /** Queues a command; it is applied by the next `apply()` or step. */
  enqueue(command: Command): CommandReceipt;
  /** Applies the queue without advancing time. Returns what was refused. */
  apply(): readonly Rejection[];
  /** Advances the simulation by whole ticks now. Returns what was refused on the way. */
  step(ticks: number): { readonly tick: number; readonly rejected: readonly Rejection[] };
  /** Ticks per tick time of the temporary loop; 0 stands still. */
  setSpeed(speed: number): void;
  setCamera(pose: GameCameraPose): void;
  /** Shows the placement ghost (null hides it) and returns the simulation's reason code or null. */
  setGhost(building: string | null, x?: number, y?: number): string | null;
  canPlace(building: string, x: number, y: number): string | null;
  pick(clientX: number, clientY: number): { x: number; y: number } | null;
  tileToClient(x: number, y: number): { x: number; y: number };
  tile(x: number, y: number): { terrain: string; height: number; road: number; occupant: number; flood: number; fertility: number } | null;
  /**
   * Renders one frame now (the page also renders by itself). `alpha` places it between the
   * last two ticks: 0 is the tick before, 1 (default) the current one.
   */
  render(alpha?: number): void;
  /** Draws a row of every role and errand at a tile in place of everybody; null ends it. */
  setLineUp(tile: { readonly x: number; readonly y: number } | null): void;
  /** People of the caller's choice in place of everybody, or a crowd to measure; null ends it. */
  setFigureStage(stage: FigureStage | null): void;
  /** A caravan of the caller's choice beside everybody; null ends it. */
  setCaravan(caravan: StagedCaravan | null): void;
  /** Rings a footprint like a message's "show" does; null takes the ring away. */
  markPlace(place: AreaRect | null): void;
  /** Outlines the terraces like a tool that needs level ground does. */
  setLevelLines(on: boolean): void;
  /** Shows a drawn plot of a kind with the simulation's verdict, like the plot tool, or takes it away with null. */
  setPlot(building: string | null, x0?: number, y0?: number, x1?: number, y1?: number): string | null;
  personAt(clientX: number, clientY: number): PersonHit | null;
  /** Who is on a plot now, what they do and what their tile looks like. */
  peopleOnPlots(): ReturnType<GameView["peopleOnPlots"]>;
  /** The signs over buildings as they are on the screen now. */
  signs(): readonly SignOnScreen[];
  /** Facts about the building on a tile, for pictures of its states. */
  building(x: number, y: number): { residents: number; arriving: number; tier: number; waterLevel: number; report: string | null; stock: number; id: number } | null;
  /** Fires and homes in want for a picture; null without `staged=1`. */
  readonly staged: StagedTroubles | null;
  stats(): GameViewStats;
  info(): GameViewInfo;
  state(): {
    tick: number;
    date: { year: number; month: number; day: number };
    levelFp: number;
    lowWaterLevel: number;
    floodStrength: number;
    buildings: number;
    walkers: number;
    hash: number;
    mapWidth: number;
    mapHeight: number;
  };
}

declare global {
  interface Window {
    __devGame: DevGameHandle;
  }
}

function numberParam(search: URLSearchParams, name: string, fallback: number): number {
  const text = search.get(name);
  const value = text === null || text === "" ? Number.NaN : Number(text);
  return Number.isFinite(value) ? value : fallback;
}

export async function startDevGame(params: SpikeParams): Promise<void> {
  const search = new URLSearchParams(window.location.search);
  const seed = numberParam(search, "seed", 10) | 0;
  let speed = Math.max(0, numberParam(search, "speed", 1));
  const tool = search.get("tool");

  // Until the page is ready the handle only reports state and errors.
  const pending = { ready: false, error: null, seed } as DevGameHandle;
  window.__devGame = pending;

  const canvas = document.getElementById("view");
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("Canvas #view is missing.");
  }
  if (params.size) {
    canvas.style.width = `${String(params.size.width)}px`;
    canvas.style.height = `${String(params.size.height)}px`;
  }

  // The map: generated here from the mission's parameters; the frozen map file replaces this
  // when missions are loaded for real.
  const spec = parseMissionMapSpec(JSON.parse(missionMapText) as unknown);
  const { map } = generateMap({ id: spec.mapId, nameKey: spec.nameKey, seed, params: spec.generator });
  const content = contentForMap(loadBaseContent(), map);
  const mission = content.missions[0];
  if (!mission) {
    throw new Error("The content has no mission.");
  }
  // Staged pictures need a whole street at once, more than the purse of a new town pays for.
  const forPictures = search.get("staged") === "1";
  const sim = createSim(content, toSimMapDoc(map), forPictures ? { ...mission, startFunds: STAGED_FUNDS } : mission, seed);
  const kit = await loadGameKit("./kit/", modelFilesFor(content));

  const staged = forPictures ? createStagedTroubles(sim.view, content) : null;
  const view: GameView = createGameView(canvas, {
    view: staged?.view ?? sim.view,
    lightFires: search.get("fires") === "light",
    calm: search.get("fires") === "still",
    content,
    kit,
    decor: map.layers.decor ? { ids: map.decorIds, layer: map.layers.decor } : null,
    pixelRatio: Math.min(window.devicePixelRatio || 1, params.pixelRatioCap),
    scrollMode: params.scrollMode,
    // Dev check (API-X1): the view must leave the state hash alone.
    stateHash: () => sim.hash(),
  });
  if (params.fixedTime !== null) {
    view.setFixedTime(params.fixedTime);
  }
  // Start over the edge of the floodplain, where the first town will stand.
  const cam = (search.get("cam") ?? "").split(",").map((part) => (part === "" ? Number.NaN : Number(part)));
  view.setCamera({
    x: Number.isFinite(cam[0]) ? (cam[0] as number) : map.monument ? map.monument.x - 10 : map.width / 2,
    y: Number.isFinite(cam[1]) ? (cam[1] as number) : map.monument ? map.monument.y + 4 : map.height / 2,
    zoomStep: Number.isFinite(cam[2]) ? (cam[2] as number) : 1,
    headingDeg: Number.isFinite(cam[3]) ? (cam[3] as number) : 315,
  });
  window.addEventListener("resize", () => {
    view.resize();
  });
  // The page's box can change without the window doing so (a phone's browser bars, an
  // on-screen keyboard): the canvas has a new size then, and the view is resized the same way.
  pageBox().onChange(() => {
    view.resize();
  });

  const stepOnce = (rejected: Rejection[] | null): void => {
    const result = sim.step();
    view.sync(staged === null ? result.events : [...result.events, ...staged.step()]);
    if (rejected) rejected.push(...result.rejected);
  };
  const applyNow = (): readonly Rejection[] => {
    const result = sim.applyCommands();
    view.sync(staged === null ? result.events : [...result.events, ...staged.step()]);
    return result.rejected;
  };

  // ---------------------------------------------------------------- temporary loop
  const tickMs = content.calendar.tickMs;
  let accumulator = 0;
  let last = performance.now();
  let failed = false;
  const overlay = params.overlay ? document.getElementById("overlay") : null;
  let overlayAt = 0;
  const frame = (): void => {
    if (failed) {
      return;
    }
    try {
      const now = performance.now();
      accumulator += Math.min(now - last, 250) * speed;
      last = now;
      let steps = 0;
      while (accumulator >= tickMs && steps < MAX_STEPS_PER_FRAME) {
        stepOnce(null);
        accumulator -= tickMs;
        steps++;
      }
      if (accumulator >= tickMs) {
        accumulator = 0;
      }
      if (speed === 0 && sim.view.pendingCommands > 0) {
        applyNow();
      }
      view.render(speed === 0 ? 1 : accumulator / tickMs);
      if (overlay && now - overlayAt > 250) {
        overlayAt = now;
        overlay.hidden = false;
        overlay.textContent = overlayText();
      }
    } catch (error) {
      failed = true;
      handle.error = error instanceof Error ? error.message : String(error);
      console.error(error);
      return;
    }
    requestAnimationFrame(frame);
  };
  // ---------------------------------------------------------------- end of temporary loop

  const overlayText = (): string => {
    const stats = view.stats;
    const date = sim.view.date();
    return [
      `map ${map.id} seed ${String(seed)}  ${String(map.width)}x${String(map.height)}  speed ${String(speed)}x`,
      `tick ${String(sim.view.tick)}  year ${String(date.yearIndex + 1)} month ${String(date.monthIndex + 1)} day ${String(date.dayIndex + 1)}`,
      `water ${stats.waterLevelSteps.toFixed(2)} steps (low ${String(sim.view.flood.lowWaterLevel)})  flood ${sim.view.flood.strengths[sim.view.flood.strength]?.id ?? "none"}`,
      `draw calls ${String(stats.drawCalls)}  meshes ${String(stats.activeMeshes)}  triangles ${String(stats.triangles)}`,
      `buildings ${String(stats.buildings)} (${String(stats.buildingInstances)} instances of ${String(stats.buildingSourceMeshes)} meshes)  roads ${String(stats.roadInstances)}  props ${String(stats.propInstances)}  walkers ${String(stats.walkerInstances)}`,
      `ground texture: ${String(stats.textureUploads)} uploads, ${String(stats.texelsUploaded)} texels  buffer set-ups ${String(stats.thinInstanceSetBufferCalls)}`,
      `state hash checks ${String(stats.hashChecks)}, failed ${String(stats.hashFailures)}`,
      `camera ${stats.cameraX.toFixed(1)}, ${stats.cameraY.toFixed(1)}  zoom step ${String(stats.zoomStep)}  heading ${stats.headingDeg.toFixed(0)}`,
      tool ? `tool ${tool}: ${stats.ghostReason === "" ? "ok" : stats.ghostReason}` : "",
    ].join("\n");
  };

  const handle: DevGameHandle = {
    ready: false,
    error: null,
    seed,
    enqueue: (command) => sim.enqueue(command),
    apply: applyNow,
    step(ticks) {
      const rejected: Rejection[] = [];
      for (let i = 0; i < Math.max(0, Math.trunc(ticks)); i++) {
        stepOnce(rejected);
      }
      return { tick: sim.view.tick, rejected };
    },
    setSpeed(value) {
      speed = Math.max(0, value);
      accumulator = 0;
    },
    setCamera: (pose) => {
      view.setCamera(pose);
    },
    setGhost: (building, x = 0, y = 0) => view.setGhost(building === null ? null : { building, x, y }),
    canPlace: (building, x, y) => sim.view.canPlaceBuilding(building, x, y),
    pick: (clientX, clientY) => view.pickTile(clientX, clientY),
    tileToClient: (x, y) => view.tileToClient(x, y),
    tile(x, y) {
      const grid = sim.view.grid;
      if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) {
        return null;
      }
      const t = y * grid.width + x;
      return {
        terrain: content.terrain[grid.layers.terrain[t] ?? 0]?.id ?? "",
        height: grid.layers.height[t] ?? 0,
        road: grid.layers.road[t] ?? 0,
        occupant: grid.layers.occupant[t] ?? -1,
        flood: grid.layers.flood[t] ?? 0,
        fertility: grid.layers.fertility[t] ?? 0,
      };
    },
    render: (alpha = 1) => {
      view.render(alpha);
    },
    setLineUp: (tile) => {
      view.setLineUp(tile);
    },
    setFigureStage: (stage) => {
      view.setFigureStage(stage);
    },
    setCaravan: (caravan) => {
      view.setCaravan(caravan);
    },
    markPlace: (place) => {
      view.markPlace(place);
    },
    setLevelLines: (on) => {
      view.setLevelLines(on);
    },
    setPlot(building, x0 = 0, y0 = 0, x1 = 0, y1 = 0) {
      if (building === null) {
        view.setArea(null);
        return null;
      }
      const { reason } = sim.view.canPlacePlot(building, x0, y0, x1, y1);
      view.setArea([{ x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0) + 1, h: Math.abs(y1 - y0) + 1, allowed: reason === null, uneven: reason === "reject.building.uneven" }]);
      return reason;
    },
    personAt: (clientX, clientY) => view.personAt(clientX, clientY),
    peopleOnPlots: () => view.peopleOnPlots(),
    signs: () => view.signs.all(),
    building(x, y) {
      const { buildings } = sim.view;
      const id = sim.view.grid.layers.occupant[y * sim.view.grid.width + x] ?? -1;
      const slot = buildings.slotOf(id);
      if (slot < 0) return null;
      return {
        residents: buildings.residents[slot] ?? 0, arriving: buildings.arriving[slot] ?? 0, tier: buildings.tier[slot] ?? 0,
        waterLevel: sim.view.house(slot)?.waterLevel ?? 0, report: buildings.report(slot), stock: buildings.stockTotal(slot), id,
      };
    },
    staged,
    stats: () => ({ ...view.stats }),
    info: () => ({ ...view.info }),
    state() {
      const date = sim.view.date();
      return {
        tick: sim.view.tick,
        date: { year: date.yearIndex, month: date.monthIndex, day: date.dayIndex },
        levelFp: sim.view.flood.levelFp,
        lowWaterLevel: sim.view.flood.lowWaterLevel,
        floodStrength: sim.view.flood.strength,
        buildings: sim.view.buildings.count,
        walkers: sim.view.walkers.count,
        hash: sim.hash(),
        mapWidth: map.width,
        mapHeight: map.height,
      };
    },
  };
  window.__devGame = handle;

  if (tool) {
    // Hover shows the ghost; a click without a drag places the building.
    let downX = 0;
    let downY = 0;
    canvas.addEventListener("pointermove", (event) => {
      const tile = view.pickTile(event.clientX, event.clientY);
      view.setGhost(tile ? { building: tool, x: tile.x, y: tile.y } : null);
    });
    canvas.addEventListener("pointerdown", (event) => {
      downX = event.clientX;
      downY = event.clientY;
    });
    canvas.addEventListener("pointerup", (event) => {
      const tile = Math.hypot(event.clientX - downX, event.clientY - downY) < 4 ? view.pickTile(event.clientX, event.clientY) : null;
      if (tile) {
        sim.enqueue({ kind: "placeBuilding", building: tool, x: tile.x, y: tile.y });
      }
    });
  }

  await view.ready;
  handle.ready = true;
  requestAnimationFrame(frame);
}
