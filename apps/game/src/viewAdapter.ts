// The game view as the input layer and the tools want it. The input layer counts zoom steps
// from the nearest and headings in quarter turns; the view counts zoom steps from the
// farthest and headings in degrees. A tool's preview becomes a ghost or a highlighted area.

import { ZOOM_STEPS_PIXELS_PER_UNIT, type GameView } from "@rc/render-babylon";

import type { RejectReason } from "@rc/sim-core";

import type { CameraPose, ViewPort } from "./input";
import { SHELL_REASONS, type ToolPreview } from "./tools";

const NEAREST = ZOOM_STEPS_PIXELS_PER_UNIT.length - 1;
const FIRST_HEADING_DEG = 45;

const headingOf = (degrees: number): number => (((Math.round((degrees - FIRST_HEADING_DEG) / 90) % 4) + 4) % 4);

/** The core's refusal of a footprint that lies on two levels. */
const UNEVEN: RejectReason = "reject.building.uneven";

type ViewMotion = Pick<GameView, "panByPixels" | "setPanVelocity" | "stepZoom" | "stepHeading" | "pickTile" | "cameraPose" | "setCamera">;

/** `onMoved` is told when the player moves the view: following a walker ends then. */
export function createViewPort(view: ViewMotion, onMoved: () => void = () => undefined): ViewPort {
  return {
    panByPixels(dx, dy) {
      onMoved();
      view.panByPixels(dx, dy);
    },
    setPanVelocity(right, up, pace) {
      if (right !== 0 || up !== 0) onMoved();
      view.setPanVelocity(right, up, pace);
    },
    zoomStep: (direction, x, y) => view.stepZoom(-direction, x, y),
    rotateStep: (direction) => view.stepHeading(direction),
    pickTile: (x, y) => view.pickTile(x, y),
    camera() {
      const pose = view.cameraPose();
      return { centreX: pose.x, centreY: pose.y, zoomStep: NEAREST - pose.zoomStep, heading: headingOf(pose.headingDeg) };
    },
    setCamera(pose: Partial<CameraPose>) {
      view.setCamera({
        ...(pose.centreX === undefined ? {} : { x: pose.centreX }),
        ...(pose.centreY === undefined ? {} : { y: pose.centreY }),
        ...(pose.zoomStep === undefined ? {} : { zoomStep: NEAREST - pose.zoomStep }),
        ...(pose.heading === undefined ? {} : { headingDeg: FIRST_HEADING_DEG + 90 * pose.heading }),
      });
    },
  };
}

/** A pose read back from a save, or null when it is not one. */
export function poseFrom(value: unknown): CameraPose | null {
  if (typeof value !== "object" || value === null) return null;
  const { centreX, centreY, zoomStep, heading } = value as Record<string, unknown>;
  const numbers = [centreX, centreY, zoomStep, heading];
  if (!numbers.every((part) => typeof part === "number" && Number.isFinite(part))) return null;
  return { centreX, centreY, zoomStep, heading } as CameraPose;
}

/**
 * Draws a tool's preview. One building or one lot is shown as the ghost of its model; a road,
 * a plot, a block of lots and an area to clear are shown as the tiles they cover.
 * What a clearing would take is named to the view thing by thing: it highlights each as a whole.
 * `mark` is a tile to show as good in any case (the entry of the valley), except under a ghost.
 */
export function drawPreview(view: Pick<GameView, "setGhost" | "setArea">, preview: ToolPreview | null, mark: { readonly x: number; readonly y: number } | null = null): void {
  const marked = mark === null ? [] : [{ x: mark.x, y: mark.y, w: 1, h: 1, allowed: true }];
  const only = preview?.pieces.length === 1 ? preview.pieces[0] : undefined;
  if (preview === null) {
    view.setGhost(null);
    view.setArea(marked.length === 0 ? null : marked);
  } else if (only !== undefined && (preview.tool === "building" || preview.tool === "lots")) {
    const path = preview.ownPath?.tiles.map(({ x, y }) => ({ x, y, w: 1, h: 1, allowed: true }));
    view.setGhost({ building: preview.id, x: only.x, y: only.y, ...(preview.turn === undefined ? {} : { turn: preview.turn }), ...(path === undefined ? {} : { path }) });
  } else {
    // What cannot be paid for is refused as a whole; every other refusal is about its tiles.
    const affordable = preview.reason !== SHELL_REASONS.cannotAfford;
    const pieces = preview.pieces.map(({ x, y, w, h, valid }) => ({ x, y, w, h, allowed: valid && affordable, ...(preview.reason === UNEVEN ? { uneven: true } : {}) }));
    // The preview's own verdict wins where it covers the mark.
    const covered = pieces.some((piece) => mark !== null && mark.x >= piece.x && mark.x < piece.x + piece.w && mark.y >= piece.y && mark.y < piece.y + piece.h);
    const area = covered ? pieces : [...marked, ...pieces];
    const things = preview.demolish?.things ?? [];
    if (things.length === 0) view.setArea(area);
    else if (preview.valid) view.setArea(area, things);
    // Refused although something stands there: its whole footprint in the blocked look.
    else view.setArea([...area, ...things.map(({ x, y, w, h }) => ({ x, y, w, h, allowed: false }))]);
  }
}
