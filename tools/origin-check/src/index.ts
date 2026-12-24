// @rc/origin-check: the origin-log schema and the five-rule check (AST-M10, AST-M11).

export { formatOriginReport, readConfig, runOriginCheck, walk } from "./check.js";
export type { OriginConfig, OriginError, OriginReport } from "./check.js";
export { globToRegExp, hasWildcard, matchesGlob, staticPrefix } from "./glob.js";
export { FIXED_LICENCES, KINDS, METHODS, isAllowedLicence, isDate, needsLicenceEvidence, validateRecord } from "./schema.js";
export type { OriginRecord } from "./schema.js";
