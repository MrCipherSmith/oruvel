// The game view behind the input layer's port, and a tool's preview as ghost or area.
import { ZOOM_STEPS_PIXELS_PER_UNIT } from "@rc/render-babylon";
import { describe, expect, it } from "vitest";

import type { ToolPreview } from "./tools";
import { createViewPort, drawPreview, poseFrom } from "./viewAdapter";

function fakeView() {
  const calls: string[] = [];
  const log = (name: string) => (...args: unknown[]): void => void calls.push(`${name} ${JSON.stringify(args)}`);
  return {
    calls,
    panByPixels: log("pan"), setPanVelocity: log("velocity"), stepZoom: log("zoom"), stepHeading: log("heading"),
    setCamera: log("camera"), setArea: log("area"),
    setGhost(ghost: unknown): null {
      calls.push(`ghost ${JSON.stringify([ghost])}`);
      return null;
    },
    pickTile: () => null,
    cameraPose: () => ({ x: 4, y: 5, zoomStep: ZOOM_STEPS_PIXELS_PER_UNIT.length - 1, headingDeg: 315 }),
  };
}

describe("drawPreview", () => {
  it("draws the ghost with the heading the player chose, and with none while it looks at its road", () => {
    const view = fakeView();
    const preview = (more: object): ToolPreview => ({ tool: "building", id: "granary", pieces: [{ x: 3, y: 4, w: 3, h: 2, valid: true, reason: null }], valid: true, reason: null, cost: 90, ...more });
    drawPreview(view, preview({}));
    drawPreview(view, preview({ turn: 1 }));
    expect(view.calls.filter((call) => call.startsWith("ghost"))).toEqual(['ghost [{"building":"granary","x":3,"y":4}]', 'ghost [{"building":"granary","x":3,"y":4,"turn":1}]']);
  });
});

describe("createViewPort", () => {
  it("turns zoom steps and headings around, both ways", () => {
    const view = fakeView();
    const port = createViewPort(view);
    expect(port.camera()).toEqual({ centreX: 4, centreY: 5, zoomStep: 0, heading: 3 });
    port.setCamera({ centreX: 1, zoomStep: 0, heading: 3 });
    port.zoomStep(1, 10, 20);
    expect(view.calls).toEqual(['camera [{"x":1,"zoomStep":5,"headingDeg":315}]', "zoom [-1,10,20]"]);
  });

  it("reports the player's own movement, not a key let go", () => {
    let moved = 0;
    const port = createViewPort(fakeView(), () => (moved += 1));
    port.setPanVelocity(0, 0);
    port.zoomStep(1);
    expect(moved).toBe(0);
    port.setPanVelocity(1, 0);
    port.panByPixels(3, 0);
    expect(moved).toBe(2);
  });
});

describe("poseFrom", () => {
  it("takes a stored pose and refuses anything else", () => {
    const pose = { centreX: 1, centreY: 2, zoomStep: 1, heading: 0 };
    expect(poseFrom({ ...pose })).toEqual(pose);
    for (const wrong of [null, 3, {}, { ...pose, heading: "0" }, { ...pose, centreX: Number.NaN }]) expect(poseFrom(wrong)).toBeNull();
  });
});

describe("drawPreview", () => {
  const piece = (x: number, valid = true) => ({ x, y: 1, w: 2, h: 2, valid, reason: null });
  const preview = (part: object): ToolPreview => ({ tool: "lots", id: "house_lot", pieces: [piece(0)], cost: 1, funds: null, valid: true, reason: null, ...part }) as unknown as ToolPreview;

  it("shows one building as its ghost, and several tiles as an area with their own verdicts", () => {
    const view = fakeView();
    drawPreview(view, preview({}));
    drawPreview(view, preview({ pieces: [piece(0), piece(2, false)] }));
    drawPreview(view, preview({ tool: "road" }));
    drawPreview(view, preview({ tool: "road", reason: "ui.refuse.cannotAfford", valid: false }));
    drawPreview(view, null);
    expect(view.calls).toEqual([
      'ghost [{"building":"house_lot","x":0,"y":1}]',
      'area [[{"x":0,"y":1,"w":2,"h":2,"allowed":true},{"x":2,"y":1,"w":2,"h":2,"allowed":false}]]',
      'area [[{"x":0,"y":1,"w":2,"h":2,"allowed":true}]]',
      'area [[{"x":0,"y":1,"w":2,"h":2,"allowed":false}]]',
      "ghost [null]", "area [null]",
    ]);
  });

  it("names what a clearing would take, and shows it blocked when it may not go", () => {
    const thing = { building: 3, x: 0, y: 1, w: 2, h: 2 };
    const clearing = { tool: "demolish", pieces: [{ x: 1, y: 2, w: 1, h: 1, valid: true, reason: null }], demolish: { things: [thing] } };
    const view = fakeView();
    drawPreview(view, preview(clearing));
    drawPreview(view, preview({ ...clearing, valid: false, reason: "reject.building.occupied", pieces: [{ x: 1, y: 2, w: 1, h: 1, valid: false, reason: "x" }] }));
    drawPreview(view, null);
    expect(view.calls).toEqual([
      'area [[{"x":1,"y":2,"w":1,"h":1,"allowed":true}],[{"building":3,"x":0,"y":1,"w":2,"h":2}]]',
      'area [[{"x":1,"y":2,"w":1,"h":1,"allowed":false},{"x":0,"y":1,"w":2,"h":2,"allowed":false}]]',
      "ghost [null]", "area [null]",
    ]);
  });

  it("keeps a mark on the ground unless the preview covers it", () => {
    const view = fakeView();
    drawPreview(view, null, { x: 9, y: 0 });
    drawPreview(view, preview({ tool: "road" }), { x: 9, y: 0 });
    drawPreview(view, preview({ tool: "road", valid: false, pieces: [piece(0, false)] }), { x: 1, y: 2 });
    expect(view.calls).toEqual([
      "ghost [null]", 'area [[{"x":9,"y":0,"w":1,"h":1,"allowed":true}]]',
      'area [[{"x":9,"y":0,"w":1,"h":1,"allowed":true},{"x":0,"y":1,"w":2,"h":2,"allowed":true}]]',
      'area [[{"x":0,"y":1,"w":2,"h":2,"allowed":false}]]',
    ]);
  });
});
