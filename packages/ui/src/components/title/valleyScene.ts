// The living valley: the title's picture. The game's own models in the light of the first
// hour, drawn by a small WebGL renderer of its own. The game's engine is not needed for it, so
// the title does not wait for the engine; the models are the files the game loads anyway.

import { boatModel, boatPlace } from "./boatModel";
import type { Drawing } from "./drawing";
import { loadKitModels, MODEL_FLOATS, type KitModel } from "./kitModel";
import { themeColours } from "./paletteColours";
import { judgeFrames, lighterSetting, pictureSetting, pictureShape, type PictureFacts } from "./pictureSetting";
import { lookAt, multiply, perspective, type Vec3 } from "./sceneMaths";
import { SOFT_FLOATS, softCount, writeSoft } from "./softThings";
import { LAMP, shadowMatrix, shotFor, SUN, valleyColours } from "./valleyLight";
import { loadTitlePeople, poseInto } from "./titlePeople";
import { buildLand, planValley, walkPlace, type Placed, type ValleyHour } from "./valleyPlan";
import {
  LAND_FRAGMENT, LAND_VERTEX, MODEL_FRAGMENT, MODEL_VERTEX, SHADOW_FRAGMENT, SKY_FRAGMENT, SKY_VERTEX, SOFT_FRAGMENT, SOFT_VERTEX, WATER_FRAGMENT, WATER_VERTEX,
} from "./valleyShaders";

const STRIDE = MODEL_FLOATS * 4;
/** Frames at the start that are not judged: the first ones build the shaders. */
const FIRST_FRAMES = 2;

interface Model {
  readonly vao: WebGLVertexArrayObject;
  readonly count: number;
  readonly instances: number;
}

class Program {
  readonly program: WebGLProgram;
  private readonly places = new Map<string, WebGLUniformLocation | null>();

  constructor(private readonly gl: WebGL2RenderingContext, vertex: string, fragment: string) {
    this.program = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind);
      if (shader === null) throw new Error("no shader");
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(this.program, shader);
    }
    gl.linkProgram(this.program);
  }

  check(): void {
    const { gl, program } = this;
    if (gl.getProgramParameter(program, gl.LINK_STATUS) === true || gl.isContextLost()) return;
    const logs = (gl.getAttachedShaders(program) ?? []).map((shader) => gl.getShaderInfoLog(shader) ?? "");
    throw new Error(`title scene: ${gl.getProgramInfoLog(program) ?? ""} ${logs.join(" ")}`);
  }

  at(name: string): WebGLUniformLocation | null {
    if (!this.places.has(name)) this.places.set(name, this.gl.getUniformLocation(this.program, name));
    return this.places.get(name) ?? null;
  }
}

export interface ValleyOptions {
  /** A context of `graphicsOf`; this picture owns it from now on. */
  readonly gl: WebGL2RenderingContext;
  readonly canvas: HTMLCanvasElement;
  readonly facts: () => PictureFacts;
  readonly kitUrl: string;
  readonly hour: ValleyHour;
  readonly onShown: () => void;
  /** The picture cannot go on: the models did not come, a shader did not build, or the context was lost. */
  readonly onFailed: (reason: unknown) => void;
}

export function startValley(host: HTMLElement, { gl, canvas, facts, kitUrl, hour, onShown, onFailed }: ValleyOptions): Drawing {
  let setting = pictureSetting(facts());
  let stopped = false;
  let resting = false;
  let frame = 0;
  host.append(canvas);
  const colours = valleyColours(themeColours(host), hour);

  const programs = {
    sky: new Program(gl, SKY_VERTEX, SKY_FRAGMENT),
    model: new Program(gl, MODEL_VERTEX, MODEL_FRAGMENT),
    modelShadow: new Program(gl, MODEL_VERTEX, SHADOW_FRAGMENT),
    land: new Program(gl, LAND_VERTEX, LAND_FRAGMENT),
    water: new Program(gl, WATER_VERTEX, WATER_FRAGMENT),
    soft: new Program(gl, SOFT_VERTEX, SOFT_FRAGMENT),
  };

  const buffer = (target: number, data: ArrayBufferView, use: number = gl.STATIC_DRAW): WebGLBuffer => {
    const made = gl.createBuffer();
    gl.bindBuffer(target, made);
    gl.bufferData(target, data, use);
    return made;
  };
  const attribute = (index: number, size: number, stride: number, offset: number, each = 0): void => {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, size, gl.FLOAT, false, stride, offset);
    gl.vertexAttribDivisor(index, each);
  };

  // ---- The ground and the water ----
  const land = buildLand(230, 260);
  const landVao = gl.createVertexArray();
  gl.bindVertexArray(landVao);
  buffer(gl.ARRAY_BUFFER, land.vertices);
  attribute(0, 3, 32, 0);
  attribute(1, 3, 32, 12);
  attribute(2, 2, 32, 24);
  buffer(gl.ELEMENT_ARRAY_BUFFER, land.indices);
  const waterVao = gl.createVertexArray();
  gl.bindVertexArray(waterVao);
  buffer(gl.ARRAY_BUFFER, new Float32Array([-60, 0, 30, 60, 0, 30, -60, 0, -190, 60, 0, -190]));
  attribute(0, 3, 12, 0);

  // ---- The light's own picture: shadows ----
  const { shadowSide } = setting;
  const shadowMap = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shadowMap);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, shadowSide, shadowSide);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const shadowTarget = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowMap, 0);
  const intoShadow = shadowMatrix();

  // ---- The water's mirror ----
  const mirror = gl.createTexture();
  const mirrorDepth = gl.createRenderbuffer();
  const mirrorTarget = gl.createFramebuffer();
  let width = 0;
  let height = 0;
  let mirrorWidth = 0;
  let mirrorHeight = 0;
  const resize = (): boolean => {
    const box = host.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) return false;
    const w = Math.max(2, Math.round(box.width * setting.pixelRatio));
    const h = Math.max(2, Math.round(box.height * setting.pixelRatio));
    if (w === width && h === height) return false;
    width = w;
    height = h;
    canvas.width = w;
    canvas.height = h;
    mirrorWidth = Math.ceil(w / 2);
    mirrorHeight = Math.ceil(h / 2);
    gl.bindTexture(gl.TEXTURE_2D, mirror);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, mirrorWidth, mirrorHeight, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, name, value);
    gl.bindRenderbuffer(gl.RENDERBUFFER, mirrorDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, mirrorWidth, mirrorHeight);
    gl.bindFramebuffer(gl.FRAMEBUFFER, mirrorTarget);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mirror, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, mirrorDepth);
    return true;
  };

  // ---- The things of the plan ----
  const plan = planValley(hour);
  const standing: Model[] = [];
  /** `walk`: which walker of the plan it belongs to; the boat is before them all. `move` puts it where it is at a time. */
  const moving: { readonly model: Model; readonly walk: number; readonly move: (time: number) => void }[] = [];
  const place = (into: Float32Array, at: number, thing: Omit<Placed, "model">): void => {
    into.set([thing.x, thing.y, thing.z, thing.size, Math.cos(thing.turn), Math.sin(thing.turn), thing.light, thing.sway], at * 8);
  };
  const upload = (glb: KitModel, data: Float32Array, use: number, shapeUse: number = gl.STATIC_DRAW): { model: Model; places: WebGLBuffer; shape: WebGLBuffer } => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const shape = buffer(gl.ARRAY_BUFFER, glb.vertices, shapeUse);
    attribute(0, 3, STRIDE, 0);
    attribute(1, 3, STRIDE, 12);
    attribute(2, 3, STRIDE, 24);
    const places = buffer(gl.ARRAY_BUFFER, data, use);
    attribute(3, 4, 32, 0, 1);
    attribute(4, 4, 32, 16, 1);
    buffer(gl.ELEMENT_ARRAY_BUFFER, glb.indices);
    return { model: { vao, count: glb.indices.length, instances: data.length / 8 }, places, shape };
  };
  const refill = (into: WebGLBuffer, data: Float32Array): void => {
    gl.bindBuffer(gl.ARRAY_BUFFER, into);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
  };

  const colour = themeColours(host);
  const boatData = new Float32Array(8);
  const boat = upload(boatModel(colour("wood-dark"), colour("mud-brick-mid"), colour("linen-undyed")), boatData, gl.DYNAMIC_DRAW);
  moving.push({ model: boat.model, walk: -1, move(at) { place(boatData, 0, boatPlace(at)); refill(boat.places, boatData); } });
  const loadAll = async (): Promise<void> => {
    const [kit, people] = await Promise.all([loadKitModels(plan.things.map((thing) => thing.model), kitUrl), loadTitlePeople(kitUrl, hour)]);
    if (stopped) return;
    for (const [name, model] of kit) {
      const things = plan.things.filter((thing) => thing.model === name);
      if (things.length === 0) continue;
      const data = new Float32Array(things.length * 8);
      things.forEach((thing, index) => place(data, index, thing));
      standing.push(upload(model, data, gl.STATIC_DRAW).model);
    }
    plan.walks.forEach((walk, index) => {
      for (const person of people) {
        if (person.walker !== walk.walker) continue;
        const data = new Float32Array(8);
        const vertices = new Float32Array(person.vertices);
        const { model, places, shape } = upload({ vertices, indices: person.indices }, data, gl.DYNAMIC_DRAW, gl.DYNAMIC_DRAW);
        moving.push({
          model, walk: index,
          move(at) {
            const step = walkPlace(walk, person, at);
            place(data, 0, step);
            refill(places, data);
            poseInto(person, step.way / person.stride, vertices);
            refill(shape, vertices);
          },
        });
      }
    });
  };

  // ---- Smoke, mist and birds ----
  const softData = new Float32Array(softCount(plan.smoke) * SOFT_FLOATS);
  const softVao = gl.createVertexArray();
  gl.bindVertexArray(softVao);
  const softBuffer = buffer(gl.ARRAY_BUFFER, softData, gl.DYNAMIC_DRAW);
  attribute(0, 4, 32, 0, 1);
  attribute(1, 4, 32, 16, 1);

  // ---- One picture ----
  let drawn = 0;
  /** The boat, and as many of the people as the setting allows. */
  const goers = () => moving.filter((entry) => entry.walk < setting.figures);
  const models = (): readonly Model[] => [...standing, ...goers().map((entry) => entry.model)];
  const drawModels = (list: readonly Model[]): void => {
    for (const model of list) {
      gl.bindVertexArray(model.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, model.count, gl.UNSIGNED_INT, 0, model.instances);
    }
  };
  /** Seconds the picture has moved; it stands while the drawing rests. */
  let time = 0;
  const draw = (): void => {
    if (width < 2 || gl.isContextLost()) return;
    for (const entry of goers()) entry.move(time);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    if (drawn % setting.shadowEvery === 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
      gl.viewport(0, 0, shadowSide, shadowSide);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const cast = programs.modelShadow;
      gl.useProgram(cast.program);
      gl.uniformMatrix4fv(cast.at("uView"), false, intoShadow);
      gl.uniform1f(cast.at("uMirror"), 1);
      gl.uniform1f(cast.at("uTime"), time);
      drawModels(models());
    }
    drawn++;
    const shot = shotFor(pictureShape(host.clientWidth, host.clientHeight));
    // A slow drift of the viewer, never more than a hand's breadth of the picture.
    const drift = Math.sin(time * 0.045);
    const eye: Vec3 = [shot.eye[0] + drift * 0.55, shot.eye[1] + Math.sin(time * 0.031) * 0.12, shot.eye[2]];
    const view = lookAt(eye, shot.target);
    const aspect = width / height;
    const matrix = multiply(perspective(shot.fov, aspect, 0.3, 400), view.matrix);
    const spanY = Math.tan(shot.fov / 2);

    const dress = (program: Program, mirrored: number): void => {
      gl.useProgram(program.program);
      gl.uniformMatrix4fv(program.at("uView"), false, matrix);
      gl.uniformMatrix4fv(program.at("uShadowMatrix"), false, intoShadow);
      gl.uniform1f(program.at("uMirror"), mirrored);
      gl.uniform1f(program.at("uTime"), time);
      gl.uniform3f(program.at("uSun"), SUN[0], SUN[1], SUN[2]);
      gl.uniform3f(program.at("uLamp"), LAMP[0], LAMP[1], LAMP[2]);
      gl.uniform3f(program.at("uEye"), eye[0], eye[1], eye[2]);
      gl.uniform3fv(program.at("uRight"), view.right);
      gl.uniform3fv(program.at("uUp"), view.up);
      gl.uniform3fv(program.at("uForward"), view.forward);
      gl.uniform2f(program.at("uSpan"), spanY * aspect, spanY);
      gl.uniform3fv(program.at("uAmbient"), colours.ambient);
      gl.uniform3fv(program.at("uBounce"), colours.bounce);
      for (const [name, value] of Object.entries(colours.air)) gl.uniform3fv(program.at(name), value);
      gl.uniform1i(program.at("uShadow"), 0);
      gl.uniform1i(program.at("uReflection"), 1);
    };
    const things = models();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, shadowMap);
    const world = (mirrored: number): void => {
      dress(programs.land, mirrored);
      for (const [name, value] of Object.entries(colours.land)) gl.uniform3fv(programs.land.at(name), value);
      gl.bindVertexArray(landVao);
      gl.drawElements(gl.TRIANGLES, land.indices.length, gl.UNSIGNED_INT, 0);
      dress(programs.model, mirrored);
      gl.uniform3fv(programs.model.at("uOpening"), colours.opening);
      gl.uniform3fv(programs.model.at("uEmber"), colours.ember);
      drawModels(things);
    };
    const sky = (): void => {
      dress(programs.sky, 1);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    gl.bindFramebuffer(gl.FRAMEBUFFER, mirrorTarget);
    gl.viewport(0, 0, mirrorWidth, mirrorHeight);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    world(-1);
    // The sky under the horizon is the sky above it, upside down.
    dress(programs.sky, -1);
    gl.uniform3f(programs.sky.at("uUp"), view.up[0], -view.up[1], view.up[2]);
    gl.uniform3f(programs.sky.at("uForward"), view.forward[0], -view.forward[1], view.forward[2]);
    gl.depthFunc(gl.LEQUAL);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    world(1);
    dress(programs.water, 1);
    gl.uniform3fv(programs.water.at("uDeep"), colours.deep);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, mirror);
    gl.bindVertexArray(waterVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    sky();
    writeSoft(plan.smoke, time, softData);
    gl.bindBuffer(gl.ARRAY_BUFFER, softBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, softData);
    dress(programs.soft, 1);
    gl.uniform3fv(programs.soft.at("uOpening"), colours.opening);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.bindVertexArray(softVao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, softData.length / 8);
    gl.depthMask(true);
  };

  // ---- From frame to frame ----
  let last = 0;
  let skipped = 0;
  let gaps: number[] = [];
  const restart = (): void => {
    last = 0;
    skipped = 0;
    gaps = [];
  };
  /** The frames of the last while came too slowly: a lighter picture, and after it (or at once, where it is hopeless) one that stands. */
  const judge = (gap: number): void => {
    if (skipped < FIRST_FRAMES) {
      skipped++;
      return;
    }
    gaps.push(gap);
    const verdict = judgeFrames(gaps, setting.frameMs);
    if (verdict === "wait") return;
    restart();
    if (verdict === "fine") return;
    setting = verdict === "hopeless" ? { ...setting, way: "held" } : lighterSetting(setting, facts());
    host.dataset["way"] = setting.way;
    resize();
  };
  const step = (now: number): void => {
    frame = 0;
    if (stopped || resting || setting.way !== "living") return;
    frame = requestAnimationFrame(step);
    if (last > 0 && now - last < setting.frameMs - 2) return;
    const gap = last > 0 ? now - last : 0;
    last = now;
    time += Math.min(gap, 100) / 1000;
    if (gap > 0) judge(gap);
    draw();
  };
  const go = (): void => {
    if (stopped || resting || drawn === 0 || frame !== 0 || document.hidden || setting.way !== "living") return;
    restart();
    frame = requestAnimationFrame(step);
  };
  const halt = (): void => {
    cancelAnimationFrame(frame);
    frame = 0;
  };
  const onVisibility = (): void => (document.hidden ? halt() : go());
  const watcher = new ResizeObserver(() => {
    if (stopped) return;
    const next = pictureSetting(facts());
    // The load found for this device stays; only the drawn size follows the window.
    setting = { ...setting, pixelRatio: Math.min(next.pixelRatio, setting.pixelRatio) };
    if (resize()) draw();
  });

  let settling = false;
  /** Gives the graphics memory back; what was drawn last stays as a plain picture. */
  const release = (picture: boolean): void => {
    if (stopped) return;
    if (picture) {
      draw();
      const copy = document.createElement("canvas");
      copy.width = width;
      copy.height = height;
      copy.getContext("2d")?.drawImage(canvas, 0, 0);
      host.append(copy);
    }
    stopped = true;
    halt();
    watcher.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    canvas.removeEventListener("webglcontextlost", lost);
    canvas.remove();
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
  const fail = (reason: unknown): void => {
    if (stopped) return;
    release(false);
    onFailed(reason);
  };
  const lost = (): void => fail("context lost");
  canvas.addEventListener("webglcontextlost", lost);
  document.addEventListener("visibilitychange", onVisibility);
  void loadAll().then(() => {
    if (stopped) return;
    for (const program of Object.values(programs)) program.check();
    resize();
    draw();
    watcher.observe(host);
    if (settling) release(true);
    onShown();
    go();
  }).catch(fail);

  return {
    rest() {
      resting = true;
      halt();
    },
    wake() {
      resting = false;
      go();
    },
    settle() {
      if (drawn > 0) release(true);
      else settling = true;
    },
    stop() {
      release(false);
    },
  };
}
