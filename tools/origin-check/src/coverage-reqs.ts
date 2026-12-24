// Requirement coverage audit (roadmap M1-23): which requirement ids (FR-*, NFR-*) that the
// roadmap gives to milestones M0 and M1 are named by a test or a scenario file.
//
// It reads names, nothing else: a test that names an id may check only a part of the
// requirement, and a test that checks a requirement without naming its id is not seen.

export interface RoadmapTask {
  readonly id: string;
  readonly requirements: readonly string[];
}

export interface TestFile {
  readonly path: string;
  readonly text: string;
}

export interface CoverageRow {
  readonly requirement: string;
  /** Tasks whose "Ids" cell names the requirement. Empty: only a milestone's scope text names it. */
  readonly tasks: readonly string[];
  /** Milestones whose scope text names the requirement. */
  readonly scopes: readonly string[];
  /** Test and scenario files that name the requirement. */
  readonly files: readonly string[];
}

export interface CoverageAudit {
  readonly rows: readonly CoverageRow[];
  /** Ids the roadmap uses that the PRD does not define. */
  readonly undefinedIds: readonly string[];
}

// An id, then its short forms: a range `FR-ORG-01..07` and a list `FR-FARM-01, 02, 03`. A
// list number has two digits and may carry a remark: `FR-WALK-04 (state), 05`. What follows
// must not be a digit, a letter or a dot with a digit, so `, 250 residents` is not read as an id.
const ID = /\b((?:FR|NFR)-[A-Z0-9]*[A-Z][A-Z0-9]*)-(\d{2})(?!\d)((?:\.\.(?:(?:FR|NFR)-[A-Z0-9]+-)?\d{2}(?!\d)|(?: \([^()]*\))?, \d{2}(?![\dA-Za-z%]|\.\d))*)/g;

/** Every requirement id a text names, with ranges and lists written out; sorted, no repeats. */
export function requirementIds(text: string): string[] {
  const found = new Set<string>();
  // A comment may break a list over two lines: join `, 03,\n// 04`.
  const joined = text.replace(/,\s*\n\s*(?:\/\/|\*)?\s*/g, ", ");
  for (const match of joined.matchAll(ID)) {
    const family = match[1] as string;
    let last = Number(match[2]);
    const add = (n: number): void => void found.add(`${family}-${String(n).padStart(2, "0")}`);
    add(last);
    const tail = (match[3] ?? "").replace(/\([^()]*\)/g, "");
    for (const part of tail.matchAll(/(\.\.|, )(?:(?:FR|NFR)-[A-Z0-9]+-)?(\d{2})/g)) {
      const next = Number(part[2]);
      if (part[1] === "..") for (let n = last + 1; n <= next; n++) add(n);
      else add(next);
      last = next;
    }
  }
  return [...found].sort();
}

/** Ids the PRD defines: the first cell of a table row, or the start of a list item. */
export function definedRequirements(prd: string): string[] {
  const found = new Set<string>();
  for (const line of prd.split("\n")) {
    const match = /^(?:\| *|- )\**((?:FR|NFR)-[A-Z0-9]+-\d{2})\b/.exec(line);
    if (match) found.add(match[1] as string);
  }
  return [...found].sort();
}

/** The task rows `| M1-23 | title | description | depends on | ids | ...` of the given milestones. */
export function roadmapTasks(roadmap: string, milestones: readonly string[]): RoadmapTask[] {
  const tasks: RoadmapTask[] = [];
  let idsColumn = -1;
  for (const line of roadmap.split("\n")) {
    if (!line.startsWith("|")) {
      idsColumn = -1;
      continue;
    }
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    if (cells[0] === "ID") idsColumn = cells.indexOf("Ids");
    const id = cells[0] ?? "";
    if (idsColumn === -1 || !milestones.some((m) => new RegExp(`^${m}-\\d+$`).test(id))) continue;
    tasks.push({ id, requirements: requirementIds(cells[idsColumn] ?? "") });
  }
  return tasks;
}

/** Ids in the "Requirement ids:" text of a milestone's section. */
export function scopeRequirements(roadmap: string, milestone: string): string[] {
  const lines = roadmap.split("\n");
  const start = lines.findIndex((line) => line.startsWith(`### ${milestone}.`));
  if (start === -1) return [];
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^#{1,3} /.test(line));
  const line = (end === -1 ? rest : rest.slice(0, end)).find((l) => l.includes("Requirement ids:")) ?? "";
  return requirementIds(line.slice(line.indexOf("Requirement ids:")));
}

export function auditCoverage(prd: string, roadmap: string, milestones: readonly string[], tests: readonly TestFile[]): CoverageAudit {
  const defined = new Set(definedRequirements(prd));
  const tasks = roadmapTasks(roadmap, milestones);
  const scopes = milestones.map((id) => ({ id, requirements: scopeRequirements(roadmap, id) }));
  const wanted = [...new Set([...tasks, ...scopes].flatMap((x) => x.requirements))].sort();
  const named = tests.map((test) => ({ path: test.path, ids: new Set(requirementIds(test.text)) }));
  return {
    rows: wanted.map((requirement) => ({
      requirement,
      tasks: tasks.filter((task) => task.requirements.includes(requirement)).map((task) => task.id),
      scopes: scopes.filter((scope) => scope.requirements.includes(requirement)).map((scope) => scope.id),
      files: named.filter((test) => test.ids.has(requirement)).map((test) => test.path),
    })),
    undefinedIds: wanted.filter((id) => !defined.has(id)),
  };
}

/** The report as Markdown: totals, the uncovered ids, then the whole table. */
export function formatCoverage(audit: CoverageAudit, milestones: readonly string[], testFiles: number): string {
  const uncovered = audit.rows.filter((row) => row.files.length === 0);
  const taskText = (row: CoverageRow): string =>
    row.tasks.length > 0 ? row.tasks.join(", ") : `no task (scope of ${row.scopes.join(", ")})`;
  const list = (ids: readonly string[]): string => (ids.length === 0 ? "none" : ids.join(", "));
  return [
    "# Requirement coverage, milestones " + milestones.join(" and "),
    "",
    "Generated by `pnpm coverage:reqs` (roadmap M1-23, `tools/origin-check/src/coverage-reqs.ts`). Do not edit by hand.",
    "",
    "The ids are the FR and NFR ids that the roadmap gives to a task of these milestones (column \"Ids\") or",
    "names in a milestone's scope. A test counts when it names the id: every `*.test.ts` file and every",
    "file of `tests/` (scenarios, replays) is one test here. The count says that an id is named, not that",
    "the requirement is fully checked; a test that checks a rule without naming its id is not seen. The",
    "browser checks of `tools/shots` and checks by hand are not counted.",
    "",
    `- Requirement ids: ${String(audit.rows.length)}`,
    `- Named by at least one test: ${String(audit.rows.length - uncovered.length)}`,
    `- Named by no test: ${String(uncovered.length)}`,
    `- Test and scenario files read: ${String(testFiles)}`,
    `- In a milestone's scope but on no task: ${list(audit.rows.filter((row) => row.tasks.length === 0).map((row) => row.requirement))}`,
    `- Used by the roadmap but not defined in the PRD: ${list(audit.undefinedIds)}`,
    "",
    "## Ids no test names",
    "",
    "| Id | Task |",
    "|---|---|",
    ...uncovered.map((row) => `| ${row.requirement} | ${taskText(row)} |`),
    "",
    "## All ids",
    "",
    "| Id | Task | Tests naming it | Files |",
    "|---|---|---|---|",
    ...audit.rows.map((row) =>
      `| ${row.requirement} | ${taskText(row)} | ${row.files.length === 0 ? "none" : String(row.files.length)} | ${row.files.map((f) => `\`${f}\``).join(", ")} |`),
    "",
  ].join("\n");
}
