// A town of the settler as a file the browser walks open (`cli/question-scenes.ts`, `cli/caravan-scenes.ts`).
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ContentDb } from "@rc/content";
import { sealEnvelope } from "@rc/save";
import { loadSim } from "@rc/sim-core";
import type { SaveDoc } from "@rc/sim-core";

export interface Kept { readonly doc: SaveDoc; readonly population: number; readonly calendar: { readonly yearIndex: number; readonly monthIndex: number; readonly dayIndex: number } }
/** Writes a town as `tools/shots` opens it: the envelope, the payload, and a house in the middle of the town, with the hall and the garden nearest to it where there are any. `look`: the tile in the middle of the view, else one beside the town. */
export const sceneWriter = (content: ContentDb, out: string) => async (name: string, kept: Kept, look?: { readonly x: number; readonly y: number }): Promise<void> => {
  const { view } = loadSim(content, kept.doc);
  const houses: { x: number; y: number }[] = [];
  for (let slot = 0; slot < view.buildings.slots; slot++) {
    if (view.buildings.alive[slot] === 1 && content.buildings[view.buildings.kind[slot] ?? -1]?.role === "house") houses.push({ x: view.buildings.x[slot] ?? 0, y: view.buildings.y[slot] ?? 0 });
  }
  const mean = (axis: "x" | "y"): number => Math.round(houses.reduce((sum, at) => sum + at[axis], 0) / Math.max(1, houses.length));
  const far = (at: { x: number; y: number }): number => Math.abs(at.x - mean("x")) + Math.abs(at.y - mean("y"));
  const home = houses.reduce((best, at) => (far(at) < far(best) ? at : best));
  const nearest = (role: string): { x: number; y: number } | null => {
    let best: { x: number; y: number } | null = null;
    for (let slot = 0; slot < view.buildings.slots; slot++) {
      if (view.buildings.alive[slot] !== 1 || content.buildings[view.buildings.kind[slot] ?? -1]?.role !== role) continue;
      const at = { x: view.buildings.x[slot] ?? 0, y: view.buildings.y[slot] ?? 0 };
      if (best === null || far(at) < far(best)) best = at;
    }
    return best;
  };
  const [hall, garden] = [nearest("hall"), nearest("garden")];
  const sealed = await sealEnvelope(kept.doc, {
    gameVersion: "scene", createdAt: 0, slotKind: "auto", calendar: kept.calendar, population: kept.population, playtimeMs: 0, devCommandsUsed: false, start: view.start,
    ui: { camera: { centreX: look?.x ?? mean("x") + 6, centreY: look?.y ?? mean("y") + 3, zoomStep: 1, heading: 3 } },
  });
  if (!sealed.ok) throw new Error(`${sealed.reason}: ${sealed.detail}`);
  const { payload, ...envelope } = sealed.value;
  writeFileSync(resolve(out, `${name}.json`), JSON.stringify({ tiles: { home, ...(hall === null ? {} : { hall }), ...(garden === null ? {} : { garden }) }, envelope, payload: Buffer.from(payload).toString("base64") }));
  console.log(`${name}: ${String(kept.population)} people, year ${String(kept.calendar.yearIndex + 1)}, month ${String(kept.calendar.monthIndex + 1)}, day ${String(kept.calendar.dayIndex + 1)}`);
};
