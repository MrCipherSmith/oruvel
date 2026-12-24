import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { lintDirectory, lintGlb, type LintRule } from "./lint.js";
import { HUT_RECIPE, glbOf, tamper, tempDir } from "./testkit.js";

async function rulesHit(bytes: Uint8Array): Promise<LintRule[]> {
  const result = await lintGlb(bytes, "test.glb");
  return [...new Set(result.issues.map((i) => i.rule))];
}

function withParts(parts: unknown[]): unknown {
  return { ...HUT_RECIPE, parts };
}

describe("asset lint", () => {
  it("passes a mesh that follows the style guide", async () => {
    const result = await lintGlb(await glbOf(HUT_RECIPE), "test_hut.glb");
    expect(result.issues).toEqual([]);
    expect(result.triangles).toBeGreaterThan(50);
    expect(result.triangleBudget).toBe(300);
    expect(result.bytes).toBeLessThan(result.sizeLimit ?? 0);
  });

  it("fails on a deliberately off-palette asset", async () => {
    const good = await glbOf(HUT_RECIPE);
    const offPalette = await tamper(good, (doc) => {
      const colour = doc.getRoot().listMeshes()[0]?.listPrimitives()[0]?.getAttribute("COLOR_0");
      colour?.setElement(5, [1, 0, 1]);
    });
    const result = await lintGlb(offPalette, "off_palette.glb");
    expect(result.issues.map((i) => i.rule)).toEqual(["palette"]);
    expect(result.issues[0]?.message).toMatch(/1 vertices use a colour that is not a palette slot \(vertex 5/);

    // The command fails too: a directory with this file in it reports errors.
    const dir = tempDir("lint");
    writeFileSync(join(dir, "good.glb"), good);
    expect((await lintDirectory(dir)).errors).toBe(0);
    writeFileSync(join(dir, "off_palette.glb"), offPalette);
    const report = await lintDirectory(dir);
    expect(report.files).toBe(2);
    expect(report.errors).toBe(1);
  });

  it("fails when the palette coordinate and the colour disagree", async () => {
    const bytes = await tamper(await glbOf(HUT_RECIPE), (doc) => {
      doc.getRoot().listMeshes()[0]?.listPrimitives()[0]?.getAttribute("TEXCOORD_0")?.setElement(0, [0.9, 0.9]);
    });
    expect(await rulesHit(bytes)).toEqual(["palette"]);
  });

  it("fails over the triangle budget", async () => {
    const jars = [0, 1, 2].map((i) => ({ part: "storage_jar", at: [-0.3 + i * 0.3, 0, 0], params: { segs: 16 } }));
    expect(await rulesHit(await glbOf(withParts(jars)))).toEqual(["triangle-budget"]);
  });

  it("fails outside the footprint and over the height limit", async () => {
    const wide = await lintGlb(await glbOf(withParts([{ part: "block", at: [0.2, 0, 0], params: { w: 0.8, d: 0.8, h: 0.5 } }])), "wide.glb");
    expect(wide.issues.map((i) => i.rule)).toEqual(["bounds"]);
    expect(wide.issues[0]?.message).toMatch(/1x1 footprint allows/);
    const tall = await glbOf(withParts([{ part: "block", params: { w: 0.5, d: 0.5, h: 2 } }]));
    expect(await rulesHit(tall)).toEqual(["bounds"]);
  });

  it("fails when the mesh is not on the ground, has a moved node or has faces on the ground", async () => {
    const floating = await glbOf(withParts([{ part: "block", at: [0, 0.2, 0], params: { w: 0.5, d: 0.5, h: 0.5 } }]));
    expect(await rulesHit(floating)).toEqual(["origin-axes"]);
    const moved = await tamper(await glbOf(HUT_RECIPE), (doc) => {
      doc.getRoot().listNodes()[0]?.setTranslation([0.5, 0, 0.5]);
    });
    expect(await rulesHit(moved)).toEqual(["origin-axes"]);
    const turned = await tamper(await glbOf(HUT_RECIPE), (doc) => {
      doc.getRoot().listNodes()[0]?.setRotation([Math.SQRT1_2, 0, 0, Math.SQRT1_2]);
    });
    expect(await rulesHit(turned)).toEqual(["origin-axes"]);
    const bottom = await tamper(await glbOf(withParts([{ part: "block", params: { w: 0.5, d: 0.5, h: 0.5 } }])), (doc) => {
      // Squash the top face onto the ground: its two triangles now lie on y = 0.
      const position = doc.getRoot().listMeshes()[0]?.listPrimitives()[0]?.getAttribute("POSITION");
      if (!position) return;
      const p = [0, 0, 0];
      for (let v = 0; v < position.getCount(); v++) {
        position.getElement(v, p);
        if (v >= position.getCount() - 4) position.setElement(v, [p[0] ?? 0, 0, p[2] ?? 0]);
      }
    });
    expect(await rulesHit(bottom)).toContain("origin-axes");
  });

  it("fails on any material but the shared one, and on embedded textures", async () => {
    const renamed = await tamper(await glbOf(HUT_RECIPE), (doc) => {
      doc.getRoot().listMaterials()[0]?.setName("my-special-brick");
    });
    expect(await rulesHit(renamed)).toEqual(["material"]);
    const tinted = await tamper(await glbOf(HUT_RECIPE), (doc) => {
      doc.getRoot().listMaterials()[0]?.setBaseColorFactor([1, 0.5, 0.5, 1]);
    });
    expect(await rulesHit(tinted)).toEqual(["material"]);
    const textured = await tamper(await glbOf(HUT_RECIPE), (doc) => {
      const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
      const texture = doc.createTexture("own").setImage(png).setMimeType("image/png");
      doc.getRoot().listMaterials()[0]?.setBaseColorTexture(texture);
    });
    expect(await rulesHit(textured)).toEqual(["material"]);
  });

  it("checks the texel density of the detail UV set when there is one", async () => {
    const quad = withParts([{ part: "block", params: { w: 1, d: 1, h: 0.04 } }]);
    const addDetailUvs = (span: number) => (doc: Parameters<Parameters<typeof tamper>[1]>[0]): void => {
      const primitive = doc.getRoot().listMeshes()[0]?.listPrimitives()[0];
      const position = primitive?.getAttribute("POSITION");
      if (!primitive || !position) return;
      const uv = new Float32Array(position.getCount() * 2);
      const p = [0, 0, 0];
      for (let v = 0; v < position.getCount(); v++) {
        position.getElement(v, p);
        // Planar mapping per axis pair: `span` of the atlas per world unit.
        const flat = Math.abs((p[1] ?? 0) - 0.04) < 1e-3 || (p[1] ?? 0) === 0;
        uv[v * 2] = ((p[0] ?? 0) + (flat ? 0 : (p[2] ?? 0))) * span;
        uv[v * 2 + 1] = (flat ? (p[2] ?? 0) : (p[1] ?? 0)) * span;
      }
      const buffer = doc.getRoot().listBuffers()[0];
      const accessor = doc.createAccessor("detail_uv").setType("VEC2").setArray(uv);
      if (buffer) accessor.setBuffer(buffer);
      primitive.setAttribute("TEXCOORD_1", accessor);
    };
    // Only the top face (two triangles of 1x1 unit) is mapped cleanly; check with a top-only mesh.
    const topOnly = async (span: number): Promise<Uint8Array> => tamper(await glbOf(quad), (doc) => {
      addDetailUvs(span)(doc);
      const primitive = doc.getRoot().listMeshes()[0]?.listPrimitives()[0];
      const indices = primitive?.getIndices();
      const all = indices?.getArray();
      if (!indices || !all) return;
      indices.setArray(all.slice(all.length - 6));
    });
    expect(await rulesHit(await topOnly(64 / 1024))).toEqual([]);
    expect(await rulesHit(await topOnly(72 / 1024))).toEqual([]);
    expect(await rulesHit(await topOnly(128 / 1024))).toEqual(["texel-density"]);
    expect(await rulesHit(await topOnly(16 / 1024))).toEqual(["texel-density"]);
  });

  it("fails over the size limit and on files that are not .glb", async () => {
    const padded = await tamper(await glbOf(HUT_RECIPE), (doc) => {
      const node = doc.getRoot().listNodes()[0];
      node?.setExtras({ ...node.getExtras(), padding: "x".repeat(60000) });
    });
    expect(await rulesHit(padded)).toEqual(["size"]);
    expect(await rulesHit(new TextEncoder().encode("not a glb"))).toEqual(["structure"]);
  });

  it("fails on a second mesh or a missing colour attribute", async () => {
    const noColour = await tamper(await glbOf(HUT_RECIPE), (doc) => {
      doc.getRoot().listMeshes()[0]?.listPrimitives()[0]?.setAttribute("COLOR_0", null);
    });
    expect(await rulesHit(noColour)).toEqual(["structure"]);
    const twoNodes = await tamper(await glbOf(HUT_RECIPE), (doc) => {
      doc.getRoot().listScenes()[0]?.addChild(doc.createNode("extra"));
    });
    expect(await rulesHit(twoNodes)).toEqual(["structure"]);
  });
});
