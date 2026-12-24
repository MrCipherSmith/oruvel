import { describe, expect, it } from "vitest";
import {
  PALETTE, PALETTE_TEXTURE, isSlotName, linearToSrgbByte, paletteTexturePixels, paletteUv, slotIndex, slotLinear,
  slotSrgb, srgbByteToLinear,
} from "./palette.js";

describe("palette", () => {
  it("has 32 to 48 named slots (AST-M4)", () => {
    expect(PALETTE.length).toBeGreaterThanOrEqual(32);
    expect(PALETTE.length).toBeLessThanOrEqual(48);
  });

  it("has unique snake_case names and unique valid colours", () => {
    const names = new Set<string>();
    const colours = new Set<string>();
    for (const slot of PALETTE) {
      expect(slot.name).toMatch(/^[a-z][a-z0-9_]*$/);
      expect(slot.hex).toMatch(/^#[0-9A-F]{6}$/);
      expect(slot.use.length).toBeGreaterThan(0);
      names.add(slot.name);
      colours.add(slot.hex);
    }
    expect(names.size).toBe(PALETTE.length);
    expect(colours.size).toBe(PALETTE.length);
  });

  it("contains the slots the PRD's art direction names", () => {
    for (const name of [
      "mud_brick_light", "mud_brick_mid", "mud_brick_dark", "lime_wash", "chalkstone_pale", "granite_pink", "wood_warm",
      "reed_dry", "linen_undyed", "river_clear", "river_mid", "river_silt", "floodplain_green", "crop_gold", "dune_ochre",
      "rock_umber", "marsh_olive", "accent_turquoise", "accent_saffron", "accent_madder", "accent_indigo", "accent_white",
      "gold_leaf", "accent_copper_green",
    ]) {
      expect(isSlotName(name), name).toBe(true);
    }
  });

  it("looks slots up by name and rejects unknown names", () => {
    expect(slotIndex("mud_brick_light")).toBe(0);
    expect(() => slotIndex("magenta")).toThrow(/Unknown palette slot/);
    expect(isSlotName("#FF00FF")).toBe(false);
  });

  it("converts sRGB bytes to linear and back without loss", () => {
    for (let b = 0; b < 256; b++) expect(linearToSrgbByte(srgbByteToLinear(b))).toBe(b);
    expect(slotLinear(slotIndex("accent_white"))[0]).toBeGreaterThan(0.9);
  });

  it("lays the texture out so each slot's coordinate hits its own colour", () => {
    const px = paletteTexturePixels();
    const { size } = PALETTE_TEXTURE;
    expect(px.length).toBe(size * size * 4);
    const seen = new Set<string>();
    for (let i = 0; i < PALETTE.length; i++) {
      const [u, v] = paletteUv(i);
      expect(u).toBeGreaterThan(0);
      expect(u).toBeLessThan(1);
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThan(1);
      seen.add(`${u},${v}`);
      const o = (Math.floor(v * size) * size + Math.floor(u * size)) * 4;
      expect([px[o], px[o + 1], px[o + 2], px[o + 3]]).toEqual([...slotSrgb(i), 255]);
    }
    expect(seen.size).toBe(PALETTE.length);
    expect(() => paletteUv(PALETTE.length)).toThrow();
  });
});
