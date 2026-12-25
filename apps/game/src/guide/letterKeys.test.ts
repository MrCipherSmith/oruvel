import { describe, expect, it } from "vitest";

import { closesLetter } from "./letterKeys";

const key = (code: string, mods: Partial<Record<"ctrlKey" | "metaKey" | "altKey" | "shiftKey", boolean>> = {}) =>
  ({ code, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods });

describe("the keys of the Council's letter (D-6)", () => {
  it("is closed by Enter, Space and Escape, also from a focused button", () => {
    for (const code of ["Enter", "NumpadEnter", "Space", "Escape"]) {
      expect(closesLetter(key(code), "none", false)).toBe(true);
      expect(closesLetter(key(code), "control", false)).toBe(true);
    }
  });

  it("is not closed from under the menu or a question that lies over it", () => {
    for (const code of ["Enter", "Space", "Escape"]) expect(closesLetter(key(code), "control", true)).toBe(false);
  });

  it("is left alone by every key that has a job of its own", () => {
    for (const code of ["KeyQ", "KeyE", "Digit1", "KeyG", "ArrowLeft", "KeyW", "KeyZ", "Tab", "ShiftLeft", "Equal", "KeyR"]) {
      expect(closesLetter(key(code), "none", false)).toBe(false);
    }
    expect(closesLetter(key("KeyZ", { ctrlKey: true }), "none", false)).toBe(false);
    expect(closesLetter(key("Enter", { ctrlKey: true }), "none", false)).toBe(false);
    expect(closesLetter(key("Space", { shiftKey: true }), "none", false)).toBe(false);
    expect(closesLetter(key("Space"), "text", false)).toBe(false);
  });
});
