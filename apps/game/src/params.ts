// URL parameters of the spike page and the dev entries (the game's own are in pageMode.ts).
// They count beside `debug=1` only; without it the page is the game, and of these `sw` alone is
// read. Everything the harness needs is set from the address, so that a screenshot or a
// measurement run is fully described by one link, for example `?debug=1&scene=base&run=full`.
//
//   scene=base|stress     which scene description to load (default base)
//   run=short|full|soak   play the camera path and measure: about 10 s, 60 s, or 15 min
//   soak=<seconds>        length of the soak run (default 900)
//   time=<seconds>        freeze render time at this value
//   paused=1              freeze render time at 0 (same as time=0)
//   cam=gx,gy,zoom,deg    fixed camera pose
//   dpr=<number>          cap for the device pixel ratio (default 1.5)
//   size=<w>x<h>          fixed canvas size in CSS pixels (default: the window)
//   overlay=0|1           dev statistics overlay (default 1)
//   scroll=zoom|pan       what a two-finger scroll does (default zoom)
//   lineup=1              walker check row at the screenshot target
//   add=<n>               dev check: add n building copies at run time after loading
//   kit=1|closeup         1: five of the 20 building meshes come from the built kit models
//                         (`pnpm assets`); closeup: the same, plus one copy of each in the
//                         empty block with walkers beside them, and the camera on that corner
//   game=1                the game view on a real simulation instead of the spike scene; its own
//                         parameters (seed, speed, tool, cam) are listed in devGame.ts
//   save=1|only           dev save panel of the S3 spike (savePanel.ts); only: without the 3D view
//   sw=0                  do not register the service worker (screenshot and measurement runs)

import type { CameraPose, ScrollMode } from "@rc/render-babylon/spike";

export type RunMode = "none" | "short" | "full" | "soak";

export interface SpikeParams {
  readonly scene: "base" | "stress";
  readonly run: RunMode;
  readonly soakSeconds: number;
  readonly fixedTime: number | null;
  readonly camera: CameraPose | null;
  readonly pixelRatioCap: number;
  readonly size: { readonly width: number; readonly height: number } | null;
  readonly overlay: boolean;
  readonly scrollMode: ScrollMode;
  readonly lineup: boolean;
  readonly add: number;
  readonly kit: "off" | "models" | "closeup";
  /** The game view dev entry (`devGame.ts`) instead of the spike scene. */
  readonly game: boolean;
  readonly save: "off" | "panel" | "only";
  readonly serviceWorker: boolean;
}

function finite(text: string | null | undefined): number | null {
  if (text === null || text === undefined || text === "") {
    return null;
  }
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

export function readParams(search: string): SpikeParams {
  const params = new URLSearchParams(search);
  const run = params.get("run");
  const time = finite(params.get("time"));
  const cam = (params.get("cam") ?? "").split(",").map((part) => finite(part));
  const [gx, gy, zoom, headingDeg] = cam;
  const size = /^(\d+)x(\d+)$/.exec(params.get("size") ?? "");
  return {
    scene: params.get("scene") === "stress" ? "stress" : "base",
    run: run === "short" || run === "full" || run === "soak" ? run : "none",
    soakSeconds: finite(params.get("soak")) ?? 900,
    fixedTime: time ?? (params.get("paused") === "1" ? 0 : null),
    camera:
      typeof gx === "number" && typeof gy === "number" && typeof zoom === "number"
        ? { gx, gy, zoom, headingDeg: typeof headingDeg === "number" ? headingDeg : 315 }
        : null,
    pixelRatioCap: finite(params.get("dpr")) ?? 1.5,
    size: size ? { width: Number(size[1]), height: Number(size[2]) } : null,
    overlay: params.get("overlay") !== "0",
    scrollMode: params.get("scroll") === "pan" ? "pan" : "zoom",
    lineup: params.get("lineup") === "1",
    add: finite(params.get("add")) ?? 0,
    kit: params.get("kit") === "closeup" ? "closeup" : params.get("kit") === "1" ? "models" : "off",
    game: params.get("game") === "1",
    save: params.get("save") === "only" ? "only" : params.get("save") === "1" ? "panel" : "off",
    serviceWorker: params.get("sw") !== "0",
  };
}
