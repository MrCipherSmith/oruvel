// Chooses how the title's picture is drawn on this device and starts it. Fetched on demand:
// the title's words and menu do not wait for this part of the build.

import type { Drawing } from "./drawing";
import { startPainted } from "./paintedValley";
import { drawsInSoftware, pictureSetting, type PictureAsked, type PictureFacts } from "./pictureSetting";
import type { ValleyHour } from "./valleyPlan";
import { startValley } from "./valleyScene";

export interface DrawingOptions {
  readonly asked: PictureAsked | null;
  /** False: one frame is enough (a town is already being opened). */
  readonly moving: boolean;
  readonly lessMovement: () => boolean;
  readonly kitUrl: string;
  readonly hour: ValleyHour;
  readonly onShown: () => void;
}

interface Graphics {
  readonly kind: PictureFacts["graphics"];
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext | null;
}

/** The renderer's name. One browser hides it behind an extension, another warns when the extension is asked for. */
function rendererOf(gl: WebGL2RenderingContext): string {
  const plain = String(gl.getParameter(gl.RENDERER));
  if (plain !== "WebKit WebGL") return plain;
  const more = gl.getExtension("WEBGL_debug_renderer_info");
  return more === null ? plain : String(gl.getParameter(more.UNMASKED_RENDERER_WEBGL));
}

/** A context, and whether a graphics card stands behind it. */
function openGraphics(): Graphics {
  const wanted = { antialias: true, alpha: false, powerPreference: "low-power" } as const;
  for (const kind of ["hardware", "software"] as const) {
    const canvas = document.createElement("canvas");
    // The browser refuses the first request when it would draw without a graphics card.
    const gl = canvas.getContext("webgl2", { ...wanted, failIfMajorPerformanceCaveat: kind === "hardware" });
    if (gl !== null) return { kind: drawsInSoftware(rendererOf(gl)) ? "software" : kind, canvas, gl };
  }
  return { kind: "none", canvas: document.createElement("canvas"), gl: null };
}

export function startDrawing(host: HTMLElement, { asked, moving, lessMovement, kitUrl, hour, onShown }: DrawingOptions): Drawing {
  const graphics: Graphics = asked === "still" ? { kind: "none", canvas: document.createElement("canvas"), gl: null } : openGraphics();
  const facts = (): PictureFacts => ({
    width: host.clientWidth, height: host.clientHeight, pixelRatio: window.devicePixelRatio, lessMovement: !moving || lessMovement(),
    graphics: graphics.kind, cores: navigator.hardwareConcurrency > 0 ? navigator.hardwareConcurrency : null, asked,
  });
  const paint = (): Drawing => {
    host.dataset["way"] = "painted";
    // Without this picture too the menu stands on the sky of `TitlePicture.module.css`.
    return startPainted(host, { facts, kitUrl, hour, onShown, onFailed: (reason) => console.warn(reason) });
  };
  if (graphics.gl === null) return paint();
  host.dataset["way"] = pictureSetting(facts()).way;
  let current: Drawing | null = null;
  let stopped = false;
  const instead = (reason: unknown): void => {
    console.warn(reason);
    if (!stopped) current = paint();
  };
  try {
    current = startValley(host, { gl: graphics.gl, canvas: graphics.canvas, facts, kitUrl, hour, onShown, onFailed: instead });
  } catch (error) {
    graphics.canvas.remove();
    instead(error);
  }
  return {
    rest: () => current?.rest(),
    wake: () => current?.wake(),
    settle: () => current?.settle(),
    stop() {
      stopped = true;
      current?.stop();
    },
  };
}
