// What the card says when a town could not be opened. Without WebGL2 a reload changes nothing,
// so that case is named, with what the player can do about it.

import { t } from "@rc/ui";

import type { Notice } from "./notice";

/** Whether the browser gives a WebGL2 context, which the view of the town needs (REN-M2). */
export function drawsIn3d(canvas: Pick<HTMLCanvasElement, "getContext"> = document.createElement("canvas")): boolean {
  try {
    const gl = canvas.getContext("webgl2") as WebGL2RenderingContext | null;
    // Browsers keep only a few contexts alive: this one is given back at once.
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return gl !== null;
  } catch {
    return false;
  }
}

export function startFailureNotice(in3d: boolean = drawsIn3d()): Notice {
  return in3d ? { text: t("ui.page.failed") } : { text: t("ui.page.no3d"), detail: t("ui.page.no3d.next") };
}
