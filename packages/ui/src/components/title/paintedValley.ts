// The living valley without WebGL: the same ground, the same models, the same light and the
// same view, painted once into a plain canvas. It stands in when the browser gives no WebGL or
// takes it away, and when the page's address asks for a still picture. The work is cut into
// short steps, so that the menu answers while the picture is being painted.
//
// The light follows `valleyShaders.ts`, with one shade to a triangle where the shaders have one
// to a pixel.

import { boatModel, boatPlace } from "./boatModel";
import type { Drawing } from "./drawing";
import { loadKitModels, MODEL_FLOATS, type KitModel } from "./kitModel";
import { clamp, css, layered, noise, smooth, themeColours, type Colours, type Rgb } from "./paletteColours";
import { pictureSetting, pictureShape, type PictureFacts, type PictureShape } from "./pictureSetting";
import { lookAt, multiply, perspective, type Mat4, type Vec3 } from "./sceneMaths";
import { SOFT_FLOATS, softCount, writeSoft } from "./softThings";
import { LAMP, shadowMatrix, shotFor, SUN, valleyColours, type ValleyColours } from "./valleyLight";
import { loadTitlePeople, poseInto, type TitlePerson } from "./titlePeople";
import { buildLand, planValley, walkPlace, type Placed, type ValleyHour, type ValleyPlan } from "./valleyPlan";

/** Longest piece of work at a time. */
const STEP_MS = 10;
/** The sky is soft: one place in so many pixels is worked out, the rest lies between. */
const SKY_STEP = 4;
const LAND_FLOATS = 8;
const LAND_COLUMNS = 170;
const LAND_ROWS = 200;

type Triple = [number, number, number];

/** The sky's colour in a direction: `air` of the shaders. */
function airInto(c: ValleyColours["air"], x: number, y: number, z: number, out: Triple): void {
  const h = Math.max(y, 0);
  const flat = Math.hypot(x, z) * Math.hypot(SUN[0], SUN[2]) || 1;
  const glow = Math.max((x * SUN[0] + z * SUN[2]) / flat, 0) ** 9;
  const upper = smooth(0, 0.17, h);
  const zenith = smooth(0.1, 0.42, h);
  const near = Math.max(x * SUN[0] + y * SUN[1] + z * SUN[2], 0);
  const halo = 0.32 * near ** 40 + 0.12 * near ** 9;
  for (let i = 0; i < 3; i++) {
    let value = (c.uBlush[i] ?? 0) + ((c.uGlow[i] ?? 0) - (c.uBlush[i] ?? 0)) * glow;
    value += ((c.uUpper[i] ?? 0) - value) * upper;
    value += ((c.uZenith[i] ?? 0) - value) * zenith;
    out[i] = value + (c.uSunColour[i] ?? 0) * halo;
  }
}

/** From light to what the page shows, 0 to 255: `finish` of the shaders. */
function finishInto(colour: Triple): void {
  for (let i = 0; i < 3; i++) {
    const c = colour[i] ?? 0;
    colour[i] = (c * (1 + c * 0.12)) / (1 + c * 0.42);
  }
  const grey = colour[0] * 0.2126 + colour[1] * 0.7152 + colour[2] * 0.0722;
  for (let i = 0; i < 3; i++) {
    const c = Math.max(grey + ((colour[i] ?? 0) - grey) * 1.1, 0);
    const s = Math.min(1, c < 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
    colour[i] = (s + (s * s * (3 - 2 * s) - s) * 0.34) * 255;
  }
}

/** Mixes the air between the viewer and a place into its colour: `haze` of the shaders at time 0. */
function hazeInto(c: ValleyColours["air"], eye: Vec3, x: number, y: number, z: number, colour: Triple, air: Triple): void {
  const dx = x - eye[0];
  const far = Math.hypot(dx, y - eye[1], z - eye[2]);
  const height = Math.max(y, 0);
  const thick = (1 - Math.exp(-((Math.max(far - 14, 0) * 0.0125) ** 1.25))) * (0.72 + 0.28 * Math.exp(-height * 0.3));
  const ground = (1 - Math.exp(-Math.max(far - 18, 0) * 0.035)) * Math.exp(-height * 0.85) * (0.35 + 0.65 * layered(x * 0.09, z * 0.09));
  const amount = clamp(thick + ground * 0.42, 0, 0.96);
  airInto(c, dx / far, 0.035, (z - eye[2]) / far, air);
  for (let i = 0; i < 3; i++) colour[i] = (colour[i] ?? 0) + ((air[i] ?? 0) - (colour[i] ?? 0)) * amount;
}

/** Colours with a depth to each: the nearest triangle wins. */
class Sheet {
  readonly colours: Uint8ClampedArray<ArrayBuffer>;
  /** One over the distance; 0 where nothing was drawn. */
  readonly depth: Float32Array;

  constructor(readonly width: number, readonly height: number) {
    this.colours = new Uint8ClampedArray(width * height * 4);
    this.depth = new Float32Array(width * height);
  }

  /** Three corners of x, y, depth, red, green, blue, one after another. */
  triangle(p: Float64Array): void {
    const x0 = p[0] ?? 0, y0 = p[1] ?? 0, x1 = p[6] ?? 0, y1 = p[7] ?? 0, x2 = p[12] ?? 0, y2 = p[13] ?? 0;
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (area === 0) return;
    const left = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5));
    const right = Math.min(this.width - 1, Math.floor(Math.max(x0, x1, x2) - 0.5));
    const top = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5));
    const low = Math.min(this.height - 1, Math.floor(Math.max(y0, y1, y2) - 0.5));
    const { depth, colours, width } = this;
    for (let y = top; y <= low; y++) {
      for (let x = left; x <= right; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const b = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / area;
        const c = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / area;
        const a = 1 - b - c;
        if (a < 0 || b < 0 || c < 0) continue;
        const at = y * width + x;
        const near = a * (p[2] ?? 0) + b * (p[8] ?? 0) + c * (p[14] ?? 0);
        if (near <= (depth[at] ?? 0)) continue;
        depth[at] = near;
        colours[at * 4] = a * (p[3] ?? 0) + b * (p[9] ?? 0) + c * (p[15] ?? 0);
        colours[at * 4 + 1] = a * (p[4] ?? 0) + b * (p[10] ?? 0) + c * (p[16] ?? 0);
        colours[at * 4 + 2] = a * (p[5] ?? 0) + b * (p[11] ?? 0) + c * (p[17] ?? 0);
        colours[at * 4 + 3] = 255;
      }
    }
  }
}

/** Triangles in the world: nine numbers of places and one shade to each. */
interface Things {
  readonly places: Float32Array;
  readonly shades: Float32Array;
  readonly count: number;
}

interface View {
  readonly matrix: Mat4;
  readonly eye: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
  readonly forward: Vec3;
  readonly spanX: number;
  readonly spanY: number;
}

export interface PaintJob {
  readonly width: number;
  readonly height: number;
  readonly shape: PictureShape;
  readonly shadowSide: number;
  readonly figures: number;
  readonly plan: ValleyPlan;
  readonly hour: ValleyHour;
  readonly kit: ReadonlyMap<string, KitModel>;
  readonly people: readonly TitlePerson[];
  readonly colour: Colours;
}

const NEAREST = 0.3;

/** Paints the valley into a canvas, a piece at every step. */
function* paintValley(canvas: HTMLCanvasElement, job: PaintJob): Generator<void, void, void> {
  const { width, height, plan, kit, colour } = job;
  const colours = valleyColours(colour, job.hour);
  const { air, ambient, bounce, opening, ember, deep, land: ground } = colours;
  const sun = air.uSunColour;
  const shot = shotFor(job.shape);
  const looking = lookAt(shot.eye, shot.target);
  const spanY = Math.tan(shot.fov / 2);
  const view: View = { ...looking, eye: shot.eye, matrix: multiply(perspective(shot.fov, width / height, NEAREST, 400), looking.matrix), spanX: (spanY * width) / height, spanY };
  const { eye } = view;
  const mixed: Triple = [0, 0, 0];
  const veil: Triple = [0, 0, 0];

  // ---- Everything that stands, as triangles ----
  const boat = boatModel(colour("wood-dark"), colour("mud-brick-mid"), colour("linen-undyed"));
  const placed: [KitModel, Omit<Placed, "model">][] = [[boat, boatPlace(0)]];
  for (const thing of plan.things) {
    const model = kit.get(thing.model);
    if (model !== undefined) placed.push([model, thing]);
  }
  for (const walk of plan.walks.slice(0, job.figures)) {
    for (const person of job.people) {
      if (person.walker !== walk.walker) continue;
      const step = walkPlace(walk, person, 0);
      const vertices = new Float32Array(person.vertices);
      poseInto(person, step.way / person.stride, vertices);
      placed.push([{ vertices, indices: person.indices }, step]);
    }
  }
  const count = placed.reduce((sum, [model]) => sum + model.indices.length / 3, 0);
  const things: Things = { places: new Float32Array(count * 9), shades: new Float32Array(count * 3), count };
  let next = 0;
  for (const [{ vertices, indices }, { x, y, z, size, turn }] of placed) {
    const cos = Math.cos(turn) * size;
    const sin = Math.sin(turn) * size;
    for (let i = 0; i < indices.length; i++) {
      const from = (indices[i] ?? 0) * MODEL_FLOATS;
      const px = vertices[from] ?? 0;
      const pz = vertices[from + 2] ?? 0;
      things.places[next++] = px * cos + pz * sin + x;
      things.places[next++] = (vertices[from + 1] ?? 0) * size + y;
      things.places[next++] = -px * sin + pz * cos + z;
    }
  }
  yield;
  const land = buildLand(LAND_COLUMNS, LAND_ROWS);
  yield;

  // ---- The shadows: the depth of everything as the lamp sees it ----
  const side = job.shadowSide;
  const lampView = shadowMatrix();
  const shadows = new Sheet(side, side);
  const corner = new Float64Array(18);
  const intoLamp = (x: number, y: number, z: number, k: number): number => (lampView[k] ?? 0) * x + (lampView[4 + k] ?? 0) * y + (lampView[8 + k] ?? 0) * z + (lampView[12 + k] ?? 0);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) {
      const px = things.places[i * 9 + k * 3] ?? 0;
      const py = things.places[i * 9 + k * 3 + 1] ?? 0;
      const pz = things.places[i * 9 + k * 3 + 2] ?? 0;
      corner[k * 6] = (intoLamp(px, py, pz, 0) * 0.5 + 0.5) * side;
      corner[k * 6 + 1] = (intoLamp(px, py, pz, 1) * 0.5 + 0.5) * side;
      corner[k * 6 + 2] = 2 - intoLamp(px, py, pz, 2);
    }
    shadows.triangle(corner);
    if (i % 4000 === 3999) yield;
  }
  /** How much of the lamp's light reaches a place, 0 to 1. */
  const lampAt = (x: number, y: number, z: number): number => {
    const u = Math.floor((intoLamp(x, y, z, 0) * 0.5 + 0.5) * side);
    const v = Math.floor((intoLamp(x, y, z, 1) * 0.5 + 0.5) * side);
    if (u < 1 || v < 1 || u > side - 2 || v > side - 2) return 1;
    const here = 2 - intoLamp(x, y, z, 2) + 4 / side;
    let open = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if ((shadows.depth[(v + j) * side + u + i] ?? 0) <= here) open++;
    return open / 9;
  };

  // ---- The light on every triangle and on every corner of the ground ----
  let triangle = 0;
  for (const [{ vertices, indices }, { y, turn, light }] of placed) {
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    for (let i = 0; i < indices.length; i += 3, triangle++) {
      const from = (indices[i] ?? 0) * MODEL_FLOATS;
      const mx = vertices[from + 3] ?? 0;
      const mz = vertices[from + 5] ?? 0;
      const nx = mx * cos + mz * sin;
      const ny = vertices[from + 4] ?? 0;
      const nz = -mx * sin + mz * cos;
      const p = things.places;
      const o = triangle * 9;
      const cx = ((p[o] ?? 0) + (p[o + 3] ?? 0) + (p[o + 6] ?? 0)) / 3;
      const cy = ((p[o + 1] ?? 0) + (p[o + 4] ?? 0) + (p[o + 7] ?? 0)) / 3;
      const cz = ((p[o + 2] ?? 0) + (p[o + 5] ?? 0) + (p[o + 8] ?? 0)) / 3;
      const facing = Math.max(nx * LAMP[0] + ny * LAMP[1] + nz * LAMP[2], 0);
      const lamp = facing > 0 ? facing * lampAt(cx + nx * 0.05, cy + ny * 0.05, cz + nz * 0.05) : 0;
      const ex = eye[0] - cx, ey = eye[1] - cy, ez = eye[2] - cz;
      const far = Math.hypot(ex, ey, ez);
      const rim = (1 - Math.max((nx * ex + ny * ey + nz * ez) / far, 0)) ** 3 * Math.max(-(ex * SUN[0] + ey * SUN[1] + ez * SUN[2]) / far, 0);
      const strong = lamp * 2.5 + (rim > 0.02 ? rim * 0.55 * lampAt(cx + LAMP[0] * 0.3, cy + LAMP[1] * 0.3, cz + LAMP[2] * 0.3) : 0);
      const above = ny * 0.5 + 0.5;
      const foot = 0.55 + 0.45 * smooth(0, 0.5, cy - y);
      const own: Triple = [vertices[from + 6] ?? 0, vertices[from + 7] ?? 0, vertices[from + 8] ?? 0];
      const door = 1 - smooth(0.004, 0.012, Math.hypot(own[0] - opening[0], own[1] - opening[1], own[2] - opening[2]));
      const glow = light > 0 ? door * light : 0;
      const cloth = light < 0 && own[1] > 0.55 ? 0.8 * -light : 0;
      for (let k = 0; k < 3; k++) {
        const base = own[k] ?? 0;
        const lit = (bounce[k] ?? 0) + ((ambient[k] ?? 0) - (bounce[k] ?? 0)) * above;
        mixed[k] = base * (lit * foot + (sun[k] ?? 0) * (strong + cloth)) + (ember[k] ?? 0) * glow * 0.92;
      }
      hazeInto(air, eye, cx, cy, cz, mixed, veil);
      finishInto(mixed);
      things.shades.set(mixed, triangle * 3);
      if (triangle % 2000 === 1999) yield;
    }
  }
  const corners = land.vertices.length / LAND_FLOATS;
  const landShades = new Float32Array(corners * 3);
  for (let i = 0; i < corners; i++) {
    const [x = 0, y = 0, z = 0, nx = 0, ny = 0, nz = 0, edge = 0, rock = 0] = land.vertices.subarray(i * LAND_FLOATS, (i + 1) * LAND_FLOATS);
    const patches = layered(x * 0.55, z * 0.55);
    const meadow = smooth(0.3, 0.7, patches + (noise(x * 6, z * 6) - 0.5) * 0.25);
    const wetness = smooth(0, 0.7, edge);
    const green = smooth(0.7, 1.5, edge + (patches - 0.5) * 1.6);
    const dry = smooth(6.5, 9.5, edge + (patches - 0.5) * 3);
    const strata = 0.8 + 0.35 * noise(x * 0.4, y * 5);
    const lamp = Math.max(nx * LAMP[0] + ny * LAMP[1] + nz * LAMP[2], 0) * lampAt(x + nx * 0.06, y + ny * 0.06, z + nz * 0.06) * 2.5;
    for (let k = 0; k < 3; k++) {
      let c = (ground.uSilt[k] ?? 0) * (0.55 + 0.45 * wetness);
      c += ((ground.uGrassDark[k] ?? 0) + ((ground.uGrass[k] ?? 0) - (ground.uGrassDark[k] ?? 0)) * meadow - c) * green;
      c += ((ground.uDune[k] ?? 0) * (0.86 + 0.22 * patches) - c) * dry;
      c += ((ground.uRock[k] ?? 0) * strata - c) * rock;
      mixed[k] = c * ((bounce[k] ?? 0) + ((ambient[k] ?? 0) - (bounce[k] ?? 0)) * (ny * 0.5 + 0.5) + (sun[k] ?? 0) * lamp);
    }
    hazeInto(air, eye, x, y, z, mixed, veil);
    finishInto(mixed);
    landShades.set(mixed, i * 3);
    if (i % 2000 === 1999) yield;
  }

  // ---- The same world twice: as it stands, and upside down for the water ----
  const m = view.matrix;
  /** Puts a place into the corner `k`. False when it lies behind the viewer. */
  const project = (sheet: Sheet, up: number, k: number, x: number, y: number, z: number): boolean => {
    const h = y * up;
    const w = (m[3] ?? 0) * x + (m[7] ?? 0) * h + (m[11] ?? 0) * z + (m[15] ?? 0);
    if (w < NEAREST) return false;
    corner[k * 6] = (((m[0] ?? 0) * x + (m[4] ?? 0) * h + (m[8] ?? 0) * z + (m[12] ?? 0)) / w * 0.5 + 0.5) * sheet.width;
    corner[k * 6 + 1] = (0.5 - ((m[1] ?? 0) * x + (m[5] ?? 0) * h + (m[9] ?? 0) * z + (m[13] ?? 0)) / w * 0.5) * sheet.height;
    corner[k * 6 + 2] = 1 / w;
    return true;
  };
  function* drawWorld(sheet: Sheet, up: number): Generator<void, void, void> {
    for (let i = 0; i < land.indices.length; i += 3) {
      let ahead = true;
      let dry = false;
      for (let k = 0; k < 3; k++) {
        const at = land.indices[i + k] ?? 0;
        const y = land.vertices[at * LAND_FLOATS + 1] ?? 0;
        dry ||= y > 0;
        ahead &&= project(sheet, up, k, land.vertices[at * LAND_FLOATS] ?? 0, y, land.vertices[at * LAND_FLOATS + 2] ?? 0);
        for (let c = 0; c < 3; c++) corner[k * 6 + 3 + c] = landShades[at * 3 + c] ?? 0;
      }
      if (ahead && dry) sheet.triangle(corner);
      if (i % 24000 === 0) yield;
    }
    for (let i = 0; i < things.count; i++) {
      let ahead = true;
      let dry = false;
      for (let k = 0; k < 3; k++) {
        const at = i * 9 + k * 3;
        const y = things.places[at + 1] ?? 0;
        dry ||= y > 0;
        ahead &&= project(sheet, up, k, things.places[at] ?? 0, y, things.places[at + 2] ?? 0);
        for (let c = 0; c < 3; c++) corner[k * 6 + 3 + c] = things.shades[i * 3 + c] ?? 0;
      }
      if (ahead && dry) sheet.triangle(corner);
      if (i % 8000 === 7999) yield;
    }
  }
  const front = new Sheet(width, height);
  yield* drawWorld(front, 1);
  const mirror = new Sheet(Math.ceil(width / 2), Math.ceil(height / 2));
  yield* drawWorld(mirror, -1);

  // ---- The sky, coarse, as it is and as the water sees it ----
  const skyWidth = Math.ceil(width / SKY_STEP) + 1;
  const skyHeight = Math.ceil(height / SKY_STEP) + 1;
  const ray = (px: number, py: number, out: Triple): void => {
    const a = (px * 2 - 1) * view.spanX;
    const b = (1 - py * 2) * view.spanY;
    for (let k = 0; k < 3; k++) out[k] = (view.forward[k] ?? 0) + (view.right[k] ?? 0) * a + (view.up[k] ?? 0) * b;
  };
  const dir: Triple = [0, 0, 0];
  const skyInto = (y: number, disc: boolean, out: Triple): void => {
    const long = Math.hypot(dir[0], y, dir[2]);
    const dx = dir[0] / long, dy = y / long, dz = dir[2] / long;
    airInto(air, dx, dy, dz, out);
    const u = (dx / -dz) * 1.6;
    const v = dy * 15;
    const cloud = smooth(0.5, 0.78, layered(u * 1.7, v + 3) * 0.72 + layered(u * 4, v * 2.6 + 9) * 0.28) * smooth(0.03, 0.12, dy) * smooth(0.5, 0.2, dy) * 0.62;
    const near = Math.max(dx * SUN[0] + dy * SUN[1] + dz * SUN[2], 0);
    const warm = near ** 7;
    const full = disc ? smooth(0.99964, 0.99978, near) : 0;
    for (let k = 0; k < 3; k++) {
      const lit = (air.uBlush[k] ?? 0) * 0.92 * (1 - warm) + (air.uGlow[k] ?? 0) * 1.25 * warm;
      let c = (out[k] ?? 0) * (1 - cloud) + lit * cloud + (sun[k] ?? 0) * 0.55 * near ** 700;
      c += ((sun[k] ?? 0) * 5 - c) * full;
      out[k] = c;
    }
  };
  const skyImage = new ImageData(skyWidth, skyHeight);
  const skyBelow = new Float32Array(skyWidth * skyHeight * 3);
  for (let y = 0; y < skyHeight; y++) {
    for (let x = 0; x < skyWidth; x++) {
      const at = y * skyWidth + x;
      ray((x * SKY_STEP) / width, (y * SKY_STEP) / height, dir);
      skyInto(Math.max(dir[1], 0), false, mixed);
      finishInto(mixed);
      skyImage.data.set(mixed, at * 4);
      skyImage.data[at * 4 + 3] = 255;
      skyInto(Math.max(-dir[1], 0), true, mixed);
      finishInto(mixed);
      skyBelow.set(mixed, at * 3);
    }
    if (y % 16 === 15) yield;
  }

  // ---- The water, wherever the river's level is nearer than what was drawn ----
  const swell = (x: number, z: number): number => noise(x * 0.7, z * 2.2) * 0.6 + noise(x * 2.3 + 11, z * 6) * 0.3 + noise(x * 6, z * 14 + 7) * 0.1;
  const seen: Triple = [0, 0, 0];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const px = (x + 0.5) / width;
      const py = (y + 0.5) / height;
      ray(px, py, dir);
      if (dir[1] >= -0.0001) continue;
      const along = eye[1] / -dir[1];
      const at = y * width + x;
      if (1 / along <= (front.depth[at] ?? 0)) continue;
      const wx = eye[0] + dir[0] * along;
      const wz = eye[2] + dir[2] * along;
      const long = Math.hypot(dir[0], dir[1], dir[2]);
      const far = along * long;
      const here = swell(wx, wz);
      const calm = 0.055 / (1 + far * 0.055) / 0.06;
      const sx = (swell(wx + 0.06, wz) - here) * calm;
      const sz = (swell(wx, wz + 0.06) - here) * calm;
      const ex = -dir[0] / long, ey = -dir[1] / long, ez = -dir[2] / long;
      const mx = clamp(px + sx * 0.25, 0.002, 0.998);
      const my = clamp(py - sz * 0.45, 0.002, 0.998);
      const inMirror = Math.floor(my * mirror.height) * mirror.width + Math.floor(mx * mirror.width);
      if ((mirror.depth[inMirror] ?? 0) > 0) for (let k = 0; k < 3; k++) seen[k] = mirror.colours[inMirror * 4 + k] ?? 0;
      else {
        const inSky = Math.round((my * height) / SKY_STEP) * skyWidth + Math.round((mx * width) / SKY_STEP);
        for (let k = 0; k < 3; k++) seen[k] = skyBelow[inSky * 3 + k] ?? 0;
      }
      const steep = 1 / Math.hypot(sx, 1, sz);
      const bare = Math.min(0.94, (0.1 + 0.9 * (1 - Math.max((-sx * ex + ey - sz * ez) * steep, 0)) ** 3.2) * 1.15);
      const hx = SUN[0] + ex, hy = SUN[1] + ey, hz = SUN[2] + ez;
      const half = Math.hypot(hx, hy, hz);
      // The sun on the ripples: single sparks, and the path of light under it.
      const single = Math.max((-sx * 5 * hx + hy - sz * 5 * hz) / half / Math.sqrt(1 + 25 * (sx * sx + sz * sz)), 0);
      const path = Math.max((-sx * 3 * hx + hy - sz * 3 * hz) / half / Math.sqrt(1 + 9 * (sx * sx + sz * sz)), 0);
      const spark = single ** 420 * smooth(0.35, 0.8, noise(wx * 3, wz * 11)) * 4 + path ** 90 * 0.55;
      const lamp = 0.35 * lampAt(wx, 0, wz);
      for (let k = 0; k < 3; k++) {
        const s = (seen[k] ?? 0) / 255;
        let back = s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        back /= Math.max(1 - back * 0.36, 0.4);
        const body = (deep[k] ?? 0) * ((ambient[k] ?? 0) + (sun[k] ?? 0) * lamp);
        mixed[k] = body + (back - body) * bare + (sun[k] ?? 0) * spark;
      }
      hazeInto(air, eye, wx, 0, wz, mixed, veil);
      finishInto(mixed);
      front.colours[at * 4] = mixed[0];
      front.colours[at * 4 + 1] = mixed[1];
      front.colours[at * 4 + 2] = mixed[2];
      front.colours[at * 4 + 3] = 255;
    }
    if (y % 6 === 5) yield;
  }

  // ---- Together, with the sun's disc, the mist, the smoke and the birds ----
  const paper = canvas.getContext("2d");
  if (paper === null) throw new Error("no canvas to paint on");
  canvas.width = width;
  canvas.height = height;
  const sheetOf = (image: ImageData): HTMLCanvasElement => {
    const made = document.createElement("canvas");
    made.width = image.width;
    made.height = image.height;
    made.getContext("2d")?.putImageData(image, 0, 0);
    return made;
  };
  paper.imageSmoothingQuality = "high";
  paper.drawImage(sheetOf(skyImage), -SKY_STEP / 2, -SKY_STEP / 2, skyWidth * SKY_STEP, skyHeight * SKY_STEP);
  const onPage = (x: number, y: number, z: number): { readonly x: number; readonly y: number; readonly unit: number } | null =>
    project(front, 1, 0, x, y, z) ? { x: corner[0] ?? 0, y: corner[1] ?? 0, unit: ((corner[2] ?? 0) * height) / 2 / spanY } : null;
  const asRgb = (light: readonly [number, number, number]): Rgb => {
    const shown: Triple = [...light];
    finishInto(shown);
    return shown;
  };
  const disc = onPage(eye[0] + SUN[0] * 100, eye[1] + SUN[1] * 100, eye[2] + SUN[2] * 100);
  if (disc !== null) {
    const radius = disc.unit * 100 * 0.0242;
    const glow = paper.createRadialGradient(disc.x, disc.y, radius * 0.9, disc.x, disc.y, radius * 2.4);
    glow.addColorStop(0, css(asRgb([sun[0] * 3, sun[1] * 3, sun[2] * 3]), 0.45));
    glow.addColorStop(1, css(asRgb(sun), 0));
    paper.fillStyle = glow;
    paper.fillRect(disc.x - radius * 2.4, disc.y - radius * 2.4, radius * 4.8, radius * 4.8);
    paper.fillStyle = css(asRgb([sun[0] * 5, sun[1] * 5, sun[2] * 5]));
    paper.beginPath();
    paper.arc(disc.x, disc.y, radius, 0, Math.PI * 2);
    paper.fill();
  }
  paper.drawImage(sheetOf(new ImageData(front.colours, width, height)), 0, 0);
  yield;
  const soft = new Float32Array(softCount(plan.smoke) * SOFT_FLOATS);
  writeSoft(plan.smoke, 0, soft);
  for (let i = 0; i < soft.length; i += SOFT_FLOATS) {
    const [x = 0, y = 0, z = 0, size = 0, strength = 0, stretch = 1, , bird = 0] = soft.subarray(i, i + SOFT_FLOATS);
    const at = onPage(x, y, z);
    if (at === null) continue;
    const radius = size * at.unit;
    paper.save();
    paper.translate(at.x, at.y);
    paper.scale(stretch, 1);
    if (bird === 1) {
      paper.strokeStyle = css(asRgb([opening[0], opening[1], opening[2]]), 0.85);
      paper.lineWidth = Math.max(1, radius * 0.16);
      paper.beginPath();
      paper.moveTo(-radius, radius * 0.12);
      paper.quadraticCurveTo(-radius * 0.45, -radius * 0.42, 0, 0);
      paper.quadraticCurveTo(radius * 0.45, -radius * 0.42, radius, radius * 0.12);
      paper.stroke();
    } else {
      const far = Math.hypot(x - eye[0], z - eye[2]);
      airInto(air, (x - eye[0]) / far, 0.05, (z - eye[2]) / far, veil);
      const puff = paper.createRadialGradient(0, 0, 0, 0, 0, radius);
      const tint = asRgb(veil);
      for (const [stop, share] of [[0, 0.9], [0.3, 0.5], [0.6, 0.2], [1, 0]] as const) puff.addColorStop(stop, css(tint, strength * share));
      paper.fillStyle = puff;
      paper.fillRect(-radius, -radius, radius * 2, radius * 2);
    }
    paper.restore();
  }
}

export interface PaintOptions {
  readonly facts: () => PictureFacts;
  readonly kitUrl: string;
  readonly hour: ValleyHour;
  readonly onShown: () => void;
  readonly onFailed: (reason: unknown) => void;
}

export function startPainted(host: HTMLElement, { facts, kitUrl, hour, onShown, onFailed }: PaintOptions): Drawing {
  const plan = planValley(hour);
  let stopped = false;
  let round = 0;
  // A message to oneself comes back at once, where a timer of 0 ms waits several.
  const channel = new MessageChannel();
  let carryOn: (() => void) | null = null;
  channel.port1.onmessage = () => carryOn?.();
  const canvas = document.createElement("canvas");
  host.append(canvas);
  const paint = (kit: ReadonlyMap<string, KitModel>, people: readonly TitlePerson[]): void => {
    const mine = ++round;
    const now = facts();
    // Whatever the device is, this way of drawing keeps to the painted picture's load.
    const setting = pictureSetting({ ...now, graphics: "none" });
    const fresh = document.createElement("canvas");
    const steps = paintValley(fresh, {
      width: Math.max(2, Math.round(now.width * setting.pixelRatio)), height: Math.max(2, Math.round(now.height * setting.pixelRatio)),
      shape: pictureShape(now.width, now.height), shadowSide: setting.shadowSide, figures: setting.figures, plan, hour, kit, people, colour: themeColours(host),
    });
    const go = (): void => {
      if (stopped || mine !== round) return;
      try {
        const from = performance.now();
        while (performance.now() - from < STEP_MS) {
          if (steps.next().done !== true) continue;
          canvas.width = fresh.width;
          canvas.height = fresh.height;
          canvas.getContext("2d")?.drawImage(fresh, 0, 0);
          onShown();
          return;
        }
        carryOn = go;
        channel.port2.postMessage(null);
      } catch (error) {
        onFailed(error);
      }
    };
    go();
  };
  let watcher: ResizeObserver | null = null;
  Promise.all([loadKitModels(plan.things.map((thing) => thing.model), kitUrl), loadTitlePeople(kitUrl, hour)]).then(([kit, people]) => {
    if (stopped) return;
    let size = "";
    watcher = new ResizeObserver(() => {
      const { width, height } = facts();
      const now = `${String(width)} ${String(height)}`;
      if (width < 2 || height < 2 || now === size) return;
      size = now;
      paint(kit, people);
    });
    watcher.observe(host);
  }).catch(onFailed);

  const nothing = (): void => undefined;
  return {
    rest: nothing,
    wake: nothing,
    settle: nothing,
    stop() {
      stopped = true;
      channel.port1.close();
      watcher?.disconnect();
    },
  };
}
