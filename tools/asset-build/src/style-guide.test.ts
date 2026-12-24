import { readFileSync } from "node:fs";
import { CAMERA, LIGHT, PALETTE, STYLE, TEXEL_DENSITY, triangleBudget } from "@rc/asset-kit";
import { describe, expect, it } from "vitest";
import { STYLE_GUIDE, withPaletteTable } from "./style-guide.js";

describe("docs/style-guide.md", () => {
  const guide = readFileSync(STYLE_GUIDE, "utf8");

  it("shows exactly the palette of the palette file (one colour source, AST-M4)", () => {
    expect(withPaletteTable(guide)).toBe(guide);
    for (const slot of PALETTE) expect(guide).toContain(`\`${slot.name}\` | \`${slot.hex}\``);
  });

  it("states the numbers the code uses", () => {
    const mustContain = [
      `storey height | ${STYLE.storey}`,
      `walker height | ${STYLE.walkerHeight}`,
      `minimum feature size | ${STYLE.minFeature}`,
      `(${LIGHT.sunDirection.join(", ")})`,
      `${CAMERA.tiltFromVertical} degrees from the vertical`,
      CAMERA.zoomSteps.join(", "),
      `${TEXEL_DENSITY.texelsPerUnit} texels per world unit`,
      `| 1x1 | ${triangleBudget("buildings", 1, 1)} |`,
      `| 3x3 | ${triangleBudget("buildings", 3, 3)} |`,
    ];
    for (const text of mustContain) expect(guide, text).toContain(text);
  });
});
