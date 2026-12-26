// `pnpm shot --figures`: the people of the game, one by one and in numbers. Opens the dev entry
// (`?debug=1&game=1`) on an empty valley that stands still and writes to `shots-out/`:
//
//   figures-sheet-<zoom>.png   every kind from the front, the side and the back, walking, and once
//                          more standing at what it does, at the default and the closest zoom step
//   figures-24px.png       every kind as small as 24 pixels, as the game draws it at the third step
//                          from the farthest, and four times enlarged
//   figures-strip-<zoom>.png   eight moments of one loop of each walk, on the spot, and of the work in the fields
//   figures-ground.png     eight moments of walking over the ground, from the knees down: a foot
//                          that stands should stay at its line
//   figures-beside-sheets.png   the figures at the closest step beside the design sheets that guided
//                          them (docs/planning/art/figure-sheets)
//   figures-crowd.png      300 people of every kind, as measured
//   figures-town-default.mp4, figures-town-close.mp4
//                          a small town at 1x, eight seconds each (with ffmpeg on the machine)
//
//   figures-river.png      a town at the edge of a wild flood: nobody in the water (`--river` alone)
//   figures-harvest.png    the ripe month of a small town: nobody in the standing grain (`--harvest` alone)
//
// It prints what 300 and 600 people cost at both steps: triangles, draw calls, and the
// processor's time to place them. Frame times are of software rendering: they say nothing
// about a real graphics card. `--no-clip`, `--measure-only` and `--pictures-only` leave parts out; `--clip-only` makes the clips alone.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { openPage, type BrowserPage, SCREENSHOT_TIMEOUT_MS } from "./browser.js";
import { GAME_SHOT_TOWN } from "./gameTown.js";
import { REPO_ROOT, SHOTS_OUT_DIR } from "./paths.js";

const WIDTH = 1280;
const HEIGHT = 800;
/** Open, level ground of the generated valley (the place of the game shots' line-up). */
const AT = { x: 68, y: 46 } as const;
const ZOOMS = [
  { name: "default", step: 2, pixelsPerTile: 36, enlarge: 2.6 },
  { name: "close", step: 5, pixelsPerTile: 120, enlarge: 1 },
] as const;
const STRIP_FRAMES = 8;
const FRAMES_TIMED = 120;
// At the heading of the pictures (315 degrees): the ways across the picture and towards the viewer, in tile terms.
const RIGHT = [Math.SQRT1_2, -Math.SQRT1_2] as const;
const DOWN = [Math.SQRT1_2, Math.SQRT1_2] as const;
/** The limits of the renderer's budget for a whole frame (REN-M8, REN-M9). */
const TRIANGLES_MAX = 600_000;
const DRAW_CALLS_MAX = 200;
/** Milliseconds the processor may take to place 300 people, in this sandbox. */
const PLACING_MAX = 4;

/** One figure as `setFigureStage` takes it, without a place. */
interface Who {
  readonly label: string;
  readonly kind: string;
  readonly loaded?: boolean;
  readonly carry?: string;
  readonly tier?: number;
  readonly look?: number;
  readonly bare?: boolean;
  readonly old?: boolean;
}

const folk = (label: string, carry: string, tier: number, look: number): Who => ({ label, kind: "townsperson", carry, tier, look });
const KINDS = Object.keys((JSON.parse(readFileSync(resolve(REPO_ROOT, "packages/content/data/figures.json"), "utf8")) as { kinds: object }).kinds);
const EVERYBODY: readonly Who[] = [
  ...KINDS.map((kind): Who => ({ label: kind.replace("_", " "), kind })),
  { label: "carter, empty", kind: "carter", loaded: false },
  { label: "buyer, empty", kind: "buyer", loaded: false },
  { ...folk("townsperson", "none", 1, 0.35), bare: true }, { ...folk("townswoman", "none", 1, 0.17), bare: true }, folk("townswoman, veil", "none", 2, 0.17), folk("fetching water, pole", "yokeFull", 2, 0.15), folk("fetching water, jar", "jarOnHead", 1, 0.9), folk("to the well", "jarInArms", 0, 0.5),
  folk("at the river", "jarDip", 0, 0.5), folk("to the stall", "basketInArms", 3, 0.6), folk("from the stall", "foodInArms", 1, 0.2), folk("hoeing", "hoeWork", 0, 0.8), folk("home from the harvest", "sheafInArms", 1, 0.05),
  folk("to the harvest", "sickle", 0, 0.8), folk("reaping", "sickleWork", 0, 0.8), folk("gathering sheaves", "sheafWork", 1, 0.05),
  { ...folk("old man", "stick", 1, 0.17), old: true }, { ...folk("old woman", "stick", 2, 0.35), old: true }, { ...folk("old man, sitting", "stickSit", 2, 0.17), old: true }, { ...folk("old woman, sitting", "stickSit", 1, 0.35), old: true },
  { label: "child", kind: "child", tier: 1, look: 0.4 },
];
/** The walks of the strips: one of every way of carrying. */
const WALKS: readonly Who[] = [
  folk("free", "none", 1, 0.35), { ...folk("stick (old)", "stick", 1, 0.17), old: true }, { label: "staff (warden)", kind: "warden" }, { label: "tray (vendor)", kind: "vendor" }, { label: "cart (carter)", kind: "carter" },
  folk("pole", "yokeFull", 2, 0.15), folk("on the head", "jarOnHead", 1, 0.9), { label: "shoulder (field hand)", kind: "field_hand" }, folk("in both arms", "foodInArms", 1, 0.2), { label: "child", kind: "child", look: 0.4 },
  { label: "great jars (water carrier)", kind: "water_carrier" }, { label: "herbs (healer)", kind: "healer" }, { label: "ladder (mender)", kind: "mender" }, { label: "cords (reckoner)", kind: "reckoner" },
];
/** The work of the strips: on the spot, seen from the front and from behind. */
const WORKS: readonly Who[] = [folk("hoeing", "hoeWork", 0, 0.8), folk("reaping", "sickleWork", 0, 0.8), folk("gathering sheaves", "sheafWork", 1, 0.05)];

/** Where a kind stands on the design sheets: the file and the piece of its 1024 pixels, left, top, right, bottom. */
type Piece = readonly [file: string, x0: number, y0: number, x1: number, y1: number];
const ON_SHEETS: readonly { readonly label: string; readonly pieces: readonly Piece[] }[] = [
  { label: "townsperson", pieces: [["01-turnaround-a", 20, 205, 490, 835]] },
  { label: "townswoman", pieces: [["01-turnaround-b", 30, 240, 490, 815]] },
  { label: "fetching water, pole", pieces: [["02-market-a", 0, 400, 260, 805], ["04-street-b", 350, 165, 510, 320]] },
  { label: "warden", pieces: [["02-market-a", 240, 210, 440, 805], ["04-street-b", 525, 125, 695, 330]] },
  { label: "vendor", pieces: [["02-market-a", 420, 405, 630, 805], ["04-street-b", 200, 440, 340, 620]] },
  { label: "carter", pieces: [["02-market-a", 605, 405, 855, 805], ["04-street-b", 340, 405, 530, 620]] },
  { label: "buyer", pieces: [["02-market-a", 825, 320, 1024, 805], ["04-street-b", 555, 440, 690, 625]] },
  { label: "field hand", pieces: [["03-trades-family-a", 0, 325, 205, 750], ["04-street-b", 685, 420, 830, 615]] },
  { label: "migrant family", pieces: [["03-trades-family-a", 685, 335, 1024, 750]] },
];
const SHEETS_DIR = resolve(REPO_ROOT, "docs/planning/art/figure-sheets");

interface Clip {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
interface Cell {
  readonly caption: string;
  readonly image: string;
  readonly width: number;
  readonly grid?: number;
  /** Shows only this piece of the picture, `width` wide. */
  readonly piece?: Piece;
}

/** The markup of a cell's picture. */
function pictureOf(cell: Cell): string {
  if (cell.piece === undefined) return `<img src="${cell.image}" width="${String(cell.width)}">`;
  const [, x0, y0, x1, y1] = cell.piece;
  const scale = cell.width / (x1 - x0);
  return `<div style="width:${String(cell.width)}px;height:${String((y1 - y0) * scale)}px;background:url(${cell.image}) ${String(-x0 * scale)}px ${String(-y0 * scale)}px / ${String(1024 * scale)}px"></div>`;
}

async function call<T>(page: BrowserPage, expression: string): Promise<T> {
  return (await page.evaluate(`JSON.parse(JSON.stringify(${expression} ?? null))`)) as T;
}

async function settle(page: BrowserPage, frames = 2): Promise<void> {
  const frame = await call<number>(page, "window.__devGame.stats().frame");
  await page.waitForFunction(`window.__devGame.stats().frame >= ${String(frame + frames)} || window.__devGame.error`, undefined, { timeout: 120_000 });
}

async function stage(page: BrowserPage, request: unknown): Promise<void> {
  await page.evaluate(`window.__devGame.setFigureStage(${JSON.stringify(request)})`);
  await settle(page);
}

async function camera(page: BrowserPage, x: number, y: number, zoomStep: number): Promise<void> {
  await page.evaluate(`window.__devGame.setCamera(${JSON.stringify({ x, y, zoomStep, headingDeg: 315 })})`);
  await settle(page, 6);
}

async function save(page: BrowserPage, name: string): Promise<void> {
  const file = resolve(SHOTS_OUT_DIR, `${name}.png`);
  writeFileSync(file, await page.screenshot({ timeout: SCREENSHOT_TIMEOUT_MS }));
  console.log(file);
}

async function shot(page: BrowserPage, clip: Clip): Promise<string> {
  return `data:image/png;base64,${Buffer.from(await page.screenshot({ clip, timeout: SCREENSHOT_TIMEOUT_MS })).toString("base64")}`;
}

/** A sheet of pictures with words, drawn by the browser and saved as one picture. */
async function sheet(page: BrowserPage, name: string, title: string, note: string, rows: readonly { readonly label: string; readonly cells: readonly Cell[] }[]): Promise<void> {
  const html = `<!doctype html><meta charset="utf-8"><style>
    body { margin: 0; padding: 20px 24px; background: #f4efe2; color: #2c241d; font: 15px/1.35 system-ui, sans-serif; width: max-content; }
    h1 { font-size: 20px; margin: 0 0 4px; } p { margin: 0 0 14px; max-width: 1100px; color: #5a4c3e; }
    .row { display: flex; align-items: flex-end; gap: 14px; margin-bottom: 16px; }
    .label { width: 150px; font-weight: 600; align-self: center; }
    figure { margin: 0; } figcaption { font-size: 12.5px; color: #5a4c3e; padding-top: 3px; text-align: center; }
    .pic { position: relative; } .grid { position: absolute; inset: 0; background-image: linear-gradient(to right, rgba(44, 36, 29, 0.28) 1px, transparent 1px); }
    img { display: block; border: 1px solid #cdbf9f; border-radius: 3px; image-rendering: auto; }
  </style><h1>${title}</h1><p>${note}</p>${rows
    .map((row) => `<div class="row"><div class="label">${row.label}</div>${row.cells.map((cell) => `<figure><div class="pic">${pictureOf(cell)}${cell.grid === undefined ? "" : `<div class="grid" style="background-size:${cell.grid.toFixed(2)}px 100%"></div>`}</div><figcaption>${cell.caption}</figcaption></figure>`).join("")}</div>`)
    .join("")}`;
  await page.setContent(html, { waitUntil: "load" });
  const png = await page.screenshot({ fullPage: true, timeout: SCREENSHOT_TIMEOUT_MS });
  const file = resolve(SHOTS_OUT_DIR, `${name}.png`);
  writeFileSync(file, png);
  console.log(file);
}

const personAt = (who: Who, across: number, down: number, face: readonly [number, number], walking: boolean, phase: number): unknown => ({
  kind: who.kind, loaded: who.loaded, carry: who.carry, tier: who.tier, look: who.look, bare: who.bare, old: who.old, walking, phase, faceX: face[0], faceY: face[1],
  x: AT.x + 0.5 + RIGHT[0] * across + DOWN[0] * down, y: AT.y + 0.5 + RIGHT[1] * across + DOWN[1] * down,
});

async function pictures(page: BrowserPage): Promise<void> {
  const sheets: { name: string; title: string; note: string; rows: { label: string; cells: Cell[] }[] }[] = [];
  const tileToClient = (across: number, down: number): Promise<{ x: number; y: number }> =>
    call(page, `window.__devGame.tileToClient(${String(AT.x + RIGHT[0] * across + DOWN[0] * down)}, ${String(AT.y + RIGHT[1] * across + DOWN[1] * down)})`);
  /** The piece of the picture round a figure: `wide` and `tall` in heights of an adult, `under` of it below the feet. */
  const round = async (across: number, down: number, unit: number, wide: number, tall: number, under: number): Promise<Clip> => {
    const at = await tileToClient(across, down);
    return { x: at.x - (wide / 2) * unit, y: at.y - (tall - under) * unit, width: wide * unit, height: tall * unit };
  };

  for (const zoom of ZOOMS) {
    await stage(page, { people: [] });
    await camera(page, AT.x + 0.5, AT.y + 0.5, zoom.step);
    const adult = (await call<{ figurePixels: number }>(page, "window.__devGame.stats()")).figurePixels / zoom.pixelsPerTile / Math.sin((55 * Math.PI) / 180);
    const unit = adult * zoom.pixelsPerTile;

    // ---- Every kind: three sides and its work. Four of a kind stand far apart; one picture for each kind.
    const views: readonly { readonly caption: string; readonly face: readonly [number, number]; readonly walking: boolean }[] = [
      { caption: "front", face: DOWN, walking: true }, { caption: "side", face: RIGHT, walking: true }, { caption: "back", face: [-DOWN[0], -DOWN[1]], walking: true },
      { caption: "standing", face: [0, 1], walking: false },
    ];
    const rows: { label: string; cells: Cell[] }[] = [];
    const apart = 3.3 * adult;
    for (const who of EVERYBODY) {
      await stage(page, { people: views.map((view, i) => personAt(who, (i - 1.5) * apart, 0, view.face, view.walking, view.walking ? 0.12 : 0.45)) });
      const cells: Cell[] = [];
      for (const [i, view] of views.entries()) {
        const clip = await round((i - 1.5) * apart, 0, unit, 3.2, 2.55, 0.75);
        cells.push({ caption: view.caption, image: await shot(page, clip), width: Math.round(clip.width * zoom.enlarge) });
      }
      rows.push({ label: who.label, cells });
    }
    sheets.push({
      name: `figures-sheet-${zoom.name}`, title: `The people, ${zoom.name === "default" ? "default" : "closest"} zoom step`,
      note: `As the game draws them${zoom.enlarge === 1 ? "" : `, ${String(zoom.enlarge)} times enlarged`}. The first three walk; the last one stands at what the kind does.`, rows,
    });

    if (zoom.name === "close" && existsSync(SHEETS_DIR)) {
      sheets.push({
        name: "figures-beside-sheets", title: "The figures beside the design sheets",
        note: "Left: pieces of the project's own design sheets, the guide. Right: the game's figures at the closest zoom step, a quarter enlarged, from the game's camera.",
        rows: ON_SHEETS.map(({ label, pieces }) => ({
          label,
          cells: [
            ...pieces.map((piece): Cell => ({ caption: piece[0], image: `data:image/jpeg;base64,${readFileSync(resolve(SHEETS_DIR, `${piece[0]}.jpg`)).toString("base64")}`, width: Math.round((230 * (piece[3] - piece[1])) / (piece[4] - piece[2])), piece })),
            ...(rows.find((row) => row.label === label)?.cells ?? []).map((cell) => ({ ...cell, width: Math.round(cell.width * 1.25) })),
          ],
        })),
      });
    }

    // ---- The walks in eight moments.
    const strips: { label: string; cells: Cell[] }[] = [];
    const between = 1.35 * adult;
    for (const who of WALKS) {
      await stage(page, { people: Array.from({ length: STRIP_FRAMES }, (_, i) => personAt(who, (i - (STRIP_FRAMES - 1) / 2) * between, 0, [0.96, -0.28], true, i / STRIP_FRAMES)) });
      const clip = await round(0, 0, unit, STRIP_FRAMES * 1.35 + 0.6, 2.1, 0.45);
      const inside = { ...clip, x: Math.max(0, clip.x), width: Math.min(WIDTH - Math.max(0, clip.x), clip.width) };
      strips.push({ label: who.label, cells: [{ caption: "", image: await shot(page, inside), width: Math.round(inside.width * zoom.enlarge) }] });
    }
    for (const who of WORKS) {
      for (const [side, face] of [["from the front", [0, 1]], ["from behind", [0, -1]]] as const) {
        await stage(page, { people: Array.from({ length: STRIP_FRAMES }, (_, i) => personAt(who, (i - (STRIP_FRAMES - 1) / 2) * between, 0, face, false, i / STRIP_FRAMES)) });
        const clip = await round(0, 0, unit, STRIP_FRAMES * 1.35 + 0.6, 2.1, 0.75);
        const inside = { ...clip, x: Math.max(0, clip.x), width: Math.min(WIDTH - Math.max(0, clip.x), clip.width) };
        strips.push({ label: `${who.label}, ${side}`, cells: [{ caption: "", image: await shot(page, inside), width: Math.round(inside.width * zoom.enlarge) }] });
      }
    }
    sheets.push({
      name: `figures-strip-${zoom.name}`, title: `One loop of each walk in eight moments, ${zoom.name === "default" ? "default" : "closest"} zoom step`,
      note: "On the spot, from left to right. The left foot lands at the first moment, the right one at the fifth. Below them the work of the fields: who does it stands.", rows: strips,
    });

    // ---- Over the ground, from near: the same piece of ground in eight moments.
    if (zoom.name === "close") {
      const ground: { label: string; cells: Cell[] }[] = [];
      const step = 0.055;
      for (const who of [WALKS[0], WALKS[1], WALKS[4], WALKS[8]]) {
        if (who === undefined) continue;
        const cells: Cell[] = [];
        const size = who.kind === "child" ? 0.64 : 1;
        const stride = (who.kind === "child" ? 1.1 : who.carry === "yokeFull" ? 0.6 : 0.64) * adult * size;
        for (let i = 0; i < STRIP_FRAMES; i++) {
          const across = i * step;
          await stage(page, { people: [personAt(who, across, 0, RIGHT, true, 0.05 + across / stride)] });
          const clip = await round(0.2, 0, unit, 1.5 * size, 0.8 * size, 0.2 * size);
          cells.push({ caption: `+${across.toFixed(2)} tile`, image: await shot(page, clip), width: 190, grid: ((zoom.pixelsPerTile * 0.1) / clip.width) * 190 });
        }
        ground.push({ label: who.label, cells });
      }
      sheets.push({
        name: "figures-ground", title: "Feet on the ground, closest zoom step",
        note: "The figures walk to the right. Every picture of a row shows the same piece of ground, and the fine lines are fixed to it, a tenth of a tile apart: a foot that stands stays at its line while the body moves on. (All townspeople differ a little in size, so the marks are true to a few hundredths.)", rows: ground,
      });
    }
  }

  // ---- As small as 24 pixels.
  await camera(page, AT.x + 0.5, AT.y + 0.5, 1);
  const spacing = 1.75;
  const rows = Math.ceil(EVERYBODY.length / 9);
  const place = (i: number): readonly [number, number] => [((i % 9) - 4) * spacing * 1.3, (Math.floor(i / 9) - (rows - 1) / 2) * 3.4];
  await stage(page, { people: EVERYBODY.map((who, i) => personAt(who, ...place(i), DOWN, true, (i * 0.31) % 1)) });
  const small = { x: WIDTH / 2 - 260, y: HEIGHT / 2 - 10 - rows * 38, width: 520, height: rows * 76 };
  const image = await shot(page, small);
  sheets.push({ name: "figures-24px", title: "Every kind at 24 pixels per tile", note: EVERYBODY.map((who) => who.label).join(", "), rows: [{ label: "as drawn", cells: [{ caption: "", image, width: 520 }] }, { label: "enlarged", cells: [{ caption: "", image, width: 1560 }] }] });

  await stage(page, { crowd: 300, x: AT.x - 8, y: AT.y - 4 });
  await camera(page, AT.x, AT.y, 2);
  await save(page, "figures-crowd");
  await stage(page, null);
  for (const made of sheets) await sheet(page, made.name, made.title, made.note, made.rows);
}

/** What drawing so many people costs, averaged over some frames with the crowd walking. */
async function measure(page: BrowserPage, problems: string[]): Promise<void> {
  interface Sums { readonly peopleMs: number; readonly cpuFrameMs: number; readonly drawCalls: number; readonly triangles: number; readonly figures: number }
  for (const [name, step] of [["farthest", 0], ["default", 2], ["closest", 5]] as const) {
    let bare: Sums | null = null;
    for (const crowd of [0, 300, 600]) {
      await stage(page, { crowd, x: AT.x - 8, y: AT.y - 8 });
      await camera(page, AT.x, AT.y, step);
      const sums = await call<Sums>(page, `(() => {
        const g = window.__devGame;
        const sums = { peopleMs: 0, cpuFrameMs: 0, drawCalls: 0, triangles: 0, figures: 0 };
        for (let i = -20; i < ${String(FRAMES_TIMED)}; i++) {
          g.render(((i + 20) % 10) / 10);
          const s = g.stats();
          if (i >= 0) for (const key of Object.keys(sums)) sums[key] += s[key] / ${String(FRAMES_TIMED)};
        }
        return sums;
      })()`);
      bare ??= sums;
      console.log(
        `  ${name}, ${String(crowd)} people: ${sums.triangles.toFixed(0)} triangles (people ${(sums.triangles - bare.triangles).toFixed(0)}), ${sums.drawCalls.toFixed(0)} draw calls (people ${(sums.drawCalls - bare.drawCalls).toFixed(0)}), placing them ${sums.peopleMs.toFixed(3)} ms, frame on the processor ${sums.cpuFrameMs.toFixed(2)} ms (without people ${bare.cpuFrameMs.toFixed(2)})`,
      );
      if (sums.figures !== crowd) problems.push(`${name}: ${String(sums.figures)} figures drawn, ${String(crowd)} asked`);
      if (sums.triangles > TRIANGLES_MAX) problems.push(`${name}, ${String(crowd)} people: over the triangle budget`);
      if (sums.drawCalls > DRAW_CALLS_MAX) problems.push(`${name}, ${String(crowd)} people: over the draw call budget`);
      if (crowd === 300 && sums.peopleMs > PLACING_MAX) problems.push(`${name}: placing 300 people takes ${sums.peopleMs.toFixed(2)} ms`);
    }
  }
  await stage(page, null);
}

/** Eight seconds of a small town at 1x: every frame is worked out, not filmed, so the pace is right however slow the machine is. */
async function film(page: BrowserPage, problems: string[]): Promise<void> {
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
  } catch {
    console.log("  no ffmpeg on this machine: no film");
    return;
  }
  const refused = await call<unknown[]>(page, `(() => { const g = window.__devGame; ${JSON.stringify(GAME_SHOT_TOWN)}.forEach((command) => g.enqueue(command)); return g.apply(); })()`);
  if (refused.length > 0) problems.push(`the town of the film was refused: ${JSON.stringify(refused[0])}`);
  // Until a good many people are out, with a frame now and then so that the view keeps up.
  await page.evaluate("(() => { const g = window.__devGame; for (let i = 0; i < 90; i++) { g.step(100); if (i % 10 === 0) g.render(1); } })()");
  const FPS = 25;
  for (const [name, at] of [["default", { x: 57, y: 37, zoomStep: 2 }], ["close", { x: 57.5, y: 36.5, zoomStep: 5 }]] as const) {
    await camera(page, at.x, at.y, at.zoomStep);
    const folder = mkdtempSync(join(tmpdir(), "figures-"));
    try {
      const frames = await call<string[]>(page, `(() => {
        const g = window.__devGame;
        const canvas = document.querySelector("canvas");
        const out = [];
        let done = 0;
        for (let i = 0; i < ${String(FPS * 8)}; i++) {
          const time = (i * 10) / ${String(FPS)};
          while (done < Math.floor(time) + 1) { g.step(1); done++; }
          g.render(time - Math.floor(time));
          out.push(canvas.toDataURL("image/jpeg", 0.92).slice(23));
        }
        return out;
      })()`);
      frames.forEach((frame, i) => {
        writeFileSync(join(folder, `${String(i).padStart(4, "0")}.jpg`), Buffer.from(frame, "base64"));
      });
      const file = resolve(SHOTS_OUT_DIR, `figures-town-${name}.mp4`);
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(folder, "%04d.jpg"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", file]);
      const { figures, townspeople, walkerInstances } = await call<Record<string, number>>(page, "window.__devGame.stats()");
      console.log(`${file}\n  ${String(frames.length)} frames, ${String(figures)} figures (${String(walkerInstances)} walkers, ${String(townspeople)} townspeople)`);
    } finally {
      rmSync(folder, { recursive: true });
    }
  }
}

/** The first tick of the month in which the crop stands ripe, in the first year, and the days of it that are looked at. */
const RIPE_FROM = 6 * 960;
const RIPE_DAYS = [4, 9, 14, 19, 23] as const;
const TICKS_PER_DAY = 40;

async function stepTo(page: BrowserPage, tick: number): Promise<void> {
  await page.evaluate(`(() => { const g = window.__devGame; let now = g.step(0).tick; while (now < ${String(tick)}) now = g.step(Math.min(${String(tick)} - now, 100)).tick; })()`);
}

/** The harvest of a small town: a picture on some days of the ripe month, and nobody in the standing grain on any of them. */
async function harvest(page: BrowserPage, problems: string[]): Promise<void> {
  const refused = await call<unknown[]>(page, `(() => { const g = window.__devGame; ${JSON.stringify(GAME_SHOT_TOWN)}.forEach((command) => g.enqueue(command)); return g.apply(); })()`);
  if (refused.length > 0) problems.push(`the town of the harvest was refused: ${JSON.stringify(refused[0])}`);
  const cells: Cell[] = [];
  let reapers = 0;
  for (const day of RIPE_DAYS) {
    const tick = RIPE_FROM + day * TICKS_PER_DAY + TICKS_PER_DAY / 2;
    await stepTo(page, tick);
    await camera(page, 42.5, 37.5, 4);
    const people = await call<{ x: number; y: number; doing: string; model: string }[]>(page, "window.__devGame.peopleOnPlots()");
    for (const { x, y, doing, model } of people) {
      if (doing === "reap") reapers++;
      if (model.endsWith("flood_plot_ripe")) problems.push(`tick ${String(tick)}: somebody (${doing}) stands in the ripe grain at ${x.toFixed(2)}, ${y.toFixed(2)}`);
    }
    cells.push({ caption: `day ${String(day + 1)}, ${String(people.length)} on the plots`, image: await shot(page, { x: WIDTH / 2 - 240, y: HEIGHT / 2 - 200, width: 480, height: 400 }), width: 480 });
  }
  if (reapers === 0) problems.push("nobody reaps in the ripe month");
  await sheet(page, "figures-harvest", "The harvest, day by day", "The month before the harvest. The field is cut from the side of the road, and who reaps stands on cut ground before the grain.", [{ label: "the ripe month", cells }]);
}

/**
 * People on the plain while the flood of a wild year stands at the height of the plain's edge: the
 * moments at which figures once stood in the water out of nowhere, or were gone at once (map seed 10, 2026-12-24).
 */
async function river(page: BrowserPage, suffix: string): Promise<void> {
  const commands: unknown[] = [{ kind: "placeRoad", road: "road_dirt", path: Array.from({ length: 34 }, (_, i) => [24 + i, 36]).flat() }];
  // Every second offer is refused, as two buildings cannot share ground: the rest is the town.
  for (const y of [34, 37]) for (let x = 45; x < 57; x++) commands.push({ kind: "placeBuilding", building: "house_lot", x, y });
  for (const y of [34, 37]) for (let x = 26; x < 45; x++) commands.push({ kind: "placeBuilding", building: "flood_plot", x, y });
  await page.evaluate(`(() => { const g = window.__devGame; ${JSON.stringify(commands)}.forEach((command) => g.enqueue(command)); g.apply(); })()`);
  const rows: { label: string; cells: Cell[] }[] = [];
  for (const [label, from, by] of [["a household loses a member who is on the way home: they fade", 5_756, 2], ["the water leaves the edge of the plain", 21_076, 4]] as const) {
    await stepTo(page, from);
    await camera(page, 47, 36.5, 4);
    const cells: Cell[] = [];
    for (let i = 0; i < 5; i++) {
      await stepTo(page, from + i * by);
      await settle(page);
      cells.push({ caption: `tick ${String(from + i * by)}`, image: await shot(page, { x: WIDTH / 2 - 240, y: HEIGHT / 2 - 200, width: 480, height: 400 }), width: 480 });
    }
    rows.push({ label, cells });
  }
  await sheet(page, `figures-river${suffix}`, "People at the edge of the flood", "The same ticks of the same town. Nobody may stand in water, and nobody may be gone from one moment to the next.", rows);
}

export async function runFigureShots(args: ReadonlyMap<string, string>): Promise<boolean> {
  mkdirSync(SHOTS_OUT_DIR, { recursive: true });
  const problems: string[] = [];
  let rebuild = !args.has("no-build");
  const run = async (what: (page: BrowserPage) => Promise<void>, deviceScaleFactor: number, dpr: string): Promise<void> => {
    const session = await openPage(
      {
        url: args.get("url") ?? null, rebuild, width: WIDTH, height: HEIGHT,
        query: `debug=1&game=1&seed=10&speed=0&time=12&size=${String(WIDTH)}x${String(HEIGHT)}&dpr=${dpr}&overlay=0&sw=0`,
        gpu: args.has("gpu"), headed: args.has("headed"), channel: args.get("channel") ?? null, readyTimeoutMs: 120_000, deviceScaleFactor,
      },
      "__devGame",
      "The game view",
    );
    rebuild = false;
    try {
      await session.page.mouse.move(2, 2);
      await session.page.evaluate("window.__devGame.setGhost(null)");
      await what(session.page);
      const end = await call<Record<string, number>>(session.page, "window.__devGame.stats()");
      if ((end["hashChecks"] ?? 0) === 0 || end["hashFailures"] !== 0) problems.push("the view changed simulation state, or the hash check did not run");
      const error = await call<string | null>(session.page, "window.__devGame.error");
      if (error !== null) problems.push(`page error: ${error}`);
      if (session.consoleErrors.length > 0) problems.push(`console errors: ${session.consoleErrors.join(" | ")}`);
    } catch (error) {
      problems.push(error instanceof Error ? error.message : String(error));
    } finally {
      await session.close();
    }
  };
  if (args.has("river")) {
    await run((page) => river(page, args.get("river") === "true" ? "" : `-${args.get("river") ?? ""}`), 1, "1");
    for (const problem of problems) console.error(`problem: ${problem}`);
    return problems.length === 0;
  }
  if (args.has("harvest")) {
    await run((page) => harvest(page, problems), 1, "1");
    for (const problem of problems) console.error(`problem: ${problem}`);
    return problems.length === 0;
  }
  if (args.has("clip-only")) {
    await run((page) => film(page, problems), 1, "1");
    for (const problem of problems) console.error(`problem: ${problem}`);
    return problems.length === 0;
  }
  // Pictures at two device pixels per CSS pixel with the game's own cap of 1.5 render pixels, as on a laptop.
  if (!args.has("measure-only")) await run(pictures, 2, "1.5");
  if (!args.has("measure-only")) await run((page) => river(page, ""), 1, "1");
  if (!args.has("measure-only")) await run((page) => harvest(page, problems), 1, "1");
  if (!args.has("pictures-only")) await run((page) => measure(page, problems), 1, "1");
  if (!args.has("no-clip") && !args.has("measure-only") && !args.has("pictures-only")) await run((page) => film(page, problems), 1, "1");
  for (const problem of problems) console.error(`problem: ${problem}`);
  return problems.length === 0;
}
