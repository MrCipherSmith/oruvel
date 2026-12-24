// The S1 spike scene in Babylon.js (M0-18, M0-19): builds everything from the engine-neutral
// scene description and renders it. All animation that can show up in a screenshot (water
// level, ripples, walker positions and poses) is a function of one render-time value that the
// harness can set (REN-M15).

import { Engine } from "@babylonjs/core/Engines/engine.js";
import { SceneInstrumentation } from "@babylonjs/core/Instrumentation/sceneInstrumentation.js";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight.js";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Scene } from "@babylonjs/core/scene.js";

import { createBuildings, type Buildings } from "./buildings.js";
import { CameraInput, CameraRig, type ScrollMode } from "./cameraRig.js";
import type { KitModel } from "./kitGlb.js";
import type { LoadedKitModel } from "./kitLoader.js";
import { checkRowStations, kitShowcase, KIT_MODEL_SLOTS } from "./kitShowcase.js";
import type { CameraPose, SpikeSceneDescription } from "./sceneDescription.js";
import { createTerrainChunks } from "./terrain.js";
import { thinInstanceSetBufferCalls } from "./thinInstancer.js";
import { createWalkers, type Walkers } from "./walkers.js";
import { createWater } from "./water.js";

export interface SpikeViewOptions {
  readonly canvas: HTMLCanvasElement;
  readonly scene: SpikeSceneDescription;
  /** Render pixels per CSS pixel. The app passes min(devicePixelRatio, cap) (REN-M12). */
  readonly pixelRatio: number;
  readonly scrollMode: ScrollMode;
  /** Shows the description's walker check row and points the camera at it. */
  readonly walkerCheckRow: boolean;
  /** Built kit models that replace grey-box meshes (from `loadKitModels`); empty for none. */
  readonly kitModels?: readonly LoadedKitModel[];
  /**
   * Adds the close-up corner (one copy of every kit model with walkers standing beside it, see
   * `kitShowcase`) and points the camera at it. Needs `kitModels` for all of `KIT_MODEL_SLOTS`.
   */
  readonly kitCloseUp?: boolean;
}

/** What the page reports about one loaded kit model (for the harness and the dev overlay). */
export interface KitModelInfo {
  readonly mesh: number;
  readonly file: string;
  readonly name: string;
  readonly bytes: number;
  readonly triangles: number;
  readonly vertices: number;
  /** glTF primitives merged into the one source mesh. */
  readonly primitives: number;
  readonly footprint: readonly [number, number];
  readonly height: number;
  /** Town instances of the stand-in that now show this model. */
  readonly instances: number;
}

/** Live numbers for the dev overlay and the harness. One object, updated in place. */
export interface SpikeStats {
  /** Frames drawn since the view was created. */
  frame: number;
  drawCalls: number;
  activeMeshes: number;
  triangles: number;
  buildingInstances: number;
  buildingSourceMeshes: number;
  walkerInstances: number;
  walkerTechnique: string;
  thinInstanceSetBufferCalls: number;
  renderTime: number;
  cpuFrameMs: number;
  renderWidth: number;
  renderHeight: number;
  /** Camera target on the ground, zoom (half of the visible height) and heading. */
  targetGx: number;
  targetGy: number;
  zoom: number;
  headingDeg: number;
}

export interface SpikeBuildInfo {
  readonly engineVersion: string;
  readonly renderer: string;
  readonly webglVersion: number;
  readonly sceneBuildMs: number;
  readonly walkerBakeMs: number;
  readonly walkerTriangles: number;
  readonly vatTextureSize: { readonly width: number; readonly height: number };
  readonly buildingTrianglesPerMesh: readonly number[];
  readonly terrainChunks: number;
  readonly materials: number;
  readonly kitModels: readonly KitModelInfo[];
}

export interface SpikeView {
  readonly info: SpikeBuildInfo;
  readonly stats: SpikeStats;
  /** Resolves when every shader is compiled and one frame has been drawn. */
  readonly ready: Promise<void>;
  /** Called at the start of every frame with the time since the previous frame start. */
  onFrame: ((frameMs: number, nowMs: number) => void) | null;
  /** A number freezes render time at that value (seconds); null lets it follow the clock. */
  setFixedTime(seconds: number | null): void;
  /** Jumps the camera. While `cameraDriven` is true, input and easing are ignored. */
  setCameraPose(pose: CameraPose): void;
  cameraDriven: boolean;
  /** Dev check of REN-M5: adds one building copy at run time. Returns true if a buffer grew. */
  addBuilding(meshIndex: number, gx: number, gy: number, turns: number): boolean;
  resize(): void;
  dispose(): void;
}

export function createSpikeView(options: SpikeViewOptions): SpikeView {
  const { canvas, scene: description } = options;
  const buildStart = performance.now();
  // WebGL2 is the baseline (REN-M2). No stencil, no post-processing (REN-X3).
  const engine = new Engine(canvas, true, { stencil: false, powerPreference: "high-performance", alpha: false }, false);
  engine.setHardwareScalingLevel(1 / Math.max(0.25, options.pixelRatio));
  const scene = new Scene(engine);
  // No engine picking: the game picks through the height field and sim layers (REN-M8, REN-X2).
  scene.detachControl();
  scene.skipPointerMovePicking = true;
  scene.clearColor = new Color4(0.86, 0.8, 0.66, 1);

  const sunDescription = description.sun;
  const sun = new DirectionalLight("sun", new Vector3(...sunDescription.direction).normalize(), scene);
  sun.diffuse = Color3.FromHexString(sunDescription.color);
  sun.specular = Color3.Black();
  sun.intensity = sunDescription.intensity;
  const ambient = new HemisphericLight("ambient", new Vector3(0, 1, 0), scene);
  ambient.diffuse = Color3.FromHexString(sunDescription.skyColor);
  ambient.groundColor = Color3.FromHexString(sunDescription.groundColor);
  ambient.specular = Color3.Black();
  ambient.intensity = sunDescription.ambientIntensity;

  // Shared materials (REN-M11): terrain, palette-lit, walker-VAT here; water has its own shader.
  const makeLit = (name: string): StandardMaterial => {
    const material = new StandardMaterial(name, scene);
    material.diffuseColor = Color3.White();
    material.specularColor = Color3.Black();
    material.maxSimultaneousLights = 2;
    return material;
  };
  const terrainMaterial = makeLit("terrain");
  const paletteMaterial = makeLit("palette-lit");
  const walkerMaterial = makeLit("walker-vat");

  const terrain = description.terrain;
  const townHeight = description.buildings.height[0] ?? 0;
  const rig = new CameraRig(scene, description.camera, terrain.size, townHeight);
  const input = new CameraInput(rig, canvas, options.scrollMode);
  const chunks = createTerrainChunks(scene, terrain, terrainMaterial);
  const water = createWater(scene, terrain, description.water);
  const loadedKit = options.kitModels ?? [];
  const kitByMesh = new Map<number, KitModel>(loadedKit.map((entry) => [entry.mesh, entry.model]));
  const closeUp = options.kitCloseUp
    ? kitShowcase(
        description,
        KIT_MODEL_SLOTS.map((slot) => kitByMesh.get(slot.mesh)?.attach["door"] ?? null),
      )
    : null;
  const stations = closeUp ? closeUp.stations : options.walkerCheckRow ? checkRowStations(description) : [];
  const buildings: Buildings = createBuildings(scene, description.buildingMeshes, description.buildings, paletteMaterial, kitByMesh);
  const kitInfo: KitModelInfo[] = loadedKit.map((entry) => ({
    mesh: entry.mesh,
    file: entry.file,
    name: entry.model.name,
    bytes: entry.bytes,
    triangles: entry.model.triangles,
    vertices: entry.model.positions.length / 3,
    primitives: entry.model.primitives,
    footprint: entry.model.footprint,
    height: entry.model.max[1],
    instances: buildings.instancers[entry.mesh]?.count ?? 0,
  }));
  for (const placement of closeUp?.placements ?? []) {
    // The run-time add path: the pre-sized buffers have room, so no buffer is re-created.
    buildings.add(placement.mesh, placement.gx, placement.gy, placement.height, placement.turns);
  }
  const walkers: Walkers = createWalkers(scene, description.figure, description.walkers, walkerMaterial, stations);
  if (closeUp) {
    rig.setPose(closeUp.camera);
  } else if (options.walkerCheckRow) {
    rig.setPose(description.camera.check);
  }
  const instrumentation = new SceneInstrumentation(scene);
  const sceneBuildMs = performance.now() - buildStart;

  const stats: SpikeStats = {
    frame: 0,
    drawCalls: 0,
    activeMeshes: 0,
    triangles: 0,
    buildingInstances: buildings.count(),
    buildingSourceMeshes: buildings.sourceMeshes,
    walkerInstances: walkers.instancer.count,
    walkerTechnique: walkers.technique,
    thinInstanceSetBufferCalls: thinInstanceSetBufferCalls(),
    renderTime: 0,
    cpuFrameMs: 0,
    renderWidth: 0,
    renderHeight: 0,
    targetGx: rig.pose.gx,
    targetGy: rig.pose.gy,
    zoom: rig.pose.zoom,
    headingDeg: rig.pose.headingDeg,
  };

  let fixedTime: number | null = null;
  let renderTime = 0;
  let lastFrameStart = performance.now();
  let disposed = false;

  const view: SpikeView = {
    info: {
      engineVersion: Engine.Version,
      renderer: engine.extractDriverInfo(),
      webglVersion: engine.webGLVersion,
      sceneBuildMs,
      walkerBakeMs: walkers.bakeMs,
      walkerTriangles: walkers.triangles,
      vatTextureSize: walkers.vatTextureSize,
      buildingTrianglesPerMesh: buildings.trianglesPerMesh,
      terrainChunks: chunks.length,
      materials: scene.materials.length,
      kitModels: kitInfo,
    },
    stats,
    ready: Promise.resolve(),
    onFrame: null,
    cameraDriven: false,
    setFixedTime(seconds: number | null): void {
      fixedTime = seconds;
      if (seconds !== null) {
        renderTime = seconds;
      }
    },
    setCameraPose(pose: CameraPose): void {
      rig.setPose(pose);
    },
    addBuilding(meshIndex: number, gx: number, gy: number, turns: number): boolean {
      return buildings.add(meshIndex, gx, gy, townHeight, turns);
    },
    resize(): void {
      engine.resize();
      rig.setAspect(engine.getRenderWidth() / Math.max(1, engine.getRenderHeight()));
    },
    dispose(): void {
      disposed = true;
      input.dispose();
      engine.stopRenderLoop();
      scene.dispose();
      engine.dispose();
    },
  };

  const frame = (): void => {
    const now = performance.now();
    const frameMs = now - lastFrameStart;
    lastFrameStart = now;
    if (view.onFrame) {
      view.onFrame(frameMs, now);
    }
    // Long gaps (tab in the background) do not jump the animation.
    const dt = Math.min(frameMs, 100) / 1000;
    if (fixedTime === null) {
      renderTime += dt;
    }
    if (!view.cameraDriven) {
      input.update(dt);
      rig.update(dt);
    }
    water.update(renderTime);
    walkers.update(renderTime);
    scene.render();
    stats.cpuFrameMs = performance.now() - now;
    stats.frame++;
    stats.drawCalls = instrumentation.drawCallsCounter.current;
    stats.activeMeshes = scene.getActiveMeshes().length;
    stats.triangles = Math.round(scene.getActiveIndices() / 3);
    stats.buildingInstances = buildings.count();
    stats.walkerInstances = walkers.instancer.count;
    stats.thinInstanceSetBufferCalls = thinInstanceSetBufferCalls();
    stats.renderTime = renderTime;
    stats.renderWidth = engine.getRenderWidth();
    stats.renderHeight = engine.getRenderHeight();
    stats.targetGx = rig.pose.gx;
    stats.targetGy = rig.pose.gy;
    stats.zoom = rig.pose.zoom;
    stats.headingDeg = rig.pose.headingDeg;
  };

  view.resize();
  (view as { ready: Promise<void> }).ready = scene.whenReadyAsync(true).then(() => {
    if (disposed) {
      return;
    }
    lastFrameStart = performance.now();
    frame();
    engine.runRenderLoop(frame);
  });
  return view;
}
