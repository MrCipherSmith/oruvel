import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildAssets } from "@rc/asset-build";
import { buildPortraits, buildTitlePeople } from "@rc/portraits";
import { afterEach, describe, expect, it } from "vitest";
import { readConfig, runOriginCheck, type OriginConfig } from "./check.js";
import { matchesGlob, staticPrefix } from "./glob.js";
import { isAllowedLicence, isDate, validateRecord } from "./schema.js";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const REAL_CONFIG = readConfig(join(REPO_ROOT, "tools/origin-check/origin-check.config.json"));

const CONFIG: OriginConfig = {
  logDir: "assets/origin-log",
  shipped: ["assets/built/**"],
  notShipped: ["assets/built/sheets/**"],
  codeExtensions: [".js"],
};

function record(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "bld.hut",
    paths: ["assets/built/buildings/hut.glb"],
    kind: "mesh",
    method: "code",
    source: "assets/recipes/buildings/hut.json @ abc1234",
    tool: "@rc/asset-build",
    toolVersion: "0.0.0",
    prompt: null,
    seed: null,
    licence: "own-work",
    licenceUrl: null,
    licenceReadOn: null,
    author: "tester",
    date: "2027-01-15",
    humanEdits: "none",
    originalityCheck: { by: "tester", on: "2027-01-15", note: "not modelled on a specific existing work" },
    ...overrides,
  };
}

/** The roots the running test made: a copy of the real one holds over a hundred megabytes. */
const made: string[] = [];
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});
function tempRoot(label: string): string {
  const dir = mkdtempSync(join(tmpdir(), `rc-${label}-`));
  made.push(dir);
  return dir;
}

/** A temporary repository root with the given files and log records. */
function fixture(files: readonly string[], records: readonly Record<string, unknown>[]): string {
  const root = tempRoot("origin");
  for (const file of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), "x");
  }
  mkdirSync(join(root, "assets/origin-log"), { recursive: true });
  writeFileSync(join(root, "assets/origin-log/test.jsonl"), records.map((r) => `${JSON.stringify(r)}\n`).join(""));
  return root;
}

function rules(root: string): number[] {
  return runOriginCheck(root, CONFIG).errors.map((e) => e.rule);
}

describe("origin record schema (rule 2)", () => {
  it("accepts the architecture's record shape", () => {
    expect(validateRecord(record())).toEqual([]);
    expect(validateRecord(record({
      method: "ai-image", licence: "ai-terms:some-service:pro", prompt: "prompts/reed-mat.txt", seed: 42,
      licenceUrl: "https://example.org/terms", licenceReadOn: "2027-01-10", humanEdits: "quantised to the palette",
    }))).toEqual([]);
  });

  it("rejects missing, unknown and malformed fields", () => {
    const withoutAuthor = record();
    delete withoutAuthor["author"];
    expect(validateRecord(withoutAuthor)).toEqual(['missing field "author"']);
    expect(validateRecord(record({ mood: "sunny" }))).toEqual(['unknown field "mood"']);
    expect(validateRecord(record({ kind: "hologram" }))[0]).toMatch(/"kind" must be one of/);
    expect(validateRecord(record({ method: "found-online" }))[0]).toMatch(/"method" must be one of/);
    expect(validateRecord(record({ date: "15.01.2027" }))[0]).toMatch(/"date"/);
    expect(validateRecord(record({ date: "2027-02-30" }))[0]).toMatch(/"date"/);
    expect(validateRecord(record({ paths: [] }))[0]).toMatch(/"paths"/);
    expect(validateRecord(record({ paths: ["../outside.glb"] }))[0]).toMatch(/repository-relative/);
    expect(validateRecord(record({ originalityCheck: { by: "", on: "2027-01-15", note: "n" } }))[0]).toMatch(/originalityCheck\.by/);
    expect(validateRecord(record({ licenceUrl: "see the website" }))[0]).toMatch(/licenceUrl/);
    expect(validateRecord("a string")[0]).toMatch(/JSON object/);
  });

  it("requires the prompt of an AI output (AST-M12)", () => {
    expect(validateRecord(record({ method: "ai-image", licence: "ai-terms:s:p", prompt: null }))[0]).toMatch(/prompt/);
  });

  it("knows dates, licences and globs", () => {
    expect(isDate("2028-02-29")).toBe(true);
    expect(isDate("2027-02-29")).toBe(false);
    expect(isAllowedLicence("CC0-1.0")).toBe(true);
    expect(isAllowedLicence("ai-terms:some-service:pro")).toBe(true);
    expect(isAllowedLicence("CC-BY-4.0")).toBe(false);
    expect(isAllowedLicence("ai-terms:")).toBe(false);
    expect(matchesGlob("assets/built/buildings/house_lot_*.glb", "assets/built/buildings/house_lot_tier2.glb")).toBe(true);
    expect(matchesGlob("assets/built/buildings/house_lot_*.glb", "assets/built/buildings/sub/house_lot_tier2.glb")).toBe(false);
    expect(matchesGlob("assets/built/**/*.glb", "assets/built/buildings/well.glb")).toBe(true);
    expect(matchesGlob("assets/built/**", "assets/built/palette.png")).toBe(true);
    expect(matchesGlob("assets/built/well.glb", "assets/built/wellXglb")).toBe(false);
    expect(staticPrefix("assets/built/buildings/house_lot_*.glb")).toBe("assets/built/buildings");
    expect(staticPrefix("*.glb")).toBe("");
  });
});

describe("origin check: the five rules", () => {
  const files = ["assets/built/buildings/hut.glb", "assets/built/palette.png", "assets/built/sheets/buildings.png", "assets/built/app.js"];
  const palette = record({ id: "tex.palette", paths: ["assets/built/palette.png"], kind: "texture" });

  it("passes at 100% coverage; sheets and code need no record", () => {
    const report = runOriginCheck(fixture(files, [record(), palette]), CONFIG);
    expect(report.errors).toEqual([]);
    expect(report.shippedFiles).toEqual(["assets/built/buildings/hut.glb", "assets/built/palette.png"]);
    expect(report.coverage).toBe(100);
    expect(report.records).toBe(2);
  });

  it("rule 1: fails when a shipped file has no record or more than one", () => {
    const missing = runOriginCheck(fixture(files, [palette]), CONFIG);
    expect(missing.errors).toEqual([{ rule: 1, message: "assets/built/buildings/hut.glb: no origin record" }]);
    expect(missing.coverage).toBe(50);
    const doubled = runOriginCheck(fixture(files, [record(), palette, record({ id: "bld.all", paths: ["assets/built/buildings/*.glb"] })]), CONFIG);
    expect(doubled.errors.map((e) => e.rule)).toEqual([1]);
    expect(doubled.errors[0]?.message).toMatch(/matched by 2 records \(bld\.hut, bld\.all\)/);
  });

  it("rule 2: fails on an invalid record, a broken line or a repeated id", () => {
    expect(rules(fixture(files, [record({ kind: "hologram" }), palette]))).toEqual([2, 1]);
    expect(rules(fixture(files, [record(), palette, record({ paths: ["assets/built/palette.png"] })]))).toEqual([2]);
    const root = fixture(files, [record(), palette]);
    writeFileSync(join(root, "assets/origin-log/broken.jsonl"), "{ not json\n");
    const report = runOriginCheck(root, CONFIG);
    expect(report.errors).toEqual([{ rule: 2, message: "assets/origin-log/broken.jsonl:1: not valid JSON" }]);
  });

  it("rule 3: fails on a licence outside the allow-list", () => {
    expect(rules(fixture(files, [record({ licence: "CC-BY-NC-4.0" }), palette]))).toEqual([3]);
  });

  it("rule 4: fails on a record whose path matches no file", () => {
    const stale = record({ id: "bld.gone", paths: ["assets/built/buildings/gone.glb"] });
    expect(rules(fixture(files, [record(), palette, stale]))).toEqual([4]);
    const staleGlob = record({ id: "bld.gone", paths: ["assets/built/monuments/*.glb"] });
    expect(rules(fixture(files, [record(), palette, staleGlob]))).toEqual([4]);
  });

  it("rule 5: fails when AI, CC0 or OFL material lacks the licence address and the date it was read", () => {
    const cc0 = record({ method: "cc0", licence: "CC0-1.0" });
    expect(rules(fixture(files, [cc0, palette]))).toEqual([5]);
    const ai = record({ method: "ai-image", licence: "ai-terms:some-service:pro", prompt: "a reed mat, flat colours", licenceUrl: "https://example.org/terms" });
    expect(rules(fixture(files, [ai, palette]))).toEqual([5]);
    const ok = record({ method: "cc0", licence: "CC0-1.0", licenceUrl: "https://example.org/cc0", licenceReadOn: "2027-01-10" });
    expect(rules(fixture(files, [ok, palette]))).toEqual([]);
  });
});

describe("origin check on this repository's log", () => {
  /** A temporary root with the real origin log and the real recipes, freshly built. */
  async function realRoot(): Promise<string> {
    const root = tempRoot("origin-real");
    cpSync(join(REPO_ROOT, "assets/origin-log"), join(root, "assets/origin-log"), { recursive: true });
    // The folder of drafts is there only while a mission is being drafted.
    // `assets/src/voice` and `assets/src/music` do not ship; their records name the masters beside the shipped files, and a record's path must exist.
    for (const dir of ["apps/game/public", "packages/content/data", "packages/content/text", "packages/map-tools/data", "packages/save/fixtures", "packages/ui/src/clay", "packages/ui/src/fonts", "assets/src/voice", "assets/src/music", "tools/drafts/missions"]) {
      if (dir === "tools/drafts/missions" && !existsSync(join(REPO_ROOT, dir))) continue;
      cpSync(join(REPO_ROOT, dir), join(root, dir), { recursive: true });
    }
    await buildAssets({ recipesDir: join(REPO_ROOT, "assets/recipes"), outDir: join(root, "assets/built"), labelRoot: REPO_ROOT });
    buildPortraits(join(root, "assets/built"), join(root, "assets/built/portraits"));
    buildTitlePeople(join(root, "assets/built"));
    return root;
  }

  it("covers 100% of the built files", async () => {
    const report = runOriginCheck(await realRoot(), REAL_CONFIG);
    expect(report.errors).toEqual([]);
    expect(report.coverage).toBe(100);
    expect(report.shippedFiles.length).toBeGreaterThanOrEqual(4);
    for (const file of [
      "assets/built/palette.png",
      "apps/game/public/spike/base.json",
      "packages/content/data/economy.json",
      "packages/content/data/missions/m01_first_furrow/layers.bin",
      "packages/content/text/ru.json",
    ]) {
      expect(report.shippedFiles).toContain(file);
    }
    expect(report.shippedFiles).not.toContain("apps/game/public/_headers");
  });

  it("fails when one record is deleted (negative test)", async () => {
    const root = await realRoot();
    const log = join(root, "assets/origin-log/meshes.jsonl");
    const lines = readFileSync(log, "utf8").split("\n").filter((l) => l.trim() !== "");
    const removed = JSON.parse(lines[0] ?? "{}") as { id: string };
    writeFileSync(log, `${lines.slice(1).join("\n")}\n`);
    const report = runOriginCheck(root, REAL_CONFIG);
    expect(report.errors.length).toBeGreaterThanOrEqual(1);
    expect(report.errors.every((e) => e.rule === 1 && e.message.endsWith("no origin record"))).toBe(true);
    expect(report.coverage).toBeLessThan(100);
    expect(removed.id).toBe("bld.well");
  });
});
