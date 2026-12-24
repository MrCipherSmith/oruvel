// The origin-log record: one JSON object per line in `assets/origin-log/*.jsonl`, one record
// per shipped non-code file or per generated family (AST-M10, FR-ORG-04). The fields are those
// of docs/planning/architecture.md, "Asset Pipeline"; the kind "data" (rule tables and scene
// descriptions) was added with M1-46, when the content files joined the check.

export const KINDS = ["mesh", "texture", "ui-image", "font", "audio", "music", "text", "map", "animation", "data"] as const;

export const METHODS = ["code", "blender-script", "ai-image", "ai-3d", "ai-audio", "cc0", "ofl-font", "own-manual"] as const;

/** Licences a shipped file may have (AST-M11). `ai-terms:<service>:<plan>` records the AI service's terms. */
export const FIXED_LICENCES = ["own-work", "CC0-1.0", "OFL-1.1"] as const;
const AI_TERMS = /^ai-terms:[A-Za-z0-9._-]+:[A-Za-z0-9._-]+$/;

export interface OriginRecord {
  readonly id: string;
  /** Repository-relative paths or globs (`*`, `**`, `?`) of the files the record covers. */
  readonly paths: readonly string[];
  readonly kind: (typeof KINDS)[number];
  readonly method: (typeof METHODS)[number];
  /** Recipe or script path and commit, or the source address. */
  readonly source: string;
  /** Tool or model name exactly as its vendor or user states it. */
  readonly tool: string;
  readonly toolVersion: string;
  readonly prompt: string | null;
  readonly seed: string | number | null;
  readonly licence: string;
  readonly licenceUrl: string | null;
  readonly licenceReadOn: string | null;
  /** The person who made or accepted the file. */
  readonly author: string;
  readonly date: string;
  /** "none" or a description. */
  readonly humanEdits: string;
  readonly originalityCheck: { readonly by: string; readonly on: string; readonly note: string };
}

const FIELDS = [
  "id", "paths", "kind", "method", "source", "tool", "toolVersion", "prompt", "seed", "licence", "licenceUrl",
  "licenceReadOn", "author", "date", "humanEdits", "originalityCheck",
] as const;

export function isAllowedLicence(licence: string): boolean {
  return (FIXED_LICENCES as readonly string[]).includes(licence) || AI_TERMS.test(licence);
}

/** True for records that rest on someone else's terms: AI output, CC0 and OFL material. */
export function needsLicenceEvidence(record: Pick<OriginRecord, "method" | "licence">): boolean {
  return record.method.startsWith("ai-") || record.method === "cc0" || record.method === "ofl-font" ||
    record.licence === "CC0-1.0" || record.licence === "OFL-1.1" || record.licence.startsWith("ai-terms:");
}

export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Checks one parsed line against the schema (rule 2). Returns the problems found; an empty list
 * means `value` is an OriginRecord. Licence allow-list and licence evidence are separate rules.
 */
export function validateRecord(value: unknown): string[] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return ["a record must be a JSON object"];
  const r = value as Record<string, unknown>;
  const problems: string[] = [];
  for (const key of Object.keys(r)) {
    if (!(FIELDS as readonly string[]).includes(key)) problems.push(`unknown field "${key}"`);
  }
  for (const key of FIELDS) {
    if (!(key in r)) problems.push(`missing field "${key}"`);
  }
  if (problems.length > 0) return problems;

  if (!nonEmpty(r["id"]) || !/^[a-z0-9][a-z0-9._-]*$/.test(r["id"])) problems.push('"id" must be lower-case letters, digits, dots, dashes and underscores');
  const paths = r["paths"];
  if (!Array.isArray(paths) || paths.length === 0 || !paths.every(nonEmpty)) {
    problems.push('"paths" must be a non-empty list of paths or globs');
  } else if (paths.some((p: string) => p.startsWith("/") || p.includes("\\") || p.split("/").includes(".."))) {
    problems.push('"paths" must be repository-relative with forward slashes');
  }
  if (!(KINDS as readonly unknown[]).includes(r["kind"])) problems.push(`"kind" must be one of ${KINDS.join(", ")}`);
  if (!(METHODS as readonly unknown[]).includes(r["method"])) problems.push(`"method" must be one of ${METHODS.join(", ")}`);
  for (const key of ["source", "tool", "toolVersion", "licence", "author", "humanEdits"] as const) {
    if (!nonEmpty(r[key])) problems.push(`"${key}" must be a non-empty string`);
  }
  if (r["prompt"] !== null && !nonEmpty(r["prompt"])) problems.push('"prompt" must be null or the prompt text or its file path');
  if (r["seed"] !== null && typeof r["seed"] !== "number" && !nonEmpty(r["seed"])) problems.push('"seed" must be null, a number or a string');
  if (r["licenceUrl"] !== null && !(typeof r["licenceUrl"] === "string" && /^https?:\/\/\S+$/.test(r["licenceUrl"]))) {
    problems.push('"licenceUrl" must be null or an http(s) address');
  }
  if (r["licenceReadOn"] !== null && !isDate(r["licenceReadOn"])) problems.push('"licenceReadOn" must be null or a date (YYYY-MM-DD)');
  if (!isDate(r["date"])) problems.push('"date" must be a date (YYYY-MM-DD)');
  const check = r["originalityCheck"];
  if (typeof check !== "object" || check === null || Array.isArray(check)) {
    problems.push('"originalityCheck" must be an object with by, on and note');
  } else {
    const c = check as Record<string, unknown>;
    if (Object.keys(c).some((k) => !["by", "on", "note"].includes(k))) problems.push('"originalityCheck" has an unknown field');
    if (!nonEmpty(c["by"])) problems.push('"originalityCheck.by" must be a non-empty string');
    if (!isDate(c["on"])) problems.push('"originalityCheck.on" must be a date (YYYY-MM-DD)');
    if (!nonEmpty(c["note"])) problems.push('"originalityCheck.note" must be a non-empty string');
  }
  // AST-M12: an AI output without its prompt is not a complete record.
  if (typeof r["method"] === "string" && r["method"].startsWith("ai-") && r["prompt"] === null) {
    problems.push('an AI record must give its "prompt" (text or file path)');
  }
  return problems;
}
