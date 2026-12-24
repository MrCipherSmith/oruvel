// Asset lint (AST-M8, NFR-ART-01): the checks every built `.glb` must pass. The numbers come
// from the style constants in @rc/asset-kit; docs/style-guide.md explains them.

import { readFileSync } from "node:fs";
import type { Document, Primitive } from "@gltf-transform/core";
import {
  ASSET_CATEGORIES, PALETTE, PALETTE_LIT_MATERIAL, STYLE, TEXEL_DENSITY, heightLimit, paletteUv, sizeLimitBytes,
  slotLinear, triangleBudget, type AssetCategory,
} from "@rc/asset-kit";
import { listFiles } from "./files.js";
import { readGlbDocument } from "./glb.js";
import { relativePosix } from "./paths.js";

export type LintRule =
  | "structure" | "triangle-budget" | "bounds" | "origin-axes" | "material" | "palette" | "texel-density" | "size";

export interface LintIssue {
  readonly rule: LintRule;
  readonly message: string;
}

export interface LintResult {
  readonly file: string;
  readonly triangles: number;
  readonly vertices: number;
  readonly bytes: number;
  readonly triangleBudget: number | null;
  readonly sizeLimit: number | null;
  /** Every issue is an error: the lint has no warnings. */
  readonly issues: readonly LintIssue[];
}

const EPS = STYLE.grid / 2;
const COLOUR_TOLERANCE = 1e-4;
const UV_TOLERANCE = 1e-6;

interface Declared {
  readonly category: AssetCategory;
  readonly w: number;
  readonly d: number;
}

function readDeclared(doc: Document, issues: LintIssue[]): Declared | null {
  const node = doc.getRoot().listNodes()[0];
  const rc = node?.getExtras()["rc"];
  if (typeof rc !== "object" || rc === null) {
    issues.push({ rule: "structure", message: "the node has no `rc` extras (id, category, footprint)" });
    return null;
  }
  const { category, footprint } = rc as { category?: unknown; footprint?: unknown };
  const fp = Array.isArray(footprint) ? (footprint as unknown[]) : [];
  const w = fp[0];
  const d = fp[1];
  if (
    typeof category !== "string" || !(ASSET_CATEGORIES as readonly string[]).includes(category) ||
    typeof w !== "number" || typeof d !== "number" || !Number.isInteger(w) || !Number.isInteger(d) || w < 1 || d < 1
  ) {
    issues.push({ rule: "structure", message: "`rc` extras need a known category and a whole-tile footprint" });
    return null;
  }
  return { category: category as AssetCategory, w, d };
}

function checkStructure(doc: Document, issues: LintIssue[]): Primitive | null {
  const root = doc.getRoot();
  const push = (message: string): void => {
    issues.push({ rule: "structure", message });
  };
  if (root.listScenes().length !== 1) push(`expected 1 scene, found ${root.listScenes().length}`);
  if (root.listNodes().length !== 1) push(`expected 1 node, found ${root.listNodes().length}`);
  if (root.listMeshes().length !== 1) push(`expected 1 mesh, found ${root.listMeshes().length}`);
  if (root.listSkins().length + root.listAnimations().length + root.listCameras().length > 0) {
    push("skins, animations and cameras are not allowed in a building or prop mesh");
  }
  if (root.listExtensionsUsed().length > 0) {
    push(`glTF extensions are not allowed: ${root.listExtensionsUsed().map((e) => e.extensionName).join(", ")}`);
  }
  const primitives = root.listMeshes()[0]?.listPrimitives() ?? [];
  if (primitives.length !== 1) push(`expected 1 primitive, found ${primitives.length}`);
  const primitive = primitives[0];
  if (primitive === undefined) return null;
  if (primitive.getMode() !== 4) push("the primitive must be a triangle list");
  for (const semantic of ["POSITION", "NORMAL", "COLOR_0", "TEXCOORD_0"]) {
    if (primitive.getAttribute(semantic) === null) push(`attribute ${semantic} is missing`);
  }
  if (primitive.getIndices() === null) push("the primitive has no indices");
  if (primitive.getAttribute("POSITION") === null || primitive.getIndices() === null) return null;
  return primitive;
}

function checkMaterial(doc: Document, primitive: Primitive | null, issues: LintIssue[]): void {
  const root = doc.getRoot();
  const push = (message: string): void => {
    issues.push({ rule: "material", message });
  };
  const materials = root.listMaterials();
  if (root.listTextures().length > 0) push(`embedded textures are not allowed (found ${root.listTextures().length})`);
  if (materials.length !== 1) {
    push(`expected exactly the "${PALETTE_LIT_MATERIAL}" material, found ${materials.length} materials`);
  }
  const material = primitive?.getMaterial() ?? null;
  if (material === null) {
    push("the primitive has no material");
    return;
  }
  if (material.getName() !== PALETTE_LIT_MATERIAL) {
    push(`material "${material.getName()}" is not approved; only "${PALETTE_LIT_MATERIAL}" is`);
  }
  if (material.getBaseColorFactor().some((c) => c !== 1)) push("the base colour factor must be white: colour comes from the palette");
  if (material.getMetallicFactor() !== 0 || material.getRoughnessFactor() !== 1) push("metallic must be 0 and roughness 1");
  if (material.getEmissiveFactor().some((c) => c !== 0)) push("emissive must be black");
  if (material.getAlphaMode() !== "OPAQUE" || material.getDoubleSided()) push("the material must be opaque and single-sided");
}

function checkPalette(primitive: Primitive, issues: LintIssue[]): void {
  const colour = primitive.getAttribute("COLOR_0");
  const uv = primitive.getAttribute("TEXCOORD_0");
  if (colour === null || uv === null) return;
  const slots = PALETTE.map((_, i) => ({ linear: slotLinear(i), uv: paletteUv(i) }));
  const c: number[] = [];
  const t: number[] = [];
  let offPalette = 0;
  let uvMismatch = 0;
  let example = "";
  for (let v = 0; v < colour.getCount(); v++) {
    colour.getElement(v, c);
    uv.getElement(v, t);
    const slot = slots.findIndex((s) =>
      Math.abs(s.linear[0] - (c[0] ?? -1)) <= COLOUR_TOLERANCE &&
      Math.abs(s.linear[1] - (c[1] ?? -1)) <= COLOUR_TOLERANCE &&
      Math.abs(s.linear[2] - (c[2] ?? -1)) <= COLOUR_TOLERANCE);
    const found = slots[slot];
    if (found === undefined) {
      offPalette += 1;
      if (example === "") example = `vertex ${v} has linear colour (${c.slice(0, 3).map((x) => x.toFixed(4)).join(", ")})`;
      continue;
    }
    if (Math.abs(found.uv[0] - (t[0] ?? -1)) > UV_TOLERANCE || Math.abs(found.uv[1] - (t[1] ?? -1)) > UV_TOLERANCE) {
      uvMismatch += 1;
    }
  }
  if (offPalette > 0) {
    issues.push({ rule: "palette", message: `${offPalette} vertices use a colour that is not a palette slot (${example})` });
  }
  if (uvMismatch > 0) {
    issues.push({ rule: "palette", message: `${uvMismatch} vertices have a palette coordinate that does not match their colour's slot` });
  }
}

function checkGeometry(primitive: Primitive, declared: Declared | null, issues: LintIssue[]): number {
  const position = primitive.getAttribute("POSITION");
  const indices = primitive.getIndices()?.getArray();
  if (position === null || indices === null || indices === undefined) return 0;
  const p = position.getArray();
  if (p === null) return 0;
  const triangles = indices.length / 3;

  let minY = Infinity, maxY = -Infinity, maxX = 0, maxZ = 0;
  let bad = false;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i] ?? NaN, y = p[i + 1] ?? NaN, z = p[i + 2] ?? NaN;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) bad = true;
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    maxX = Math.max(maxX, Math.abs(x));
    maxZ = Math.max(maxZ, Math.abs(z));
  }
  if (bad) issues.push({ rule: "structure", message: "a position is not a finite number" });

  // Origin and axes: on the ground at y = 0, +Y up, nothing below the ground.
  if (Math.abs(minY) > EPS) {
    issues.push({ rule: "origin-axes", message: `the lowest point is at y = ${minY.toFixed(4)}; a mesh must stand on y = 0 (+Y up)` });
  }
  let groundFaces = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const ya = p[(indices[t] ?? 0) * 3 + 1] ?? 1;
    const yb = p[(indices[t + 1] ?? 0) * 3 + 1] ?? 1;
    const yc = p[(indices[t + 2] ?? 0) * 3 + 1] ?? 1;
    if (Math.abs(ya) <= EPS && Math.abs(yb) <= EPS && Math.abs(yc) <= EPS) groundFaces += 1;
  }
  if (groundFaces > 0) {
    issues.push({ rule: "origin-axes", message: `${groundFaces} triangles lie on the ground plane (hidden bottom faces are not allowed)` });
  }
  const normal = primitive.getAttribute("NORMAL");
  if (normal !== null) {
    const n: number[] = [];
    let notUnit = 0;
    for (let v = 0; v < normal.getCount(); v++) {
      normal.getElement(v, n);
      if (Math.abs(Math.hypot(n[0] ?? 0, n[1] ?? 0, n[2] ?? 0) - 1) > 1e-3) notUnit += 1;
    }
    if (notUnit > 0) issues.push({ rule: "structure", message: `${notUnit} normals are not unit length` });
  }

  if (declared !== null) {
    const { category, w, d } = declared;
    const budget = triangleBudget(category, w, d);
    if (triangles > budget) {
      issues.push({ rule: "triangle-budget", message: `${triangles} triangles; the budget for a ${w}x${d} ${category} mesh is ${budget}` });
    }
    if (maxX > w / 2 + EPS || maxZ > d / 2 + EPS) {
      issues.push({
        rule: "bounds",
        message: `the mesh reaches x = +/-${maxX.toFixed(3)}, z = +/-${maxZ.toFixed(3)}; a ${w}x${d} footprint allows +/-${w / 2} and +/-${d / 2}`,
      });
    }
    const limit = heightLimit(category, w, d);
    if (maxY > limit + EPS) {
      issues.push({ rule: "bounds", message: `height ${maxY.toFixed(3)} is over the limit ${limit} for a ${w}x${d} ${category} mesh` });
    }
  }
  return triangles;
}

/** Texel density of the detail UV set (TEXCOORD_1). Palette-only meshes have none and are exempt. */
function checkTexelDensity(primitive: Primitive, issues: LintIssue[]): void {
  const uv = primitive.getAttribute("TEXCOORD_1")?.getArray();
  const p = primitive.getAttribute("POSITION")?.getArray();
  const indices = primitive.getIndices()?.getArray();
  if (uv === null || uv === undefined || p === null || p === undefined || indices === null || indices === undefined) return;
  const lo = TEXEL_DENSITY.texelsPerUnit * (1 - TEXEL_DENSITY.tolerance);
  const hi = TEXEL_DENSITY.texelsPerUnit * (1 + TEXEL_DENSITY.tolerance);
  let outside = 0;
  let worst: number = TEXEL_DENSITY.texelsPerUnit;
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [indices[t] ?? 0, indices[t + 1] ?? 0, indices[t + 2] ?? 0];
    const ux = (p[b * 3] ?? 0) - (p[a * 3] ?? 0), uy = (p[b * 3 + 1] ?? 0) - (p[a * 3 + 1] ?? 0), uz = (p[b * 3 + 2] ?? 0) - (p[a * 3 + 2] ?? 0);
    const vx = (p[c * 3] ?? 0) - (p[a * 3] ?? 0), vy = (p[c * 3 + 1] ?? 0) - (p[a * 3 + 1] ?? 0), vz = (p[c * 3 + 2] ?? 0) - (p[a * 3 + 2] ?? 0);
    const worldArea = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    const s1 = (uv[b * 2] ?? 0) - (uv[a * 2] ?? 0), t1 = (uv[b * 2 + 1] ?? 0) - (uv[a * 2 + 1] ?? 0);
    const s2 = (uv[c * 2] ?? 0) - (uv[a * 2] ?? 0), t2 = (uv[c * 2 + 1] ?? 0) - (uv[a * 2 + 1] ?? 0);
    const uvArea = Math.abs(s1 * t2 - s2 * t1) / 2;
    if (worldArea === 0) continue;
    const density = Math.sqrt(uvArea / worldArea) * TEXEL_DENSITY.atlasSize;
    if (density < lo || density > hi) {
      outside += 1;
      if (Math.abs(density - TEXEL_DENSITY.texelsPerUnit) > Math.abs(worst - TEXEL_DENSITY.texelsPerUnit)) worst = density;
    }
  }
  if (outside > 0) {
    issues.push({
      rule: "texel-density",
      message: `${outside} triangles have a detail texel density outside ${lo}..${hi} texels per unit (worst ${worst.toFixed(1)})`,
    });
  }
}

/** Lints one `.glb`. `file` is only used as a label. */
export async function lintGlb(bytes: Uint8Array, file: string): Promise<LintResult> {
  const issues: LintIssue[] = [];
  let doc: Document;
  try {
    doc = await readGlbDocument(bytes);
  } catch (e) {
    issues.push({ rule: "structure", message: `not a readable .glb: ${(e as Error).message}` });
    return { file, triangles: 0, vertices: 0, bytes: bytes.length, triangleBudget: null, sizeLimit: null, issues };
  }
  const primitive = checkStructure(doc, issues);
  const declared = readDeclared(doc, issues);

  const node = doc.getRoot().listNodes()[0];
  if (node !== undefined) {
    const identity =
      node.getTranslation().every((v) => v === 0) &&
      node.getScale().every((v) => v === 1) &&
      node.getRotation().every((v, i) => v === (i === 3 ? 1 : 0));
    if (!identity) issues.push({ rule: "origin-axes", message: "the node must have no translation, rotation or scale" });
  }

  checkMaterial(doc, primitive, issues);
  let triangles = 0;
  if (primitive !== null) {
    triangles = checkGeometry(primitive, declared, issues);
    checkPalette(primitive, issues);
    checkTexelDensity(primitive, issues);
  }

  const sizeLimit = declared === null ? null : sizeLimitBytes(declared.category, declared.w, declared.d);
  if (sizeLimit !== null && bytes.length > sizeLimit) {
    issues.push({ rule: "size", message: `${bytes.length} bytes; the limit for this footprint is ${sizeLimit}` });
  }
  return {
    file,
    triangles,
    vertices: primitive?.getAttribute("POSITION")?.getCount() ?? 0,
    bytes: bytes.length,
    triangleBudget: declared === null ? null : triangleBudget(declared.category, declared.w, declared.d),
    sizeLimit,
    issues,
  };
}

export interface LintReport {
  readonly files: number;
  readonly errors: number;
  readonly results: readonly LintResult[];
}

/** Lints every `.glb` under a directory. A directory with no meshes is an error: nothing was checked. */
export async function lintDirectory(dir: string): Promise<LintReport> {
  const results: LintResult[] = [];
  for (const file of listFiles(dir, ".glb")) {
    results.push(await lintGlb(new Uint8Array(readFileSync(file)), relativePosix(dir, file)));
  }
  const errors = results.reduce((sum, r) => sum + r.issues.length, 0);
  return { files: results.length, errors, results };
}

export function formatLintReport(report: LintReport): string {
  const lines: string[] = [];
  for (const r of report.results) {
    const status = r.issues.length === 0 ? "ok  " : "FAIL";
    lines.push(
      `${status} ${r.file}  ${r.triangles}/${r.triangleBudget ?? "?"} triangles, ${r.vertices} vertices, ${r.bytes}/${r.sizeLimit ?? "?"} bytes`,
    );
    for (const issue of r.issues) lines.push(`       [${issue.rule}] ${issue.message}`);
  }
  lines.push(`asset lint: ${report.files} files, ${report.errors} errors`);
  return lines.join("\n");
}
