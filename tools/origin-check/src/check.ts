// The origin check (AST-M11, NFR-ORG-01). Five rules; any failure fails the build:
//   1. every shipped non-code file matches exactly one log record, by path or glob;
//   2. every record validates against the schema (and record ids are unique);
//   3. every record's licence is in the allow-list;
//   4. every record path or glob matches at least one existing file (no stale records);
//   5. AI, CC0 and OFL records have `licenceUrl` and `licenceReadOn`.

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { hasWildcard, matchesGlob, staticPrefix } from "./glob.js";
import { isAllowedLicence, needsLicenceEvidence, validateRecord, type OriginRecord } from "./schema.js";

export interface OriginConfig {
  /** Directory of the `*.jsonl` log files, relative to the root. */
  readonly logDir: string;
  /** Globs of the files that ship. */
  readonly shipped: readonly string[];
  /** Globs inside `shipped` that do not ship (review sheets, reports). */
  readonly notShipped: readonly string[];
  /** Extensions of code files, which need no origin record. */
  readonly codeExtensions: readonly string[];
}

export interface OriginError {
  readonly rule: 1 | 2 | 3 | 4 | 5;
  readonly message: string;
}

export interface OriginReport {
  readonly shippedFiles: readonly string[];
  readonly records: number;
  readonly coveredFiles: number;
  /** Share of shipped files with exactly one record, in percent (100 when nothing ships). */
  readonly coverage: number;
  readonly errors: readonly OriginError[];
}

const SKIPPED_DIRS = new Set(["node_modules", ".git"]);

/** Every file under `root/dir`, as root-relative forward-slash paths, sorted. */
export function walk(root: string, dir: string): string[] {
  const out: string[] = [];
  const visit = (rel: string): void => {
    const full = rel === "" ? root : join(root, rel);
    let names: string[];
    try {
      names = readdirSync(full).sort();
    } catch {
      return;
    }
    for (const name of names) {
      if (SKIPPED_DIRS.has(name)) continue;
      const child = rel === "" ? name : `${rel}/${name}`;
      if (statSync(join(root, child)).isDirectory()) visit(child);
      else out.push(child);
    }
  };
  visit(dir);
  return out;
}

function filesMatching(root: string, patterns: readonly string[]): string[] {
  const found = new Set<string>();
  for (const pattern of patterns) {
    if (!hasWildcard(pattern)) {
      if (existsSync(join(root, pattern)) && statSync(join(root, pattern)).isFile()) found.add(pattern);
      continue;
    }
    for (const file of walk(root, staticPrefix(pattern))) {
      if (matchesGlob(pattern, file)) found.add(file);
    }
  }
  return [...found].sort();
}

interface LoadedRecord {
  readonly record: OriginRecord;
  readonly where: string;
}

function loadLog(root: string, logDir: string, errors: OriginError[]): LoadedRecord[] {
  const records: LoadedRecord[] = [];
  const ids = new Map<string, string>();
  for (const file of walk(root, logDir).filter((f) => f.endsWith(".jsonl"))) {
    const lines = readFileSync(join(root, file), "utf8").split("\n");
    lines.forEach((line, i) => {
      if (line.trim() === "") return;
      const where = `${file}:${i + 1}`;
      let value: unknown;
      try {
        value = JSON.parse(line);
      } catch {
        errors.push({ rule: 2, message: `${where}: not valid JSON` });
        return;
      }
      const problems = validateRecord(value);
      if (problems.length > 0) {
        const id = typeof value === "object" && value !== null ? String((value as { id?: unknown }).id ?? "?") : "?";
        errors.push({ rule: 2, message: `${where}: record "${id}" is invalid: ${problems.join("; ")}` });
        return;
      }
      const record = value as OriginRecord;
      const earlier = ids.get(record.id);
      if (earlier !== undefined) {
        errors.push({ rule: 2, message: `${where}: record id "${record.id}" is already used at ${earlier}` });
        return;
      }
      ids.set(record.id, where);
      records.push({ record, where });
    });
  }
  return records;
}

export function runOriginCheck(root: string, config: OriginConfig): OriginReport {
  const errors: OriginError[] = [];
  const records = loadLog(root, config.logDir, errors);

  const excluded = (file: string): boolean =>
    config.notShipped.some((pattern) => matchesGlob(pattern, file)) ||
    config.codeExtensions.some((ext) => file.endsWith(ext));
  const shippedFiles = filesMatching(root, config.shipped).filter((file) => !excluded(file));

  // Rule 1: exactly one record per shipped file.
  let coveredFiles = 0;
  for (const file of shippedFiles) {
    const owners = records.filter(({ record }) => record.paths.some((pattern) => matchesGlob(pattern, file)));
    if (owners.length === 1) coveredFiles += 1;
    else if (owners.length === 0) errors.push({ rule: 1, message: `${file}: no origin record` });
    else errors.push({ rule: 1, message: `${file}: matched by ${owners.length} records (${owners.map((o) => o.record.id).join(", ")})` });
  }

  for (const { record, where } of records) {
    // Rule 3: licence allow-list.
    if (!isAllowedLicence(record.licence)) {
      errors.push({ rule: 3, message: `${where}: record "${record.id}" has licence "${record.licence}", which is not allowed` });
    }
    // Rule 4: no stale records.
    for (const pattern of record.paths) {
      if (filesMatching(root, [pattern]).length === 0) {
        errors.push({ rule: 4, message: `${where}: record "${record.id}" path "${pattern}" matches no file` });
      }
    }
    // Rule 5: licence evidence for material under someone else's terms.
    if (needsLicenceEvidence(record) && (record.licenceUrl === null || record.licenceReadOn === null)) {
      errors.push({ rule: 5, message: `${where}: record "${record.id}" (${record.method}, ${record.licence}) needs licenceUrl and licenceReadOn` });
    }
  }

  const coverage = shippedFiles.length === 0 ? 100 : (coveredFiles / shippedFiles.length) * 100;
  return { shippedFiles, records: records.length, coveredFiles, coverage, errors };
}

export function formatOriginReport(report: OriginReport): string {
  const lines = [...report.errors].sort((a, b) => a.rule - b.rule).map((e) => `FAIL rule ${e.rule}: ${e.message}`);
  lines.push(
    `origin check: ${report.shippedFiles.length} shipped files, ${report.records} records, ` +
    `coverage ${report.coverage.toFixed(0)}% (${report.coveredFiles}/${report.shippedFiles.length}), ${report.errors.length} errors`,
  );
  return lines.join("\n");
}

export function readConfig(file: string): OriginConfig {
  const json = JSON.parse(readFileSync(file, "utf8")) as Partial<Record<keyof OriginConfig, unknown>>;
  const list = (key: keyof OriginConfig): string[] => {
    const value = json[key];
    if (!Array.isArray(value) || !value.every((v) => typeof v === "string")) throw new Error(`${file}: "${key}" must be a list of strings`);
    return value as string[];
  };
  if (typeof json.logDir !== "string") throw new Error(`${file}: "logDir" must be a string`);
  return { logDir: json.logDir, shipped: list("shipped"), notShipped: list("notShipped"), codeExtensions: list("codeExtensions") };
}
