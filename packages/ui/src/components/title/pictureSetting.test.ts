import { describe, expect, it } from "vitest";

import { drawsInSoftware, judgeFrames, lighterSetting, pictureSetting, pictureShape, type PictureFacts } from "./pictureSetting";

const desk: PictureFacts = { width: 1728, height: 1000, pixelRatio: 2, lessMovement: false, graphics: "hardware", cores: 10, asked: null };
const phone: PictureFacts = { ...desk, width: 402, height: 874, pixelRatio: 3, cores: 6 };
const drawnPixels = (facts: PictureFacts): number => facts.width * facts.height * pictureSetting(facts).pixelRatio ** 2;

describe("the shape of the picture", () => {
  it("asks the width first, then the height, as the page's window classes do", () => {
    expect(pictureShape(1280, 800)).toBe("full");
    expect(pictureShape(826, 378)).toBe("low");
    expect(pictureShape(402, 874)).toBe("tall");
    expect(pictureShape(499, 300)).toBe("tall");
    expect(pictureShape(500, 500)).toBe("full");
  });
});

describe("how the picture is drawn", () => {
  it("knows a renderer without a graphics card by its name", () => {
    expect(drawsInSoftware("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)")).toBe(true);
    expect(drawsInSoftware("llvmpipe (LLVM 15.0.7, 256 bits)")).toBe(true);
    expect(drawsInSoftware("Microsoft Basic Render Driver")).toBe(true);
    expect(drawsInSoftware("ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)")).toBe(false);
    expect(drawsInSoftware("Apple GPU")).toBe(false);
    expect(drawsInSoftware("")).toBe(false);
  });

  it("lives where there is a graphics card", () => {
    expect(pictureSetting(desk).way).toBe("living");
    expect(pictureSetting(phone).way).toBe("living");
  });

  it("is painted without WebGL, whatever else holds", () => {
    expect(pictureSetting({ ...desk, graphics: "none" }).way).toBe("painted");
    expect(pictureSetting({ ...desk, graphics: "none", asked: "living" }).way).toBe("painted");
    expect(pictureSetting({ ...desk, asked: "still" }).way).toBe("painted");
  });

  it("stands still for less movement and where the processor would draw it", () => {
    expect(pictureSetting({ ...desk, lessMovement: true }).way).toBe("held");
    expect(pictureSetting({ ...desk, lessMovement: true, asked: "living" }).way).toBe("held");
    expect(pictureSetting({ ...desk, graphics: "software" }).way).toBe("held");
    expect(pictureSetting({ ...desk, graphics: "software", asked: "living" }).way).toBe("living");
  });

  it("is lighter on a small or dense display and with few cores", () => {
    const full = pictureSetting(desk);
    for (const facts of [phone, { ...desk, width: 826, height: 378 }, { ...desk, pixelRatio: 3 }, { ...desk, cores: 4 }]) {
      const light = pictureSetting(facts);
      expect(light.figures).toBeLessThan(full.figures);
      expect(light.frameMs).toBeGreaterThan(full.frameMs);
      expect(light.shadowSide).toBeLessThan(full.shadowSide);
    }
    expect(pictureSetting({ ...desk, cores: null })).toEqual(full);
  });

  it("never draws more pixels than its load allows", () => {
    expect(drawnPixels(desk)).toBeLessThanOrEqual(2_600_001);
    expect(drawnPixels({ ...desk, width: 3840, height: 2160 })).toBeLessThanOrEqual(2_600_001);
    expect(drawnPixels(phone)).toBeLessThanOrEqual(1_100_001);
    expect(pictureSetting({ ...desk, pixelRatio: 0 }).pixelRatio).toBeGreaterThan(0);
  });
});

describe("a picture that is too slow", () => {
  it("goes to the lighter load first and then stands", () => {
    const light = lighterSetting(pictureSetting(desk), desk);
    expect(light.way).toBe("living");
    expect(light.figures).toBeLessThan(pictureSetting(desk).figures);
    expect(light.pixelRatio).toBeLessThan(pictureSetting(desk).pixelRatio);
    const last = lighterSetting(light, desk);
    expect(last.way).toBe("held");
    expect(lighterSetting(last, desk)).toBe(last);
    expect(lighterSetting(pictureSetting(phone), phone).way).toBe("held");
  });

  it("is judged by the middle one of enough frames", () => {
    const every = (gap: number, count: number): number[] => Array.from({ length: count }, () => gap);
    expect(judgeFrames([], 33)).toBe("wait");
    expect(judgeFrames(every(33, 11), 33)).toBe("wait");
    expect(judgeFrames(every(33, 12), 33)).toBe("fine");
    // One long stop, while other code is read, is not a slow device.
    expect(judgeFrames([...every(33, 11), 2000], 33)).toBe("fine");
    expect(judgeFrames(every(90, 12), 33)).toBe("slow");
    // Very slow frames are not waited for.
    expect(judgeFrames(every(600, 3), 33)).toBe("wait");
    expect(judgeFrames(every(600, 4), 33)).toBe("slow");
    // Seconds between frames: two in a row are enough, one long stop is not.
    expect(judgeFrames(every(4000, 1), 33)).toBe("wait");
    expect(judgeFrames([4000, 33], 33)).toBe("wait");
    expect(judgeFrames([33, 4000, 3000], 33)).toBe("hopeless");
  });
});
