// S1 render spike page (M0-18 to M0-20), `?debug=1&scene=base|stress` and the other parameters of
// `params.ts`. Loads an engine-neutral scene description, shows it with the Babylon.js spike
// renderer and exposes a small automation surface on `window.__spike` for `pnpm shot` and
// `pnpm measure`.

import {
  KIT_MODEL_SLOTS,
  assertSpikeScene,
  createSpikeView,
  loadKitModels,
  runCameraPath,
  type MeasureResult,
  type SpikeBuildInfo,
  type SpikeStats,
  type SpikeView,
} from "@rc/render-babylon/spike";

import { StatsOverlay } from "./overlay.js";
import type { SpikeParams } from "./params.js";
import { pageBox } from "./window/pageBox.js";

interface SpikeReport extends MeasureResult {
  readonly mode: string;
  readonly loadMs: number;
  readonly fetchMs: number;
  readonly info: SpikeBuildInfo;
  readonly devicePixelRatio: number;
  readonly pixelRatioUsed: number;
  readonly userAgent: string;
}

interface SpikeAutomation {
  ready: boolean;
  error: string | null;
  /** Milliseconds from navigation start to the first drawn frame with all shaders ready. */
  loadMs: number;
  stats: SpikeStats | null;
  info: SpikeBuildInfo | null;
  result: SpikeReport | null;
  view: SpikeView | null;
}

declare global {
  interface Window {
    __spike: SpikeAutomation;
  }
}

const automation: SpikeAutomation = { ready: false, error: null, loadMs: 0, stats: null, info: null, result: null, view: null };
window.__spike = automation;

function showResult(report: SpikeReport): void {
  const panel = document.getElementById("result");
  if (!panel) {
    return;
  }
  const text = JSON.stringify(report, null, 2);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  link.download = `s1-${report.scene}-${report.mode}.json`;
  link.textContent = `Save ${link.download}`;
  const pre = document.createElement("pre");
  pre.textContent = text;
  panel.replaceChildren(link, pre);
  panel.hidden = false;
}

/** Shows the spike. A failure is also put on the automation surface. */
export async function startSpike(params: SpikeParams): Promise<void> {
  try {
    await start(params);
  } catch (error) {
    automation.error = error instanceof Error ? error.message : String(error);
    throw error;
  }
}

async function start(params: SpikeParams): Promise<void> {
  const canvas = document.getElementById("view");
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("Canvas #view is missing.");
  }
  if (params.size) {
    canvas.style.width = `${params.size.width}px`;
    canvas.style.height = `${params.size.height}px`;
  }

  const fetchStart = performance.now();
  const response = await fetch(`./spike/${params.scene}.json`);
  if (!response.ok) {
    throw new Error(`Scene description ${params.scene}.json: HTTP ${response.status}. Run "pnpm --filter @rc/shots gen".`);
  }
  const description: unknown = await response.json();
  assertSpikeScene(description);
  // Built kit models, served under `kit/` from `assets/built/` (see vite.config.ts).
  const kitModels = params.kit === "off" ? [] : await loadKitModels("./kit/", KIT_MODEL_SLOTS, description.buildingMeshes);
  const fetchMs = performance.now() - fetchStart;

  const pixelRatioUsed = Math.min(window.devicePixelRatio || 1, params.pixelRatioCap);
  const view = createSpikeView({
    canvas,
    scene: description,
    pixelRatio: pixelRatioUsed,
    scrollMode: params.scrollMode,
    walkerCheckRow: params.lineup,
    kitModels,
    kitCloseUp: params.kit === "closeup",
  });
  automation.view = view;
  automation.stats = view.stats;
  automation.info = view.info;
  if (params.fixedTime !== null) {
    view.setFixedTime(params.fixedTime);
  }
  if (params.camera) {
    view.setCameraPose(params.camera);
  }
  window.addEventListener("resize", () => {
    view.resize();
  });
  // The page's box can change without the window doing so (a phone's browser bars, an
  // on-screen keyboard): the canvas has a new size then, and the view is resized the same way.
  pageBox().onChange(() => {
    view.resize();
  });

  await view.ready;
  automation.loadMs = Math.round(performance.now());
  for (let i = 0; i < params.add; i++) {
    // Dev check of the run-time add path: a row of extra copies of mesh 0 on the dunes.
    view.addBuilding(0, 2 + (i % 60) * 2, 150 + Math.floor(i / 60) * 2, i % 4);
  }

  const overlayElement = document.getElementById("overlay");
  const overlay = params.overlay && overlayElement ? new StatsOverlay(overlayElement) : null;
  const sampleOverlay = (frameMs: number, nowMs: number): void => {
    overlay?.sample(frameMs, nowMs, view.stats, description.name);
  };
  view.onFrame = sampleOverlay;
  automation.ready = true;

  if (params.run !== "none") {
    const passSeconds = params.run === "short" ? 10 : 60;
    const totalSeconds = params.run === "soak" ? params.soakSeconds : passSeconds;
    const result = await runCameraPath(view, description, { passSeconds, totalSeconds });
    const report: SpikeReport = {
      ...result,
      mode: params.run,
      loadMs: automation.loadMs,
      fetchMs: Math.round(fetchMs),
      info: view.info,
      devicePixelRatio: window.devicePixelRatio || 1,
      pixelRatioUsed,
      userAgent: navigator.userAgent,
    };
    automation.result = report;
    view.onFrame = sampleOverlay;
    if (params.overlay) {
      showResult(report);
    }
  }
}
