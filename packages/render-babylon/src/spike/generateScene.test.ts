import { describe, expect, it } from "vitest";

import { evaluateCameraPath } from "./cameraPath.js";
import { percentile, summarizeFrameTimes } from "./frameStats.js";
import { BASE_SCENE, STRESS_SCENE, generateSpikeScene, serializeSpikeScene } from "./generateScene.js";
import { buildSoup, countTriangles } from "./primitives.js";
import { assertSpikeScene } from "./sceneDescription.js";

describe("S1 scene description generator", () => {
  const base = generateSpikeScene(BASE_SCENE);
  const stress = generateSpikeScene(STRESS_SCENE);

  it("produces the base scene of the S1 definition", () => {
    expect(base.buildings.count).toBe(1000);
    expect(base.buildingMeshes).toHaveLength(20);
    expect(base.walkers.count).toBe(300);
    expect(base.terrain.size).toBe(160);
    expect(base.terrain.size / base.terrain.chunkSize).toBe(5);
    expect(new Set(base.buildings.mesh).size).toBe(20);
    expect(base.figure.clips.length).toBeGreaterThanOrEqual(2);
    expect(new Set(base.walkers.clip).size).toBe(2);
    expect(() => {
      assertSpikeScene(JSON.parse(serializeSpikeScene(base)));
    }).not.toThrow();
  });

  it("produces the stress scene as a superset of the base scene", () => {
    expect(stress.buildings.count).toBe(2000);
    expect(stress.walkers.count).toBe(600);
    expect(stress.terrain).toEqual(base.terrain);
    expect(stress.buildingMeshes).toEqual(base.buildingMeshes);
    expect(stress.buildings.gx.slice(0, 1000)).toEqual(base.buildings.gx);
    expect(stress.buildings.gy.slice(0, 1000)).toEqual(base.buildings.gy);
  });

  it("is deterministic", () => {
    expect(serializeSpikeScene(generateSpikeScene(BASE_SCENE))).toBe(serializeSpikeScene(base));
  });

  it("keeps every mesh inside the triangle range and its footprint", () => {
    for (const mesh of base.buildingMeshes) {
      expect(mesh.triangles).toBe(countTriangles(mesh.parts));
      expect(mesh.triangles).toBeGreaterThanOrEqual(300);
      expect(mesh.triangles).toBeLessThanOrEqual(1200);
      const soup = buildSoup(mesh.parts, false);
      expect(soup.triangles).toBe(mesh.triangles);
      const half = mesh.footprint / 2;
      for (let i = 0; i < soup.positions.length; i += 3) {
        expect(Math.abs(soup.positions[i] ?? 0)).toBeLessThanOrEqual(half + 1e-6);
        expect(Math.abs(soup.positions[i + 2] ?? 0)).toBeLessThanOrEqual(half + 1e-6);
        expect(soup.positions[i + 1] ?? 0).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("places buildings on flat town ground without overlap and off the streets", () => {
    const { size, kinds, kindNames } = stress.terrain;
    const road = kindNames.indexOf("road");
    const used = new Set<number>();
    for (let i = 0; i < stress.buildings.count; i++) {
      const footprint = stress.buildingMeshes[stress.buildings.mesh[i] ?? 0]?.footprint ?? 1;
      for (let y = 0; y < footprint; y++) {
        for (let x = 0; x < footprint; x++) {
          const tile = ((stress.buildings.gy[i] ?? 0) + y) * size + (stress.buildings.gx[i] ?? 0) + x;
          expect(used.has(tile)).toBe(false);
          expect(kinds[tile]).not.toBe(road);
          used.add(tile);
        }
      }
    }
  });

  it("winds triangles to match the stored outward normals", () => {
    const soup = buildSoup([{ shape: "box", center: [0, 0.5, 0], size: [1, 1, 1], color: "#ffffff" }], false);
    for (let i = 0; i < soup.indices.length; i += 3) {
      const a = (soup.indices[i] ?? 0) * 3;
      const b = (soup.indices[i + 1] ?? 0) * 3;
      const c = (soup.indices[i + 2] ?? 0) * 3;
      const p = soup.positions;
      const ux = (p[b] ?? 0) - (p[a] ?? 0);
      const uy = (p[b + 1] ?? 0) - (p[a + 1] ?? 0);
      const uz = (p[b + 2] ?? 0) - (p[a + 2] ?? 0);
      const vx = (p[c] ?? 0) - (p[a] ?? 0);
      const vy = (p[c + 1] ?? 0) - (p[a + 1] ?? 0);
      const vz = (p[c + 2] ?? 0) - (p[a + 2] ?? 0);
      const dot =
        (uy * vz - uz * vy) * (soup.normals[a] ?? 0) + (uz * vx - ux * vz) * (soup.normals[a + 1] ?? 0) + (ux * vy - uy * vx) * (soup.normals[a + 2] ?? 0);
      expect(dot).toBeGreaterThan(0);
      // Outward: the normal points away from the box centre.
      const centreDot = (p[a] ?? 0) * (soup.normals[a] ?? 0) + ((p[a + 1] ?? 0) - 0.5) * (soup.normals[a + 1] ?? 0) + (p[a + 2] ?? 0) * (soup.normals[a + 2] ?? 0);
      expect(centreDot).toBeGreaterThan(0);
    }
  });
});

describe("camera path", () => {
  const { keys, durationSeconds } = generateSpikeScene(BASE_SCENE).camera.path;

  it("lasts 60 s, turns four quarter turns and uses three zoom changes", () => {
    expect(durationSeconds).toBe(60);
    const first = keys[0];
    const last = keys[keys.length - 1];
    expect((last?.headingDeg ?? 0) - (first?.headingDeg ?? 0)).toBe(360);
    expect(new Set(keys.map((key) => key.zoom)).size).toBeGreaterThanOrEqual(3);
  });

  it("hits the keys exactly and clamps outside the path", () => {
    const pose = { gx: 0, gy: 0, zoom: 0, headingDeg: 0 };
    for (const key of keys) {
      evaluateCameraPath(keys, key.t, pose);
      expect(pose).toEqual({ gx: key.gx, gy: key.gy, zoom: key.zoom, headingDeg: key.headingDeg });
    }
    evaluateCameraPath(keys, -5, pose);
    expect(pose.gx).toBe(keys[0]?.gx);
    evaluateCameraPath(keys, 1000, pose);
    expect(pose.headingDeg).toBe(keys[keys.length - 1]?.headingDeg);
  });
});

describe("frame statistics", () => {
  it("uses nearest-rank percentiles", () => {
    const samples = Float32Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentile(samples, 50)).toBe(50);
    expect(percentile(samples, 95)).toBe(95);
    expect(percentile(samples, 99)).toBe(99);
    const summary = summarizeFrameTimes(samples, 100);
    expect(summary).toMatchObject({ frames: 100, medianMs: 50, p95Ms: 95, p99Ms: 99, maxMs: 100, meanMs: 50.5 });
  });

  it("ignores samples beyond the count", () => {
    const samples = new Float32Array([10, 20, 30, 999]);
    expect(summarizeFrameTimes(samples, 3).maxMs).toBe(30);
  });
});
