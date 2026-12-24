// Naming check (FR-ORG-06, roadmap M0-30): lists every proper noun of the PRD catalogues so
// that each can be searched for collisions with existing games, brands, deities, places and
// peoples. Names come from three places:
//   1. the PRD's catalogue tables (found by their header cells);
//   2. PRD prose of the form `**English** (Русский)` and the counsellor list of FR-COUN-03;
//   3. `docs/naming-list.json`: names that live in prose the parser cannot read ("added").
// The same JSON file says which names are generic common nouns that need no search, and
// holds the search results, so the report table is generated and cannot skip a name.
//
// Run from the repository root:
//   npx tsx tools/origin-check/src/list-names.ts            the list as text
//   npx tsx tools/origin-check/src/list-names.ts --json     the list as JSON
//   npx tsx tools/origin-check/src/list-names.ts --report   the result table as Markdown
//   npx tsx tools/origin-check/src/list-names.ts --write    refresh the generated parts of
//                                                           docs/naming-check.md
// Exit code 1 when a name that needs a check has no recorded result, or when a hand-added
// name no longer occurs in the PRD.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type CheckNeed = "check" | "generic";
export type Verdict = "clear" | "weak" | "collision" | "not checked";

export interface NameEntry {
  readonly category: string;
  readonly en: string;
  /** Empty when the PRD gives no Russian form. */
  readonly ru: string;
  /** Where the name was found, e.g. `prd.md:118 (table)`. */
  readonly source: string;
  readonly byHand: boolean;
  readonly need: CheckNeed;
}

export interface AddedName {
  readonly category: string;
  readonly en: string;
  readonly ru?: string;
  readonly source: string;
}

export interface NameResult {
  readonly verdict: Verdict;
  /** Markdown: what was found, with source titles and URLs. */
  readonly evidence: string;
  /** Markdown: replacement proposals or a note; empty when none is needed. */
  readonly proposal?: string;
}

export interface NamingList {
  /** Categories whose names are common nouns by default. */
  readonly genericCategories: readonly string[];
  /** Names inside a generic category that are searched all the same. */
  readonly checkAnyway: readonly string[];
  /** Names outside the generic categories that are plain words in their plain meaning. */
  readonly genericNames: readonly string[];
  /** Category of a name found as `**English** (Русский)` in prose; default "setting term". */
  readonly proseCategories: Readonly<Record<string, string>>;
  readonly added: readonly AddedName[];
  /** Search results, keyed by the English name as listed. */
  readonly results: Readonly<Record<string, NameResult>>;
}

interface Table {
  /** 1-based line of the header row. */
  readonly line: number;
  readonly header: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

interface Found {
  readonly category: string;
  readonly en: string;
  readonly ru: string;
  readonly line: number;
  readonly from: "table" | "prose";
}

const CYRILLIC = /[А-Яа-яЁё]/;

function plain(cell: string): string {
  return cell.replace(/\*\*|`/g, "").trim();
}

function cells(row: string): string[] {
  return row.trim().replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());
}

/** Every Markdown table of the text: header cells and body rows. */
export function parseTables(markdown: string): Table[] {
  const lines = markdown.split("\n");
  const tables: Table[] = [];
  let index = 0;
  while (index < lines.length) {
    const head = lines[index] ?? "";
    const rule = lines[index + 1] ?? "";
    if (head.trimStart().startsWith("|") && /^\s*\|[\s:|-]+\|\s*$/.test(rule)) {
      const rows: string[][] = [];
      let body = index + 2;
      while ((lines[body] ?? "").trimStart().startsWith("|")) {
        rows.push(cells(lines[body] ?? ""));
        body += 1;
      }
      tables.push({ line: index + 1, header: cells(head).map(plain), rows });
      index = body;
    } else {
      index += 1;
    }
  }
  return tables;
}

function headerStarts(table: Table, prefix: readonly string[]): boolean {
  return prefix.every((cell, at) => table.header[at] === cell);
}

/** A simple catalogue table: one column of English names and one of Russian ones. */
interface ColumnSpec {
  readonly category: string;
  readonly header: readonly string[];
  readonly en: number;
  readonly ru: number;
}

const COLUMN_SPECS: readonly ColumnSpec[] = [
  { category: "title", header: ["Candidate", "Russian", "Idea"], en: 0, ru: 1 },
  { category: "Keeper", header: ["Keeper", "Russian", "Owns"], en: 0, ru: 1 },
  { category: "month", header: ["#", "Season", "Month", "Russian"], en: 2, ru: 3 },
  { category: "knot", header: ["Strand", "Knot", "Russian"], en: 1, ru: 2 },
  { category: "good", header: ["Id", "English", "Russian", "Category"], en: 1, ru: 2 },
  { category: "building", header: ["Id", "English", "Russian", "Size"], en: 1, ru: 2 },
  { category: "housing tier", header: ["Tier", "English", "Russian"], en: 1, ru: 2 },
  { category: "walker role", header: ["Kind", "English", "Russian"], en: 1, ru: 2 },
  { category: "monument", header: ["Id", "English", "Russian", "Footprint"], en: 1, ru: 2 },
  { category: "trade partner", header: ["Partner", "Russian", "Route"], en: 0, ru: 1 },
];

/** "Shrine of Ummelu / Kesti / Dovar / Nehiru" and "Sanctuary of ..." are one name each. */
function tidyName(name: string): string {
  return plain(name)
    .replace(/\s*\(chosen\)$/, "")
    .replace(/\s+of\s+(\.\.\.|[^/]+(\s*\/\s*[^/]+)+)$/, "")
    .replace(/\s*\.\.\.$/, "")
    .trim();
}

function fromTables(tables: readonly Table[]): Found[] {
  const found: Found[] = [];
  for (const table of tables) {
    for (const spec of COLUMN_SPECS) {
      if (!headerStarts(table, spec.header)) continue;
      table.rows.forEach((row, at) => {
        const en = tidyName(row[spec.en] ?? "");
        const ru = tidyName(row[spec.ru] ?? "");
        if (en !== "") found.push({ category: spec.category, en, ru, line: table.line + 2 + at, from: "table" });
      });
    }
    // Keeper epithets sit in a further column of the Keeper table.
    if (headerStarts(table, ["Keeper", "Russian", "Owns"])) {
      const column = table.header.indexOf("Epithet");
      table.rows.forEach((row, at) => {
        const en = plain(row[column] ?? "").replace(/^the /, "");
        if (column !== -1 && en !== "") {
          found.push({ category: "Keeper epithet", en, ru: "", line: table.line + 2 + at, from: "table" });
        }
      });
    }
    // Vows: "Open Granaries (Открытые житницы)" in the first column.
    if (headerStarts(table, ["Vow"])) {
      table.rows.forEach((row, at) => {
        const match = /^(.+?)\s*\(([^)]+)\)$/.exec(plain(row[0] ?? ""));
        if (match) {
          found.push({ category: "vow", en: match[1] ?? "", ru: match[2] ?? "", line: table.line + 2 + at, from: "table" });
        }
      });
    }
    // Campaign: `**Naveth** — "First Furrow" (Первая борозда)`.
    if (headerStarts(table, ["#", "Town and title"])) {
      table.rows.forEach((row, at) => {
        const match = /^\*\*(.+?)\*\*\s+—\s+"(.+?)"\s+\(([^)]+)\)$/.exec(row[1] ?? "");
        if (!match) return;
        const line = table.line + 2 + at;
        found.push({ category: "mission town", en: match[1] ?? "", ru: "", line, from: "table" });
        found.push({ category: "mission title", en: match[2] ?? "", ru: match[3] ?? "", line, from: "table" });
      });
    }
  }
  return found;
}

/** `**English** (Русский)` anywhere in the text, with comma lists paired item by item. */
function fromProse(markdown: string, categories: Readonly<Record<string, string>>): Found[] {
  const found: Found[] = [];
  markdown.split("\n").forEach((text, at) => {
    for (const match of text.matchAll(/\*\*([^*|]+)\*\*\s+\(([^)]+)\)/g)) {
      const english = match[1] ?? "";
      const russian = match[2] ?? "";
      if (!CYRILLIC.test(russian) || CYRILLIC.test(english)) continue;
      const ens = english.split(",").map((part) => part.trim());
      const rus = russian.split(",").map((part) => part.trim());
      const paired = ens.length === rus.length ? ens : [english.trim()];
      paired.forEach((en, part) => {
        const ru = ens.length === rus.length ? (rus[part] ?? "") : russian.trim();
        found.push({ category: categories[en] ?? "setting term", en, ru, line: at + 1, from: "prose" });
      });
    }
    // Council pages and their counsellors: "**Overview** (the Chronicler: ...)".
    if (text.includes("counsellors (invented roles)")) {
      for (const match of text.matchAll(/\*\*([^*|]+)\*\*\s+\(the ([^:)]+)[:)]/g)) {
        found.push({ category: "counsellor", en: match[2] ?? "", ru: "", line: at + 1, from: "prose" });
      }
    }
  });
  return found;
}

function key(name: string): string {
  return name.toLowerCase().replace(/^the /, "");
}

/** The full name list: PRD tables first, then PRD prose, then the hand-added names. */
export function listNames(prd: string, list: NamingList): NameEntry[] {
  const generic = new Set(list.genericNames.map(key));
  const anyway = new Set(list.checkAnyway.map(key));
  const need = (category: string, en: string): CheckNeed => {
    if (anyway.has(key(en))) return "check";
    return generic.has(key(en)) || list.genericCategories.includes(category) ? "generic" : "check";
  };
  const seen = new Set<string>();
  const entries: NameEntry[] = [];
  const add = (category: string, en: string, ru: string, source: string, byHand: boolean): void => {
    if (seen.has(key(en))) return;
    seen.add(key(en));
    entries.push({ category, en, ru, source, byHand, need: need(category, en) });
  };
  for (const found of [...fromTables(parseTables(prd)), ...fromProse(prd, list.proseCategories)]) {
    add(found.category, found.en, found.ru, `prd.md:${String(found.line)} (${found.from})`, false);
  }
  for (const added of list.added) {
    add(added.category, added.en, added.ru ?? "", `by hand: ${added.source}`, true);
  }
  return entries;
}

/** Problems that make the list or the report untrustworthy. */
export function findProblems(prd: string, list: NamingList, entries: readonly NameEntry[]): string[] {
  const problems: string[] = [];
  const text = prd.toLowerCase();
  for (const added of list.added) {
    if (!text.includes(key(added.en))) problems.push(`hand-added name not found in the PRD: ${added.en}`);
  }
  for (const entry of entries) {
    if (entry.need === "check" && list.results[entry.en] === undefined) {
      problems.push(`no result recorded for: ${entry.en}`);
    }
  }
  const listed = new Set(entries.map((entry) => entry.en));
  for (const name of Object.keys(list.results)) {
    if (!listed.has(name)) problems.push(`result for a name that is not listed: ${name}`);
  }
  return problems;
}

export interface Counts {
  readonly listed: number;
  readonly generic: number;
  readonly checked: number;
  readonly clear: number;
  readonly weak: number;
  readonly collision: number;
  readonly notChecked: number;
}

export function countResults(entries: readonly NameEntry[], list: NamingList): Counts {
  const verdicts = entries
    .filter((entry) => entry.need === "check")
    .map((entry): Verdict => list.results[entry.en]?.verdict ?? "not checked");
  const count = (verdict: Verdict): number => verdicts.filter((each) => each === verdict).length;
  return {
    listed: entries.length,
    generic: entries.length - verdicts.length,
    checked: verdicts.length - count("not checked"),
    clear: count("clear"),
    weak: count("weak"),
    collision: count("collision"),
    notChecked: count("not checked"),
  };
}

const VERDICT_LABEL: Readonly<Record<Verdict, string>> = {
  clear: "clear",
  weak: "weak collision",
  collision: "**COLLISION**",
  "not checked": "not checked",
};

function cell(text: string): string {
  return text.replace(/\|/g, "\\|").replace(/\n/g, " ");
}

/** The Markdown result table: one row per listed name. */
export function formatReport(entries: readonly NameEntry[], list: NamingList): string {
  const rows = entries.map((entry) => {
    const result = list.results[entry.en];
    const verdict = entry.need === "generic"
      ? "generic, no check needed"
      : VERDICT_LABEL[result?.verdict ?? "not checked"];
    const hand = entry.byHand ? " (H)" : "";
    return `| ${[entry.category, cell(entry.en) + hand, cell(entry.ru) || "—", verdict,
      cell(result?.evidence ?? ""), cell(result?.proposal ?? "")].join(" | ")} |`;
  });
  return [
    "| Category | Name | Russian | Result | Evidence | Proposal or note |",
    "|---|---|---|---|---|---|",
    ...rows,
  ].join("\n");
}

export function formatCounts(counts: Counts): string {
  return [
    "| Listed | Generic, no check | Checked | Clear | Weak collision | Collision | Not checked |",
    "|---|---|---|---|---|---|---|",
    `| ${[counts.listed, counts.generic, counts.checked, counts.clear, counts.weak, counts.collision,
      counts.notChecked].map(String).join(" | ")} |`,
  ].join("\n");
}

export function formatList(entries: readonly NameEntry[]): string {
  return entries
    .map((entry) => [entry.need.padEnd(7), entry.category.padEnd(15), entry.en.padEnd(30),
      (entry.ru || "—").padEnd(26), entry.source].join("  ").trimEnd())
    .join("\n");
}

/** Replaces the text between `<!-- name:begin -->` and `<!-- name:end -->`. */
export function replaceSection(document: string, name: string, body: string): string {
  const begin = `<!-- ${name}:begin -->`;
  const end = `<!-- ${name}:end -->`;
  const from = document.indexOf(begin);
  const to = document.indexOf(end);
  if (from === -1 || to === -1 || to < from) throw new Error(`markers for "${name}" not found`);
  return `${document.slice(0, from + begin.length)}\n${body}\n${document.slice(to)}`;
}

function main(): void {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
  const prd = readFileSync(resolve(root, "docs/planning/prd.md"), "utf8");
  const list = JSON.parse(readFileSync(resolve(root, "docs/naming-list.json"), "utf8")) as NamingList;
  const entries = listNames(prd, list);
  const mode = process.argv[2] ?? "";
  if (mode === "--json") {
    console.log(JSON.stringify(entries, null, 2));
    return;
  }
  if (mode === "--report") {
    console.log(formatReport(entries, list));
  } else if (mode === "--write") {
    const path = resolve(root, "docs/naming-check.md");
    if (!existsSync(path)) throw new Error("docs/naming-check.md does not exist yet");
    const counts = formatCounts(countResults(entries, list));
    const report = replaceSection(replaceSection(readFileSync(path, "utf8"), "counts", counts),
      "names", formatReport(entries, list));
    writeFileSync(path, report);
    console.log(counts);
  } else {
    console.log(formatList(entries));
    const counts = countResults(entries, list);
    console.log(`\n${String(counts.listed)} names: ${String(counts.generic)} generic, ` +
      `${String(counts.listed - counts.generic)} to check, ` +
      `${String(entries.filter((entry) => entry.byHand).length)} added by hand`);
  }
  if (mode === "--report" || mode === "--write") {
    const problems = findProblems(prd, list, entries);
    for (const problem of problems) console.error(`naming check: ${problem}`);
    process.exitCode = problems.length === 0 ? 0 : 1;
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
