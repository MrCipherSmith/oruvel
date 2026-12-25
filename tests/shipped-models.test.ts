// The models a build of the game ships (apps/game/build/shippedModels.json) are those the game
// can show, in two lists: `first` is part of the first download; `later` is what only mission 2
// shows and is fetched when it is opened. When a mission opens, add its content here and the
// lists follow. `UPDATE_SHIPPED=1 pnpm vitest run tests/shipped-models.test.ts` writes it anew.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { loadBaseContent, loadContentFor } from "../packages/content/src/index.js";
import { allModelFiles, modelFilesFor } from "../packages/render-babylon/src/game/modelTable.js";
import { KIT_MODEL_SLOTS } from "../packages/render-babylon/src/spike/kitShowcase.js";

const LIST = new URL("../apps/game/build/shippedModels.json", import.meta.url);
/** The title's picture names its models itself; so does the measuring page (`?spike`). */
const TITLE_PLAN = new URL("../packages/ui/src/components/title/valleyPlan.ts", import.meta.url);

const first = [...new Set([...modelFilesFor(loadBaseContent()), ...KIT_MODEL_SLOTS.map((slot) => slot.file.replace(/\.glb$/, ""))])].sort();
const later = modelFilesFor(await loadContentFor("m02_clay_and_reed")).filter((file) => !first.includes(file)).sort();
const wanted = (): { first: string[]; later: string[] } => ({ first, later });

describe("shipped models", () => {
  it("are those of the game's missions and of the measuring page", () => {
    if (process.env["UPDATE_SHIPPED"] === "1") writeFileSync(LIST, `${JSON.stringify(wanted(), null, 2)}\n`);
    expect(JSON.parse(readFileSync(LIST, "utf8"))).toEqual(wanted());
  });

  it("hold every model of the title's picture", () => {
    const named = readFileSync(TITLE_PLAN, "utf8").match(/(?<=")(buildings|ground|props)\/[a-z0-9_]+(?=")/g) ?? [];
    expect(named.length).toBeGreaterThan(10);
    // "buildings/house" is the prefix the plan tells houses by, not a file.
    for (const file of named.filter((name) => name !== "buildings/house")) expect(first, file).toContain(file);
  });
});

// The files are there after `pnpm assets`; without them there is nothing to look for.
const built = (name: string): string => fileURLToPath(new URL(`../assets/built/${name}.glb`, import.meta.url));

describe.skipIf(!existsSync(built("buildings/well")))("the model tables", () => {
  it("name only files that are built", () => {
    for (const file of allModelFiles()) expect(existsSync(built(file)), file).toBe(true);
  });
});
