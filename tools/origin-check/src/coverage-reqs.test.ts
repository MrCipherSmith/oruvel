// The ids here belong to an invented family (DEMO), so this file never counts as coverage.
import { describe, expect, it } from "vitest";
import { auditCoverage, formatCoverage, requirementIds, roadmapTasks, scopeRequirements } from "./coverage-reqs.js";

const PRD = ["| FR-DEMO-01 | a |", "- FR-DEMO-02 b", "| FR-DEMO-03 | c |", "| NFR-DEMO-01 | d |", "See FR-DEMO-09."].join("\n");
const ROADMAP = [
  "### M0. First",
  "**Scope.** Things. Requirement ids: FR-DEMO-01 (half), 03; NFR-DEMO-01.",
  "| ID | Title | Description | Depends on | Ids | Done | Owner | S |",
  "|---|---|---|---|---|---|---|---|",
  "| M0-01 | A | names FR-DEMO-03 in prose | none | FR-DEMO-01..02, TR-01 | x | CA | 1 |",
  "### M1. Second",
  "Requirement ids: FR-DEMO-09.",
].join("\n");

describe("requirement ids in a text", () => {
  it("writes out ranges and lists", () => {
    expect(requirementIds("FR-DEMO-01..03 and NFR-DEMO-01, 04")).toEqual(["FR-DEMO-01", "FR-DEMO-02", "FR-DEMO-03", "NFR-DEMO-01", "NFR-DEMO-04"]);
    expect(requirementIds("FR-DEMO-01..FR-DEMO-02")).toEqual(["FR-DEMO-01", "FR-DEMO-02"]);
    expect(requirementIds("FR-DEMO-04 (state), 05, 07..08")).toEqual(["FR-DEMO-04", "FR-DEMO-05", "FR-DEMO-07", "FR-DEMO-08"]);
    expect(requirementIds("// FR-DEMO-01,\n// 02")).toEqual(["FR-DEMO-01", "FR-DEMO-02"]);
  });

  it("does not take other numbers or other ids for requirements", () => {
    expect(requirementIds("FR-DEMO-01, 250 residents; TR-02, 03; SIM-M1")).toEqual(["FR-DEMO-01"]);
    expect(requirementIds("NFR-DEMO-01")).toEqual(["NFR-DEMO-01"]);
  });
});

describe("the audit", () => {
  const audit = auditCoverage(PRD, ROADMAP, ["M0", "M1"], [{ path: "a.test.ts", text: "FR-DEMO-01, 09" }]);

  it("reads the ids cell of the task rows and the scope text", () => {
    expect(roadmapTasks(ROADMAP, ["M0"])).toEqual([{ id: "M0-01", requirements: ["FR-DEMO-01", "FR-DEMO-02"] }]);
    expect(scopeRequirements(ROADMAP, "M0")).toEqual(["FR-DEMO-01", "FR-DEMO-03", "NFR-DEMO-01"]);
  });

  it("lists every id with its tasks and the tests that name it", () => {
    expect(audit.rows.map((r) => [r.requirement, r.tasks.length, r.files.length])).toEqual([
      ["FR-DEMO-01", 1, 1], ["FR-DEMO-02", 1, 0], ["FR-DEMO-03", 0, 0], ["FR-DEMO-09", 0, 1], ["NFR-DEMO-01", 0, 0],
    ]);
    expect(audit.undefinedIds).toEqual(["FR-DEMO-09"]);
  });

  it("prints 'none' where nothing names an id", () => {
    const text = formatCoverage(audit, ["M0", "M1"], 1);
    expect(text).toContain("| FR-DEMO-02 | M0-01 | none |");
    expect(text).toContain("- Named by no test: 3");
  });
});
