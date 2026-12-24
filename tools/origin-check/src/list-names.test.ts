import { describe, expect, it } from "vitest";
import { countResults, findProblems, formatReport, listNames, parseTables, replaceSection,
  type NamingList } from "./list-names.js";

const PRD = [
  "The **Swell** (Половодье) is short. Strengths: **Meagre, Wild** (Скудный, Буйный).",
  "",
  "| Keeper | Russian | Owns | Epithet |",
  "|---|---|---|---|",
  "| Ummelu | Уммелу | the Swell | Mother of the Rising Water |",
  "",
  "| Id | English | Russian | Size |",
  "|---|---|---|---|",
  "| `well` | Well | Колодец | 1x1 |",
  "| `works_lodge` | Works lodge | Дом работ | 4x3 |",
  "| `shrine_<keeper>` x4 | Shrine of Ummelu / Kesti | Святилище ... | 1x2 |",
  "",
  "| # | Town and title | Premise |",
  "|---|---|---|",
  "| 1 | **Naveth** — \"First Furrow\" (Первая борозда) | A hamlet. |",
  "",
  "| FR-COUN-03 | Pages and their counsellors (invented roles): **Overview** (the Chronicler: goals); **Trade** (the Keeper of Roads). |",
  "The river ends at the Sea-Mouth.",
].join("\n");

const LIST: NamingList = {
  genericCategories: ["building", "flood strength"],
  checkAnyway: ["Works lodge"],
  genericNames: ["Chronicler"],
  proseCategories: { Swell: "season", Meagre: "flood strength", Wild: "flood strength" },
  added: [{ category: "place", en: "Sea-Mouth", source: "prose" }],
  results: {
    Ummelu: { verdict: "clear", evidence: "nothing" },
    // Fixture verdicts are test data, not the recorded results of docs/naming-list.json.
    "Keeper of Roads": { verdict: "collision", evidence: "a game | with a pipe", proposal: "another name" },
  },
};

describe("naming list", () => {
  const entries = listNames(PRD, LIST);
  const byName = (en: string) => entries.find((entry) => entry.en === en);

  it("finds every table of the text", () => {
    expect(parseTables(PRD).map((table) => table.header[0])).toEqual(["Keeper", "Id", "#"]);
  });

  it("reads names, Russian forms and epithets from catalogue tables", () => {
    expect(byName("Ummelu")).toMatchObject({ category: "Keeper", ru: "Уммелу", need: "check", byHand: false });
    expect(byName("Mother of the Rising Water")?.category).toBe("Keeper epithet");
    expect(byName("Shrine")).toMatchObject({ ru: "Святилище", need: "generic" });
    expect(byName("Naveth")?.category).toBe("mission town");
    expect(byName("First Furrow")).toMatchObject({ category: "mission title", ru: "Первая борозда" });
  });

  it("reads bold prose pairs, comma lists and counsellors", () => {
    expect(byName("Swell")).toMatchObject({ category: "season", ru: "Половодье" });
    expect(byName("Wild")).toMatchObject({ category: "flood strength", ru: "Буйный", need: "generic" });
    expect(byName("Keeper of Roads")?.category).toBe("counsellor");
    expect(byName("Chronicler")?.need).toBe("generic");
  });

  it("marks generic categories, with the listed exceptions", () => {
    expect(byName("Well")?.need).toBe("generic");
    expect(byName("Works lodge")?.need).toBe("check");
  });

  it("adds hand-listed names and reports what is missing", () => {
    expect(byName("Sea-Mouth")).toMatchObject({ byHand: true, need: "check" });
    const problems = findProblems(PRD, { ...LIST, added: [...LIST.added, { category: "x", en: "Gone", source: "-" }] },
      entries);
    expect(problems).toContain("hand-added name not found in the PRD: Gone");
    expect(problems).toContain("no result recorded for: Naveth");
    expect(problems).not.toContain("no result recorded for: Well");
  });

  it("counts verdicts and renders one row per name", () => {
    const counts = countResults(entries, LIST);
    expect(counts.listed).toBe(entries.length);
    expect(counts).toMatchObject({ clear: 1, collision: 1, weak: 0 });
    expect(counts.checked + counts.notChecked + counts.generic).toBe(counts.listed);
    const report = formatReport(entries, LIST).split("\n");
    expect(report).toHaveLength(entries.length + 2);
    expect(report.find((row) => row.includes("Keeper of Roads"))).toContain("a game \\| with a pipe");
    expect(report.find((row) => row.includes("| Well |"))).toContain("generic, no check needed");
  });

  it("replaces a marked section and keeps the rest", () => {
    const document = "a\n<!-- t:begin -->\nold\n<!-- t:end -->\nz";
    expect(replaceSection(document, "t", "new")).toBe("a\n<!-- t:begin -->\nnew\n<!-- t:end -->\nz");
    expect(() => replaceSection("no markers", "t", "new")).toThrow();
  });
});
