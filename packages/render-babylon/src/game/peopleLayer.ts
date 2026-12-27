// Everybody on the map (M1-28; REN-M4, REN-M7, REN-M9, REN-X7): the walkers of the simulation,
// the townspeople of `streetLife.ts` and those who stand at their work, drawn with thin
// instances. One draw call per garment in use, one for all contact shadows, and one per kind
// of headwear or carried thing in use; how many people there are makes no difference to that.
//
// - A walker's place is read from (fromTile, toTile, progress) and the frame's interpolation
//   factor: at `alpha` the frame shows the state between the previous tick and the current one,
//   so a walker is (progress - 1 + alpha) ticks into its move. `figure/wayfarer.ts` makes a
//   curve in a lane of it.
// - Steps are turned by the ground a figure covers on the screen's map, in its own body heights.
//   So feet stand where they stand at every speed, size and zoom step, and rest in a pause.
// - A figure's size depends on the scale of the view (`figureHeights` of street-life.json): far
//   away people are drawn larger than life, or they would be a few pixels.
// - Figures are counted against `figuresMax`, the walkers of the rules first; those at their work, then the townspeople, stop at `townspeopleUntil`. Props do not count.
// - What a figure remembers from frame to frame (`Actor`: how far its step is, what it did before,
//   since when it is there) is for the picture only and measured in the simulation's time.
//
// Buffers and actors are kept and reused: a frame allocates nothing once enough people were there.

import { Material } from "@babylonjs/core/Materials/material.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { FIGURE_CUTS, type ContentDb, type FigureCarry, type FiguresDef, type StreetLifeDef } from "@rc/content";
import type { SimView } from "@rc/sim-core";

import { ThinInstancer } from "../spike/thinInstancer.js";
import type { SkinnedGeometry } from "./figure/body.js";
import { CartQueue } from "./figure/cartQueue.js";
import { CART_AHEAD, hasOwnColour, HATS, PROP_NAMES, propGeometry, cartLoadOf, type Held, type PropName } from "./figure/carry.js";
import { heldMatrix, type Clip } from "./figure/clips.js";
import { ACCENT_KIND, BONES_KIND, CLOTH_KIND, FigurePlugin, packColor, POSE_KIND } from "./figure/figureMaterial.js";
import { buildFigures, colorOf, type Bearing, type FigureSet, type Member } from "./figure/figures.js";
import { multiply } from "./figure/rig.js";
import { drawWalker, newWay, resetWay, type Drawn, type WayState } from "./figure/wayfarer.js";
import { BOAT_MODELS } from "./modelTable.js";
import { newPlace } from "./followers.js";
import type { GroundField } from "./groundMath.js";
import { createSourceMesh, type SourceGeometry } from "./instanceSet.js";
import type { GameKit } from "./kit.js";
import { slotColor, type Rgb } from "./look.js";
import { PackAnimals, STAGED, type StagedCaravan } from "./packAnimals.js";
import { figuresOfWalker, POSTS_IN_ORDER, postsSeen } from "./posts.js";
import { onRamp, surfaceHeight } from "./roadShape.js";
import {
  CARRY_BASKET_EMPTY, CARRY_BASKET_FOOD, CARRY_HOE, CARRY_HOE_WORK, CARRY_JAR_DRY, CARRY_JAR_FULL, CARRY_SHEAF, CARRY_SHEAF_WORK, CARRY_SICKLE, CARRY_SICKLE_WORK, CARRY_STICK, CARRY_STICK_SIT, emptyPerson, HAT_CLOTH, HAT_REED, STREET_DOINGS,
  type StreetDoing, type StreetLife, type StreetPerson, type Stroll,
} from "./streetLife.js";
import { streetOf } from "./streetWorld.js";
import type { Post } from "./workSigns.js";

// The extra buffers of a body and of a carried thing, in this order.
const BODY_EXTRAS = [{ kind: POSE_KIND, stride: 4 }, { kind: CLOTH_KIND, stride: 4 }, { kind: ACCENT_KIND, stride: 4 }];
const PROP_EXTRAS = [{ kind: ACCENT_KIND, stride: 4 }];
const WHITE: Rgb = [1, 1, 1];
const TICKS_PER_SECOND = 10;
const SHADOW_SIDES = 14;
/** The shadow's radius in figure heights, its darkest alpha, and its lift above the floor in units. */
const SHADOW_RADIUS = 0.36;
const SHADOW_ALPHA = 0.42;
const SHADOW_LIFT = 0.012;
/** A pointer this near to a figure points at it, in CSS pixels, however small the figure is. */
const POINT_REACH = 7;
/** A figure that is this far from where it was in the last frame, in tiles, was put there and did not walk. */
const JUMP = 1.5;
/**
 * A townsperson who is farther than this from their last place, in tiles, was put there: the town
 * changed and their errand with it. They fade out where they were and in where they are now.
 */
const PUT_THERE = 0.35;
/** Keys of those who fade at such a place, above all others. */
const LEFT_KEYS = 2 ** 41;
/** A building farther than this from somebody who comes or goes, in tiles, is not the one whose door they use. */
const DOOR_REACH = 1.6;

/** How much of the room guests are given somebody who stands in the middle of it is moved. */
const ROOM_PUSH = 0.75;

/** Whom the pointer is on. */
export type PersonHit =
  | { readonly kind: "walker"; readonly id: number }
  | { readonly kind: "resident"; readonly house: number; readonly index: number; readonly child: boolean; readonly doing: StreetDoing };

/** Dev page: one figure of a staged scene, on the spot or on its way. */
export interface StagedPerson {
  /** A walker kind of the content (all its people come), "townsperson" or "child". */
  readonly kind: string;
  readonly loaded?: boolean;
  /** "townsperson": bare-headed. */
  readonly bare?: boolean;
  /** "townsperson": what they carry. */
  readonly carry?: FigureCarry;
  /** "townsperson": somebody old. */
  readonly old?: boolean;
  /** "townsperson" and "child": the tier of the house, and the number from 0 to 1 that picks clothes and size. */
  readonly tier?: number;
  readonly look?: number;
  readonly x: number;
  readonly y: number;
  readonly faceX: number;
  readonly faceY: number;
  readonly walking: boolean;
  /** Where in its loop the figure is, 0 up to 1; without it the loop follows the simulation's time. */
  readonly phase?: number;
}
/** People in place of everybody: a list, or a crowd of so many who walk in rows from a tile on. */
export type FigureStage = { readonly people: readonly StagedPerson[] } | { readonly crowd: number; readonly x: number; readonly y: number };

/** Projects a world point to client pixels, into `out` as x, y. */
export type Projector = (x: number, y: number, z: number, out: [number, number]) => void;

/** A person as the layer remembers them between two frames. Reused. */
interface Actor {
  key: number;
  /** The last frame that showed them. */
  seen: number;
  // Who they are, for pointing: a walker's id, or a house, a number in it and what they do.
  walker: number;
  house: number;
  index: number;
  doing: number;
  child: boolean;
  /** Buildings whose door they may use: where they go to first, then where they are from. */
  target: number;
  home: number;
  // Looks.
  cut: number;
  cloth: Rgb;
  accent: Rgb;
  hat: Held | null;
  hatTint: Rgb;
  skin: number;
  bearing: Bearing;
  /** Their height as a share of an adult's. */
  share: number;
  /** The same for all of a kind: guests from far lands stand over a crowd. */
  tall: number;
  // The place asked for, in tiles, and the floor when it is not the ground's.
  x: number;
  y: number;
  floor: number;
  faceX: number;
  faceY: number;
  moving: boolean;
  /** Ticks a tile, for the choice of the gait. */
  pace: number;
  /** At most so tall, in tiles. */
  tallest: number;
  /** Fixed place in the loop, or NaN. */
  fixed: number;
  // Motion.
  readonly way: WayState;
  lastX: number;
  lastY: number;
  phase: number;
  /** An own share of a loop, so that not all step or breathe together. */
  beat: number;
  clip: Clip | null;
  row: number;
  fromRow: number;
  blendStart: number;
  born: number;
  gone: number;
  doorX: number;
  doorY: number;
}

/** The share of a whole that belongs to a number, evenly spread and the same for ever. */
function spread(n: number, salt: number): number {
  let h = Math.imul(n ^ (salt * 0x9e3779b1), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** A flat disc, dark in the middle and clear at its rim. */
function shadowDisc(): SourceGeometry {
  const positions: number[] = [0, 0, 0];
  const colors: number[] = [1, 1, 1, SHADOW_ALPHA];
  const indices: number[] = [];
  // An inner ring of nearly full strength, so that the shadow has a body and a soft rim.
  for (const [radius, alpha] of [[0.5, SHADOW_ALPHA * 0.85], [1, 0]] as const) {
    for (let i = 0; i < SHADOW_SIDES; i++) {
      const angle = (i / SHADOW_SIDES) * Math.PI * 2;
      positions.push(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      colors.push(1, 1, 1, alpha);
    }
  }
  for (let i = 0; i < SHADOW_SIDES; i++) {
    const a = 1 + i;
    const b = 1 + ((i + 1) % SHADOW_SIDES);
    indices.push(0, a, b, a, a + SHADOW_SIDES, b + SHADOW_SIDES, a, b + SHADOW_SIDES, b);
  }
  const normals = positions.map((_, i) => (i % 3 === 1 ? 1 : 0));
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), colors: new Float32Array(colors), indices: new Uint32Array(indices), triangles: indices.length / 3 };
}

/** The material of the dark spot under a figure (style guide, section 10: `contact`). */
function contactMaterial(scene: Scene): StandardMaterial {
  const contact = new StandardMaterial("contact", scene);
  contact.disableLighting = true;
  contact.emissiveColor = new Color3(...slotColor("soil_wet")).scale(0.45);
  contact.backFaceCulling = false;
  contact.disableDepthWrite = true;
  contact.zOffset = -1;
  return contact;
}

export class PeopleLayer {
  readonly set: FigureSet;
  readonly street: StreetLife;
  private readonly full: ThinInstancer[] = [];
  private readonly simple: ThinInstancer[] = [];
  private bodies: readonly ThinInstancer[];
  private readonly shadows: ThinInstancer;
  private readonly props = {} as Record<PropName, ThinInstancer>;
  private readonly all: ThinInstancer[] = [];
  private readonly field: GroundField;
  private readonly view: SimView;
  private readonly tuning: StreetLifeDef;
  private readonly def: FiguresDef;
  private readonly ticksPerTile: number;
  /** Undefined for a kind that is no person: a boat (boatLayer.ts). */
  private readonly kinds: readonly (readonly Member[] | undefined)[];
  private readonly kindIds: readonly string[];
  private readonly cartLoads: readonly ReturnType<typeof cartLoadOf>[];
  private readonly skins: readonly number[];
  private readonly tierTunics: readonly (readonly Rgb[])[];
  private readonly tierCloths: readonly Rgb[];
  private readonly folkCuts: readonly number[];
  private readonly oldCuts: readonly number[];
  /** Young pairs on their way from one house to another (`pairMoves`). */
  private readonly pairs: { readonly key: number; readonly left: number; readonly from: number; readonly to: number; readonly way: Stroll }[] = [];
  private pairCount = 0;
  private pairMembers: readonly Member[] = [];
  /** By cut: whether it is a woman's. */
  private readonly womanCuts: readonly boolean[];
  /** The headcloth of those with a pole of jars. */
  private readonly waterCloth: Rgb;
  private readonly sash: Rgb;
  private readonly person: StreetPerson = emptyPerson();
  private readonly sought: StreetPerson = emptyPerson();
  /** Those who push a cart, apart from each other. */
  private readonly carts: CartQueue;
  private readonly filed = newPlace();
  private readonly drawnAt: Drawn = { x: 0, y: 0, faceX: 0, faceY: 1, moving: false };
  /** Walkers on a ramp in the last frame, and the tile one of them came from and goes to. */
  readonly rampWalkers = { count: 0, from: -1, to: -1 };
  /** Ticks since the last frame. */
  private elapsed = 0;
  private leftCount = 0;
  /** The walkers of the rules, the townspeople, those at their posts, and all figures drawn in the last frame. */
  walkerCount = 0;
  townspeople = 0;
  atPosts = 0;
  figures = 0;
  /** Bodies are the simple ones below this many pixels a tile, where that is more than the table's own bound (the fast picture). */
  simpleBelow = 0;
  /** Height of a standing adult in units in the last frame. */
  adultHeight = 0;
  /** Off: no townspeople (to measure what they cost). */
  streetShown = true;
  /** Who stands at work (`WorkSigns.posts`). */
  posts: readonly Post[] = [];
  /** Dev page: a row of every role at this tile. */
  lineUp: { readonly x: number; readonly y: number } | null = null;
  /** Dev page: these figures in place of everybody. */
  stage: FigureStage | null = null;
  /** The donkeys that go behind a drover, and those in the yards. */
  readonly pack: PackAnimals;
  /** Dev page: a caravan beside everybody. */
  caravan: StagedCaravan | null = null;
  // Actors by who they are, the ones drawn in this frame in the order of drawing, and the ones to use again.
  private readonly actors = new Map<number, Actor>();
  private readonly spare: Actor[] = [];
  private readonly drawn: (Actor | undefined)[] = [];
  /** Per drawn figure x, y, z and height, for pointing. */
  private places = new Float32Array(64 * 4);
  private readonly spot: [number, number] = [0, 0];
  private frameNumber = 0;
  private lastTime = Number.NaN;
  /** Nothing is known of the moment before this frame: nobody fades, turns or changes step. */
  private sudden = true;
  private now = 0;
  // Scratch of the figure being placed.
  private readonly frame = new Float32Array(16);
  private readonly held = new Float32Array(16);
  private readonly heldB = new Float32Array(16);
  private readonly door: [number, number] = [0, 0];

  constructor(scene: Scene, material: Material, kit: GameKit, field: GroundField, view: SimView, content: ContentDb, tuning: StreetLifeDef, figures?: FiguresDef) {
    this.field = field;
    this.view = view;
    this.tuning = tuning;
    this.ticksPerTile = Math.max(1, content.walkers.ticksPerTile);
    const set = buildFigures(figures);
    this.set = set;
    this.def = set.def;
    new FigurePlugin(material, scene, set.table);
    for (const body of set.bodies) {
      this.full.push(this.bodyInstances(scene, `people:${body.cut}`, body.full, material));
      this.simple.push(this.bodyInstances(scene, `people:${body.cut}-far`, body.simple, material));
    }
    this.bodies = this.full;

    const disc = createSourceMesh(scene, "people:shadow", shadowDisc(), contactMaterial(scene));
    disc.hasVertexAlpha = true;
    this.shadows = this.instances(disc, 64, []);
    for (const name of PROP_NAMES) {
      this.props[name] = this.instances(createSourceMesh(scene, `people:${name}`, propGeometry(kit, name, set.def.measures.adult), material), 16, PROP_EXTRAS);
    }

    this.pack = new PackAnimals({
      body: (name, geometry) => this.bodyInstances(scene, name, geometry, material),
      prop: (name, geometry) => this.instances(createSourceMesh(scene, name, geometry, material), 4, PROP_EXTRAS),
      shadow: (x, ground, z, dirX, dirZ, across, along, shown) => {
        this.castShadow(x, ground, z, dirX, dirZ, across * shown, along * shown);
      },
    }, set, field, view, content, this.ticksPerTile);

    this.kindIds = content.walkers.kinds.map((kind) => kind.id);
    this.kinds = this.kindIds.map((id) => (BOAT_MODELS[id] !== undefined ? undefined : (set.kinds.get(id) ?? set.plain)));
    this.cartLoads = content.goods.map((good) => cartLoadOf(good.id));
    this.skins = set.skins.map(packColor);
    const { townsfolk } = set.def;
    this.tierTunics = townsfolk.tunics.map((slots) => slots.map(colorOf));
    this.tierCloths = townsfolk.cloths.map(colorOf);
    this.waterCloth = colorOf(townsfolk.waterCloth);
    this.womanCuts = FIGURE_CUTS.map((cut) => set.def.cuts[cut].shape === "woman");
    this.folkCuts = townsfolk.cuts.map((cut) => FIGURE_CUTS.indexOf(cut));
    this.oldCuts = townsfolk.old.cuts.map((cut) => FIGURE_CUTS.indexOf(cut));
    // Two grown people in the clothes of those who arrive, the first with the bundle.
    this.pairMembers = (set.kinds.get("migrant_family") ?? set.plain).slice(0, 2);
    this.sash = slotColor("reed_dark");
    this.street = streetOf(view, content, tuning);
    this.carts = new CartQueue(field.width, this.ticksPerTile);
  }

  private instances(mesh: Mesh, capacity: number, extras: readonly { readonly kind: string; readonly stride: number }[]): ThinInstancer {
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.setEnabled(false);
    const instancer = new ThinInstancer(mesh, capacity, extras);
    this.all.push(instancer);
    return instancer;
  }

  private bodyInstances(scene: Scene, name: string, body: SkinnedGeometry, material: Material): ThinInstancer {
    const mesh = createSourceMesh(scene, name, body, material);
    const vertices = body.positions.length / 3;
    const bones = new Float32Array(vertices * 3);
    for (let v = 0; v < vertices; v++) {
      bones[v * 3] = body.boneIndices[v * 4] ?? 0;
      bones[v * 3 + 1] = body.boneIndices[v * 4 + 1] ?? 0;
      bones[v * 3 + 2] = body.boneWeights[v * 4 + 1] ?? 0;
    }
    mesh.setVerticesData(BONES_KIND, bones, false, 3);
    return this.instances(mesh, 32, BODY_EXTRAS);
  }

  /** Triangles of the bodies: the largest full one and the largest simple one. */
  get triangles(): { readonly full: number; readonly simple: number } {
    const most = (which: "full" | "simple"): number => Math.max(...this.set.bodies.map((body) => body[which].triangles));
    return { full: most("full"), simple: most("simple") };
  }

  /** Height of an adult at a scale of the view, in units. */
  heightAt(pixelsPerTile: number): number {
    const table = this.tuning.figureHeights;
    let height = table[0]?.hundredths ?? 45;
    for (let i = 0; i < table.length; i++) {
      const row = table[i];
      if (row === undefined) break;
      if (pixelsPerTile <= row.pixelsPerTile) {
        const before = table[i - 1];
        if (before === undefined) return row.hundredths / 100;
        const share = (pixelsPerTile - before.pixelsPerTile) / (row.pixelsPerTile - before.pixelsPerTile);
        return (before.hundredths + (row.hundredths - before.hundredths) * share) / 100;
      }
      height = row.hundredths;
    }
    return height / 100;
  }

  /** Forgets who was where: after a load, or when the whole view is made anew. */
  reset(): void {
    this.lastTime = Number.NaN;
    this.pairs.length = 0;
    this.pack.forget();
  }

  /**
   * Two young people have moved from one house to another. By the rules they are there at once; the picture lets them walk,
   * with one bundle. Forgotten after a load, and where no way leads from door to door nobody is shown.
   */
  pairMoves(from: number, to: number): void {
    if (this.pairs.length >= PAIRS_MAX) return;
    const left = this.view.tick;
    const way = this.street.stroll(from, to, left);
    if (way !== null) this.pairs.push({ key: PAIR_KEYS + 8 * this.pairCount++, left, from, to, way });
  }

  /** Writes everybody's place for this frame. No allocation unless a buffer has to grow. */
  update(alpha: number, pixelsPerTile: number): void {
    this.adultHeight = this.heightAt(pixelsPerTile);
    this.bodies = pixelsPerTile < Math.max(this.def.farBelow, this.simpleBelow) ? this.simple : this.full;
    for (const instancer of this.all) instancer.count = 0;
    this.figures = 0;
    this.frameNumber++;
    const time = this.view.tick - 1 + alpha;
    this.now = time;
    // After a jump in time (a load, a picture of a later day) nobody is half way through a door.
    this.elapsed = Math.max(0, time - this.lastTime);
    this.sudden = !(time >= this.lastTime && time - this.lastTime <= this.def.fadeTicks);
    this.lastTime = time;
    this.pack.begin(time, this.elapsed, this.sudden, this.adultHeight, this.bodies === this.simple);

    if (this.stage !== null || this.lineUp !== null) {
      this.sudden = true;
      this.walkerCount = 0;
      this.townspeople = 0;
      this.atPosts = 0;
      if (this.stage !== null) this.placeStage(this.stage, time);
      else if (this.lineUp !== null) this.placeLineUp(this.lineUp);
    } else {
      this.placeWalkers(alpha, time);
      this.placePairs(time);
      this.walkerCount = this.view.walkers.count;
      if (this.caravan !== null) this.placeCaravan(this.caravan);
      // Before those who fill what is left of the room: the donkeys are drawn as people are.
      this.pack.finish(this.view.buildings.packAnimal);
      let before = this.figures;
      this.placePosts();
      this.atPosts = this.figures - before;
      before = this.figures;
      if (this.streetShown) this.street.each(time, this.person, this.putResident);
      this.townspeople = this.figures - before;
    }
    this.fadeOthers();

    for (const instancer of this.all) {
      const shown = instancer.count > 0;
      if (shown !== instancer.mesh.isEnabled()) instancer.mesh.setEnabled(shown);
      if (!shown) continue;
      instancer.commit();
      for (let i = 0; i < instancer.extras.length; i++) instancer.commitExtra(i);
    }
  }

  /** The person drawn under a point of the screen: a walker before a townsperson, the nearest first. */
  personAt(clientX: number, clientY: number, project: Projector): PersonHit | null {
    const { places, spot } = this;
    let best: Actor | undefined;
    let bestScore = Infinity;
    for (let i = 0; i < this.figures; i++) {
      const actor = this.drawn[i];
      // Who stands at a post belongs to the building; who fades is gone already.
      if (actor === undefined || actor.seen !== this.frameNumber || (actor.walker < 0 && actor.house < 0)) continue;
      const x = places[i * 4] ?? 0;
      const y = places[i * 4 + 1] ?? 0;
      const z = places[i * 4 + 2] ?? 0;
      project(x, y, z, spot);
      const footX = spot[0];
      const footY = spot[1];
      project(x, y + (places[i * 4 + 3] ?? 0), z, spot);
      const height = footY - spot[1];
      const aside = Math.abs(clientX - footX);
      const reach = Math.max(POINT_REACH, height * 0.22);
      if (aside > reach || clientY > footY + 3 || clientY < spot[1] - Math.max(3, height * 0.2)) continue;
      const score = aside / reach + (actor.walker >= 0 ? 0 : 1);
      if (score < bestScore) {
        bestScore = score;
        best = actor;
      }
    }
    if (best === undefined) {
      const drover = this.pack.droverAt(clientX, clientY, project);
      return drover < 0 ? null : { kind: "walker", id: drover };
    }
    if (best.walker >= 0) return { kind: "walker", id: best.walker };
    return { kind: "resident", house: best.house, index: best.index, child: best.child, doing: STREET_DOINGS[best.doing] ?? "homeward" };
  }

  /**
   * Where a townsperson was drawn, in tile coordinates, into `out`: "seen" outside, "indoors"
   * for a while, "gone" when the house shows no such person any more.
   */
  residentPlace(house: number, index: number, alpha: number, out: { x: number; y: number }): "seen" | "indoors" | "gone" {
    if (!this.street.has(house, index)) return "gone";
    const { sought } = this;
    if (!this.street.find(house, index, this.view.tick - 1 + alpha, sought)) return "indoors";
    out.x = sought.x;
    out.y = sought.y;
    return "seen";
  }

  // ------------------------------------------------------------------ who is drawn

  private placeWalkers(alpha: number, time: number): void {
    const { walkers, grid } = this.view;
    const { road } = grid.layers;
    const { width } = this.field;
    const { laneFrom, laneTo, corner } = this.def;
    const ramps = this.rampWalkers;
    const at = this.drawnAt;
    ramps.count = 0;
    ramps.from = -1;
    ramps.to = -1;
    const { alive, kind, fromTile, toTile, progress, amount } = walkers;
    const { carts } = this;
    carts.begin(this.sudden);
    for (let slot = 0; slot < walkers.slots; slot++) {
      if (alive[slot] !== 1 || this.kinds[kind[slot] ?? 0]?.[0]?.loaded.look.pushes == null) continue;
      const from = fromTile[slot] ?? 0;
      const to = toTile[slot] ?? from;
      carts.note(walkers.idAt(slot), from, to, from === to ? 0 : ((progress[slot] ?? 0) - 1 + alpha) / this.ticksPerTile, amount[slot] ?? 0, time);
    }
    carts.settle(time, this.sudden ? 0 : this.elapsed);
    for (let slot = 0; slot < walkers.slots; slot++) {
      if (alive[slot] !== 1) continue;
      const members = this.kinds[kind[slot] ?? 0];
      if (members === undefined) continue;
      const id = walkers.idAt(slot);
      const pushes = members[0]?.loaded.look.pushes != null;
      const cartAt = pushes ? carts.placeOf(id) : null;
      if (pushes && cartAt === null) continue;
      const from = cartAt?.from ?? fromTile[slot] ?? 0;
      const to = cartAt?.to ?? toTile[slot] ?? from;
      const fromX = from % width;
      const fromY = (from - fromX) / width;
      const toX = to % width;
      const toY = (to - toX) / width;
      const share = cartAt !== null ? cartAt.share : from === to ? 0 : ((progress[slot] ?? 0) - 1 + alpha) / this.ticksPerTile;
      if (from !== to && onRamp(road, this.field, from, to, share)) {
        ramps.count++;
        ramps.from = from;
        ramps.to = to;
      }
      const key = id * 8;
      const first = this.actor(key);
      const led = this.pack.leadsBy(kind[slot] ?? 0);
      // A drover, or the first of a procession: whoever comes behind goes the way they went.
      const filed = this.pack.hasFile(kind[slot] ?? 0);
      if (filed && from === to && this.sudden) this.pack.recall(first.way, from);
      drawWalker(
        first.way, from, fromX + 0.5, fromY + 0.5, toX - fromX, toY - fromY, share, time, this.ticksPerTile, corner, filed ? this.pack.def.lane : laneFrom + (laneTo - laneFrom) * spread(id, 1),
        this.sudden, at,
      );
      if (cartAt?.waits === true) at.moving = false;
      const load = cartAt?.load ?? amount[slot] ?? 0;
      let bearing: Bearing | null = null;
      const cart = load > 0 && pushes ? (this.cartLoads[walkers.goodOf(slot)] ?? null) : null;
      if (cart !== null) bearing = this.set.bearings[cart];
      if (filed) this.pack.lead(id, kind[slot] ?? 0, from, toX - fromX, toY - fromY, first.way, at);
      this.placeKind(members, load > 0, bearing, load, at, key, id, walkers.targetOf(slot), walkers.ownerOf(slot), Number.NaN, filed ? id : null);
      if (led > 0) this.pack.follow(id, first.row, this.sizeOf(first), at);
    }
  }

  /** The people of one walker. `people` is how many the walker stands for; `file` whose way those take who go behind something, or null where there is no way. */
  private placeKind(members: readonly Member[], loaded: boolean, bearing: Bearing | null, people: number, at: Drawn, key: number, id: number, target: number, home: number, fixed: number, file: number | null = null): void {
    // The last of a family is its child: a pair is an adult and a child, a lone walker is alone.
    const company = figuresOfWalker(members.length, people) - 1;
    for (let i = 0; i <= company; i++) {
      const member = members[i === 0 ? 0 : members.length - 1 - company + i];
      if (member === undefined) continue;
      const filed = member.inFile && file !== null;
      if (filed && !this.pack.inFile(file, member.behind * this.adultHeight, at.moving, this.filed)) continue;
      const actor = this.actor(key + i);
      const right = member.right * this.adultHeight;
      const behind = member.behind * this.adultHeight;
      const { dress } = member;
      actor.walker = id;
      actor.target = target;
      actor.home = home;
      actor.cut = dress.cut;
      actor.cloth = dress.cloth;
      actor.accent = dress.accent;
      actor.hat = dress.hat;
      actor.hatTint = hasOwnColour(dress.hat) ? WHITE : dress.accent;
      actor.bearing = i === 0 && bearing !== null ? bearing : loaded ? member.loaded : member.empty;
      actor.x = at.x - at.faceY * right - at.faceX * behind;
      actor.y = at.y + at.faceX * right - at.faceY * behind;
      actor.faceX = at.faceX;
      actor.faceY = at.faceY;
      actor.moving = at.moving;
      if (filed) {
        actor.x = this.filed.x - this.filed.faceY * right;
        actor.y = this.filed.y + this.filed.faceX * right;
        actor.faceX = this.filed.faceX;
        actor.faceY = this.filed.faceY;
        actor.moving = this.filed.going;
      }
      actor.tall = member.tall;
      actor.pace = this.ticksPerTile;
      actor.fixed = fixed;
      this.finish(actor);
    }
  }

  private placePairs(time: number): void {
    const at = this.drawnAt;
    for (let i = this.pairs.length - 1; i >= 0; i--) {
      const pair = this.pairs[i];
      if (pair === undefined) continue;
      const gone = time - pair.left;
      if (gone < -1 || gone > pair.way.ticks) {
        this.pairs.splice(i, 1);
        continue;
      }
      pair.way.at(gone, at);
      at.moving = true;
      this.placeKind(this.pairMembers, true, null, this.pairMembers.length, at, pair.key, -1, pair.to, pair.from, Number.NaN);
    }
  }

  /** Those who stand at their work, as many as there is room for: the vendor at the stall, then the warden on the watch post. */
  private placePosts(): void {
    let room = postsSeen(this.posts.length, this.figures + this.pack.count, this.tuning.townspeopleUntil);
    for (const kind of POSTS_IN_ORDER) room = this.placePostsOf(kind, room);
  }

  /** Those of one kind, at most `room` of them; answers how much room is left. */
  private placePostsOf(kind: Post["kind"], room: number): number {
    for (const post of this.posts) {
      if (room <= 0) return 0;
      if (post.kind !== kind) continue;
      const member = this.set.kinds.get(post.kind)?.[0];
      if (member === undefined) continue;
      // Keys of posts lie between those of walkers and of townspeople.
      const actor = this.actor(-1 - post.building * 512 - 511);
      actor.home = post.building;
      actor.cut = member.dress.cut;
      actor.cloth = member.dress.cloth;
      actor.accent = member.dress.accent;
      actor.hat = member.dress.hat;
      actor.hatTint = member.dress.accent;
      actor.bearing = member.empty;
      actor.x = post.x;
      actor.y = post.y;
      actor.floor = post.floor;
      actor.tallest = post.kind === "warden" ? this.def.watchHeight : Infinity;
      actor.faceX = post.faceX;
      actor.faceY = post.faceY;
      actor.moving = false;
      this.finish(actor);
      room--;
    }
    return room;
  }

  private readonly putResident = (person: StreetPerson): boolean => {
    if (this.figures + this.pack.count >= this.tuning.townspeopleUntil) return false;
    const actor = this.actor(-1 - person.house * 512 - person.index);
    actor.house = person.house;
    actor.index = person.index;
    actor.doing = person.doing;
    actor.home = person.house;
    actor.target = person.house;
    actor.x = person.x;
    actor.y = person.y;
    actor.faceX = person.faceX;
    actor.faceY = person.faceY;
    actor.moving = person.walking;
    if (this.pack.standing.length > 0) this.makeRoom(actor);
    this.dressFolk(actor, person.tier, person.look, person.child, person.old);
    if (!person.child) actor.bearing = this.folkBearing(person);
    else if (TALKING.has(person.doing)) actor.bearing = this.set.childTalk;
    const poled = actor.bearing.look.style === "yoke";
    if (poled) actor.hatTint = this.waterCloth;
    actor.hat = person.child || person.old ? null : person.hat === HAT_REED ? HATS.reedHat : person.hat === HAT_CLOTH || poled ? this.clothOf(actor) : null;
    this.finish(actor);
    return true;
  };

  /**
   * Townspeople go round guests who stand, and do not walk through them: whoever comes near one of the file
   * is drawn farther to the side they are on, the more the nearer they are, and never into a building.
   */
  private makeRoom(actor: Actor): void {
    const { standing } = this.pack;
    const { room } = this.pack.def;
    const { width, height, layers } = this.view.grid;
    let most = 0;
    let sideX = 0;
    let sideY = 0;
    for (let i = 0; i < standing.length; i += 6) {
      const [x, y, faceX, faceY, back, left] = [standing[i] ?? 0, standing[i + 1] ?? 0, standing[i + 2] ?? 0, standing[i + 3] ?? 0, standing[i + 4] ?? 0, standing[i + 5] ?? 0];
      const dx = actor.x - x;
      const dy = actor.y - y;
      const ahead = dx * faceX + dy * faceY;
      const side = dx * -faceY + dy * faceX + left;
      const near = 1 - Math.abs(side) / room;
      // Fades in over as much way before them and behind them.
      const along = Math.min(1, 1 + Math.min(room * 0.5 - ahead, ahead + back) / room);
      if (near <= 0 || along <= 0) continue;
      const push = ROOM_PUSH * room * near * smooth(along);
      if (push <= most) continue;
      most = push;
      sideX = side < 0 ? faceY : -faceY;
      sideY = side < 0 ? -faceX : faceX;
    }
    for (const share of most > 0 ? [1, 0.6, 0.3] : []) {
      const toX = actor.x + sideX * most * share;
      const toY = actor.y + sideY * most * share;
      if (toX < 0 || toY < 0 || toX >= width || toY >= height || (layers.occupant[Math.floor(toY) * width + Math.floor(toX)] ?? -1) >= 0) continue;
      actor.x = toX;
      actor.y = toY;
      return;
    }
  }

  /** How a townsperson ties a headcloth: a woman wears hers as a veil, unless there is a load to be seen on the head or a pole behind it. */
  private clothOf(actor: Actor): Held {
    const { style } = actor.bearing.look;
    return this.womanCuts[actor.cut] === true && style !== "head" && style !== "yoke" ? HATS.veil : HATS.wrap;
  }

  /** Clothes by the tier of the house: a townsperson wears no accent colour. */
  private dressFolk(actor: Actor, tierAsked: number, look: number, child: boolean, old = false): void {
    const tier = Math.max(0, Math.min(this.tierTunics.length - 1, tierAsked));
    const tunics = this.tierTunics[tier] ?? [];
    const cloth = this.tierCloths[tier] ?? WHITE;
    actor.child = child;
    actor.cloth = tunics[Math.floor(look * tunics.length)] ?? WHITE;
    actor.accent = this.sash;
    actor.hatTint = cloth;
    // A second number out of the first, so that cut and colour do not go together.
    const cuts = old ? this.oldCuts : this.folkCuts;
    actor.cut = child ? CHILD_CUT : (cuts[Math.floor(((look * 7.31) % 1) * cuts.length)] ?? 0);
    actor.tall = old ? this.def.townsfolk.old.tall : 1;
    actor.bearing = child ? this.set.childFree : this.set.bearings.none;
    actor.pace = child ? this.tuning.childTicksPerTile : old ? this.tuning.old.ticksPerTile : this.tuning.ticksPerTile;
  }

  private folkBearing(person: StreetPerson): Bearing {
    const { bearings, talk } = this.set;
    const pole = (person.look * 3.77) % 1 < this.def.yokeShare;
    switch (person.carry) {
      case CARRY_JAR_DRY:
        return person.doing === AT_BANK ? bearings.jarDip : pole ? bearings.yokeDry : bearings.jarInArms;
      case CARRY_JAR_FULL:
        return pole ? bearings.yokeFull : bearings.jarOnHead;
      case CARRY_BASKET_EMPTY:
        return bearings.basketInArms;
      case CARRY_BASKET_FOOD:
        return bearings.foodInArms;
      case CARRY_HOE:
        return bearings.hoe;
      case CARRY_HOE_WORK:
        return bearings.hoeWork;
      case CARRY_SHEAF:
        return bearings.sheafInArms;
      case CARRY_SICKLE:
        return bearings.sickle;
      case CARRY_SICKLE_WORK:
        return bearings.sickleWork;
      case CARRY_SHEAF_WORK:
        return bearings.sheafWork;
      case CARRY_STICK:
        return bearings.stick;
      case CARRY_STICK_SIT:
        return bearings.stickSit;
      default:
        return TALKING.has(person.doing) ? talk : bearings.none;
    }
  }

  // ------------------------------------------------------------------ dev scenes

  /** Every role with and without its load, then the errands of the townspeople: for a picture. */
  private placeLineUp(at: { readonly x: number; readonly y: number }): void {
    const step = 1.15 * this.adultHeight + 0.35;
    const kinds = this.kindIds.length;
    const one = (n: number, person: Omit<StagedPerson, "faceX" | "faceY" | "x" | "y">, x: number, row: number): void => {
      this.placeStaged(n, { ...person, x: at.x + 0.5 + x * step, y: at.y + 0.5 + row * step, faceX: 0, faceY: 1 });
    };
    this.kindIds.forEach((kind, i) => {
      one(i, { kind, loaded: true, walking: true, phase: (i * 0.23) % 1 }, i - (kinds - 1) / 2, 0);
      one(kinds + i, { kind, loaded: false, walking: false }, i - (kinds - 1) / 2, 2.4);
    });
    one(2 * kinds, { kind: "townsperson", carry: "cartGrain", walking: true, phase: 0.1 }, (kinds + 1) / 2, 0);
    LINE_UP_CARRIES.forEach((carry, i) => {
      const walking = !["hoeWork", "sickleWork", "sheafWork", "yokeDry"].includes(carry);
      one(2 * kinds + 1 + i, { kind: "townsperson", carry, walking, tier: i % this.tierTunics.length, look: (i * 0.37) % 1, phase: (i * 0.17) % 1 }, (i - LINE_UP_CARRIES.length / 2) * 0.72, 4.2);
    });
    one(2 * kinds + 1 + LINE_UP_CARRIES.length, { kind: "child", walking: true, look: 0.4, phase: 0.2 }, (LINE_UP_CARRIES.length / 2) * 0.72, 4.2);
  }

  private placeStage(stage: FigureStage, time: number): void {
    if ("people" in stage) {
      stage.people.forEach((person, i) => {
        this.placeStaged(i, person);
      });
      return;
    }
    // Rows that walk east and west in turn: every kind in its share, a quarter of them children.
    const perRow = 25;
    const span = perRow * 0.62;
    const travelled = time / this.ticksPerTile;
    for (let i = 0; i < stage.crowd; i++) {
      const row = Math.floor(i / perRow);
      const east = row % 2 === 0;
      const along = (((i % perRow) * 0.62 + (east ? travelled : -travelled)) % span + span) % span;
      const at = { x: stage.x + along, y: stage.y + 0.5 + row * 0.6, faceX: east ? 1 : -1, faceY: 0, walking: true };
      const kind = this.kindIds[i % 16];
      if (kind !== undefined) this.placeStaged(i, { ...at, kind }, 1);
      else if (i % 4 === 3) this.placeStaged(i, { ...at, kind: "child", tier: i % 4, look: (i * 0.37) % 1 });
      else this.placeStaged(i, { ...at, kind: "townsperson", tier: i % 4, look: (i * 0.37) % 1, carry: LINE_UP_CARRIES[i % LINE_UP_CARRIES.length] ?? "none" });
    }
  }

  private placeCaravan(staged: StagedCaravan): void {
    const members = this.set.kinds.get(staged.kind ?? "drover");
    if (members === undefined) return;
    const file = this.pack.rehearse(staged, this.def.corner, this.drawnAt);
    const key = STAGE_KEYS - 8;
    // He is there at once, and while time stands he is in the step he is in: a picture is one moment.
    const waiting = this.actor(key);
    waiting.born = -Infinity;
    if (this.elapsed === 0) waiting.clip = null;
    this.placeKind(members, true, null, members.length, this.drawnAt, key, -1, -1, -1, Number.NaN, STAGED);
    const drover = this.actor(key);
    this.pack.followStaged(staged, file, this.drawnAt, drover.row, this.sizeOf(drover));
  }

  private placeStaged(n: number, person: StagedPerson, people = 3): void {
    const at = this.drawnAt;
    at.x = person.x;
    at.y = person.y;
    at.faceX = person.faceX;
    at.faceY = person.faceY;
    at.moving = person.walking;
    const fixed = person.phase ?? Number.NaN;
    const key = STAGE_KEYS + n * 8;
    const members = this.set.kinds.get(person.kind);
    if (members !== undefined) {
      this.placeKind(members, person.loaded ?? true, null, people, at, key, -1, -1, -1, fixed);
      return;
    }
    const actor = this.actor(key);
    actor.x = at.x;
    actor.y = at.y;
    actor.faceX = at.faceX;
    actor.faceY = at.faceY;
    actor.moving = at.moving;
    actor.fixed = fixed;
    const child = person.kind === "child";
    this.dressFolk(actor, person.tier ?? 1, person.look ?? 0.9, child, person.old);
    if (!child) actor.bearing = this.set.bearings[person.carry ?? "none"];
    if (actor.bearing.look.style === "yoke") actor.hatTint = this.waterCloth;
    actor.hat = child || person.bare === true || person.old === true ? null : this.clothOf(actor);
    this.finish(actor);
  }

  // ------------------------------------------------------------------ one figure

  /** The actor of a person, a new one if they were not there in the last frame. */
  private actor(key: number): Actor {
    let actor = this.actors.get(key);
    if (actor !== undefined && !(actor.gone > -Infinity)) return actor;
    if (actor === undefined) {
      actor = this.spare.pop() ?? {
        key, seen: 0, walker: -1, house: -1, index: 0, doing: 0, child: false, target: -1, home: -1, cut: 0, cloth: WHITE, accent: WHITE, hat: null, hatTint: WHITE, skin: 0,
        bearing: this.set.bearings.none, share: 1, tall: 1, x: 0, y: 0, floor: Number.NaN, faceX: 0, faceY: 1, moving: false, pace: 10, tallest: Infinity, fixed: Number.NaN, way: newWay(),
        lastX: 0, lastY: 0, phase: 0, beat: 0, clip: null, row: 0, fromRow: 0, blendStart: -Infinity, born: 0, gone: -Infinity, doorX: 0, doorY: 0,
      };
      this.actors.set(key, actor);
    }
    actor.key = key;
    actor.walker = -1;
    actor.house = -1;
    actor.child = false;
    actor.target = -1;
    actor.home = -1;
    actor.floor = Number.NaN;
    actor.tallest = Infinity;
    actor.tall = 1;
    actor.fixed = Number.NaN;
    actor.clip = null;
    actor.beat = spread(key, 2);
    actor.phase = actor.beat;
    actor.share = 1 + (spread(key, 3) * 2 - 1) * this.def.sizeSpread;
    actor.skin = this.skins[Math.floor(spread(key, 4) * this.skins.length)] ?? 0;
    actor.blendStart = -Infinity;
    actor.born = this.sudden ? -Infinity : this.now;
    actor.gone = -Infinity;
    actor.lastX = Number.NaN;
    resetWay(actor.way);
    return actor;
  }

  /** Draws an actor whose place and looks are set. */
  private finish(asked: Actor): void {
    const actor = this.leaveBehind(asked);
    actor.seen = this.frameNumber;
    const { now } = this;
    let shown = 1;
    let x = actor.x;
    let y = actor.y;
    const age = (now - actor.born) / this.def.fadeTicks;
    if (age < 1) {
      if (Number.isNaN(actor.lastX)) this.findDoor(actor, x, y, -1);
      // Out of the door: they come from there while they appear.
      const back = 1 - Math.max(0, age);
      if (actor.moving) {
        x += actor.doorX * back;
        y += actor.doorY * back;
      }
      shown = Math.max(0, age);
    }
    this.step(actor, x, y);
    this.draw(actor, x, y, shown);
  }

  /** A townsperson whose place has jumped: the old figure is left to fade where it was, and a new one takes over. */
  private leaveBehind(actor: Actor): Actor {
    const steps = this.elapsed / actor.pace;
    if (actor.house < 0 || this.sudden || Number.isNaN(actor.lastX) || Math.hypot(actor.x - actor.lastX, actor.y - actor.lastY) < PUT_THERE + steps * 1.5) return actor;
    const { key, house, index, doing, child, target, home, cut, cloth, accent, hat, hatTint, bearing, tall, x, y, faceX, faceY, moving, pace } = actor;
    this.actors.delete(key);
    actor.key = LEFT_KEYS + this.leftCount++;
    this.actors.set(actor.key, actor);
    // The one who fades is nobody's any more: it cannot be pointed at, and stands still.
    actor.moving = false;
    actor.gone = this.now;
    actor.doorX = 0;
    actor.doorY = 0;
    actor.x = actor.lastX;
    actor.y = actor.lastY;
    const next = this.actor(key);
    Object.assign(next, { house, index, doing, child, target, home, cut, cloth, accent, hat, hatTint, bearing, tall, x, y, faceX, faceY, moving, pace });
    return next;
  }

  /** Those who were there in the last frame and are not now: they go on for a moment and fade. */
  private fadeOthers(): void {
    const { now, frameNumber } = this;
    for (const actor of this.actors.values()) {
      if (actor.seen === frameNumber) continue;
      if (!(actor.gone > -Infinity)) {
        actor.gone = now;
        this.findDoor(actor, actor.lastX, actor.lastY, 1);
        actor.x = actor.lastX;
        actor.y = actor.lastY;
      }
      const age = (now - actor.gone) / this.def.fadeTicks;
      if (this.sudden || !(age < 1)) {
        this.actors.delete(actor.key);
        this.spare.push(actor);
        continue;
      }
      const go = actor.moving ? age : 0;
      const x = actor.x + actor.doorX * go;
      const y = actor.y + actor.doorY * go;
      if (go > 0 && Math.abs(actor.doorX) + Math.abs(actor.doorY) > 0.01) {
        const length = Math.hypot(actor.doorX, actor.doorY);
        const turn = Math.min(1, age * 2.5);
        const faceX = actor.faceX * (1 - turn) + (actor.doorX / length) * turn;
        const faceY = actor.faceY * (1 - turn) + (actor.doorY / length) * turn;
        const size = Math.hypot(faceX, faceY);
        if (size > 0.05) {
          actor.faceX = faceX / size;
          actor.faceY = faceY / size;
        }
      }
      this.step(actor, x, y);
      this.draw(actor, x, y, 1 - age);
    }
  }

  /** The way to the door of the building somebody goes to or comes from, `doorStep` long; without one, straight on (or from behind). */
  private findDoor(actor: Actor, x: number, y: number, sense: 1 | -1): void {
    const { doorStep } = this.def;
    if (!this.towards(sense > 0 ? actor.target : actor.home, x, y) && !this.towards(sense > 0 ? actor.home : actor.target, x, y)) {
      // A walker of the rules leaves by the edge of the map; a townsperson far from any door fades on the spot.
      const step = actor.house >= 0 ? 0 : doorStep * sense;
      actor.doorX = actor.faceX * step;
      actor.doorY = actor.faceY * step;
      return;
    }
    actor.doorX = this.door[0] * doorStep;
    actor.doorY = this.door[1] * doorStep;
  }

  /** The way from a point to the nearest point of a building, one tile long, into `door`; false when it is far or gone. */
  private towards(building: number, x: number, y: number): boolean {
    if (building < 0) return false;
    const { buildings } = this.view;
    const slot = buildings.slotOf(building);
    if (slot < 0) return false;
    const left = buildings.x[slot] ?? 0;
    const top = buildings.y[slot] ?? 0;
    const dx = Math.max(left + 0.2, Math.min(left + (buildings.w[slot] ?? 1) - 0.2, x)) - x;
    const dy = Math.max(top + 0.2, Math.min(top + (buildings.h[slot] ?? 1) - 0.2, y)) - y;
    const length = Math.hypot(dx, dy);
    if (length > DOOR_REACH || length < 0.01) return false;
    this.door[0] = dx / length;
    this.door[1] = dy / length;
    return true;
  }

  private sizeOf(actor: Actor): number {
    return Math.min(actor.tallest, this.adultHeight * actor.share * actor.tall * (actor.bearing.build === "child" ? this.def.childShare : 1));
  }

  /** Chooses the clip and turns it by the way covered since the last frame. */
  private step(actor: Actor, x: number, y: number): void {
    const { bearing } = actor;
    const nominal = this.adultHeight * (bearing.build === "child" ? this.def.childShare : 1);
    const clip = !actor.moving ? bearing.stand : TICKS_PER_SECOND / actor.pace / nominal > bearing.calmPace ? bearing.hurried : bearing.calm;
    if (clip !== actor.clip) {
      if (actor.clip !== null && !this.sudden) {
        actor.fromRow = actor.row;
        actor.blendStart = this.now;
      } else actor.blendStart = -Infinity;
      // From a stand the walk begins with both feet near the ground.
      if (actor.clip !== null && actor.clip.stride === 0 && clip.stride > 0) actor.phase = actor.beat < 0.5 ? 0.02 : 0.52;
      actor.clip = clip;
    }
    if (!Number.isNaN(actor.fixed)) actor.phase = actor.fixed;
    else if (clip.stride > 0) {
      const way = Math.hypot(x - actor.lastX, y - actor.lastY);
      if (way < JUMP) actor.phase += way / (clip.stride * this.sizeOf(actor));
    } else actor.phase = this.now / Math.max(1, clip.ticks) + actor.beat;
    actor.phase -= Math.floor(actor.phase);
    actor.lastX = x;
    actor.lastY = y;
  }

  private draw(actor: Actor, x: number, y: number, shown: number): void {
    const n = this.figures;
    const { clip } = actor;
    if (n >= this.stageLimit() || clip === null) return;
    const bodies = this.bodies[actor.cut];
    if (bodies === undefined) return;
    this.figures = n + 1;
    const size = this.sizeOf(actor);
    const { field, frame } = this;
    const { road, occupant } = this.view.grid.layers;
    const ground = Number.isNaN(actor.floor) ? surfaceHeight(road, occupant, field, x, y) : actor.floor;
    // Tile y grows to the south, world z to the north.
    const z = field.height - y;
    const dirX = actor.faceX;
    const dirZ = -actor.faceY;
    writeFigureMatrix(frame, 0, x, ground, z, dirX, dirZ, size);

    // The two rows to show and the share of the second: two frames of one clip, or two clips.
    const at = actor.phase * clip.frames;
    const low = Math.min(clip.frames - 1, Math.floor(at));
    let rowA = clip.firstRow + low;
    let rowB = clip.firstRow + ((low + 1) % clip.frames);
    let share = at - low;
    const nearest = share > 0.5 ? rowB : rowA;
    const blend = (this.now - actor.blendStart) / this.def.blendTicks;
    if (blend < 1) {
      rowA = actor.fromRow;
      rowB = nearest;
      share = smooth(Math.max(0, blend));
      actor.row = share > 0.5 ? rowB : rowA;
    } else actor.row = nearest;

    const b = bodies.count;
    bodies.ensureCapacity(b + 1);
    bodies.matrices.set(frame, b * 16);
    write4(bodies.extras[0], b, rowA, rowB, share, shown);
    write4(bodies.extras[1], b, actor.cloth[0], actor.cloth[1], actor.cloth[2], actor.skin);
    write4(bodies.extras[2], b, actor.accent[0], actor.accent[1], actor.accent[2], 1);
    bodies.count = b + 1;

    this.castShadow(x, ground, z, 0, 1, size * SHADOW_RADIUS * shown, size * SHADOW_RADIUS * shown);

    if (n * 4 >= this.places.length) {
      const grown = new Float32Array(this.places.length * 2);
      grown.set(this.places);
      this.places = grown;
    }
    write4(this.places, n, x, ground, z, size);
    this.drawn[n] = actor;

    if (actor.hat !== null) this.putHeld(actor.hat, rowA, rowB, share, actor.hatTint, shown);
    const { look } = actor.bearing;
    const things = actor.moving ? look.walking : look.standing;
    for (let i = 0; i < things.length; i++) {
      const thing = things[i];
      if (thing !== undefined) this.putHeld(thing, rowA, rowB, share, WHITE, shown);
    }
    if (look.pushes !== null) this.putCart(look.pushes, x, y, actor.faceX, actor.faceY, size, shown);
  }

  /** A dark spot on the ground, `across` and `along` (dirX, dirZ) in tiles. */
  private castShadow(x: number, ground: number, z: number, dirX: number, dirZ: number, across: number, along: number): void {
    const { shadows } = this;
    const d = shadows.count;
    shadows.ensureCapacity(d + 1);
    writeFigureMatrix(shadows.matrices, d, x, ground + SHADOW_LIFT, z, dirX, dirZ, across);
    const m = shadows.matrices;
    m[d * 16 + 8] = dirX * along;
    m[d * 16 + 10] = dirZ * along;
    shadows.count = d + 1;
  }

  private stageLimit(): number {
    return this.stage !== null ? Infinity : this.tuning.figuresMax;
  }

  /** One carried thing of the figure whose frame was written last. */
  private putHeld(thing: Held, rowA: number, rowB: number, share: number, tint: Rgb, shown: number): void {
    const instancer = this.props[thing.prop];
    const n = instancer.count;
    instancer.ensureCapacity(n + 1);
    const { held, heldB } = this;
    heldMatrix(this.set.table, thing, rowA, held);
    if (share > 0) {
      heldMatrix(this.set.table, thing, rowB, heldB);
      for (let i = 0; i < 16; i++) held[i] = (held[i] ?? 0) * (1 - share) + (heldB[i] ?? 0) * share;
    }
    multiply(held, 0, this.frame, 0, instancer.matrices, n * 16);
    write4(instancer.extras[0], n, tint[0], tint[1], tint[2], shown);
    instancer.count = n + 1;
  }

  /** The cart stands on the ground ahead of the carter and tilts with it. */
  private putCart(name: PropName, x: number, y: number, faceX: number, faceY: number, size: number, shown: number): void {
    const instancer = this.props[name];
    const n = instancer.count;
    instancer.ensureCapacity(n + 1);
    const { road, occupant } = this.view.grid.layers;
    const half = 0.45 * size;
    const cx = x + faceX * CART_AHEAD * size;
    const cy = y + faceY * CART_AHEAD * size;
    const front = surfaceHeight(road, occupant, this.field, cx + faceX * half, cy + faceY * half);
    const back = surfaceHeight(road, occupant, this.field, cx - faceX * half, cy - faceY * half);
    const m = instancer.matrices;
    writeFigureMatrix(m, n, cx, (front + back) / 2, this.field.height - cy, faceX, -faceY, size);
    // Forward leans up or down; up leans with it. The slope is gentle enough to leave lengths alone.
    const slope = (front - back) / (2 * half);
    const o = n * 16;
    m[o + 9] = slope * size;
    m[o + 4] = -slope * faceX * size;
    m[o + 6] = slope * faceY * size;
    write4(instancer.extras[0], n, 1, 1, 1, shown);
    instancer.count = n + 1;
  }
}

const TALKING = new Set<number>([STREET_DOINGS.indexOf("talk"), STREET_DOINGS.indexOf("visit"), STREET_DOINGS.indexOf("fire")]);
const AT_BANK = STREET_DOINGS.indexOf("bank");
const CHILD_CUT = FIGURE_CUTS.indexOf("child");
/** Keys of staged people: above every walker's. */
const STAGE_KEYS = 2 ** 40;
/** Keys of pairs who move, above those who fade, and how many of them are on their way at most. */
const PAIR_KEYS = 2 ** 42;
const PAIRS_MAX = 8;
/** What townspeople have with them, for the line-up and the crowd. */
export const LINE_UP_CARRIES: readonly FigureCarry[] = ["none", "yokeDry", "yokeFull", "jarInArms", "jarOnHead", "basketInArms", "foodInArms", "hoe", "hoeWork", "sickle", "sickleWork", "sheafInArms", "sheafWork"];

function write4(out: Float32Array | undefined, n: number, a: number, b: number, c: number, d: number): void {
  if (out === undefined) return;
  out[n * 4] = a;
  out[n * 4 + 1] = b;
  out[n * 4 + 2] = c;
  out[n * 4 + 3] = d;
}

/** Turns +z to (dirX, dirZ), scales and moves. Row-vector layout, as the engine stores it. */
function writeFigureMatrix(m: Float32Array, n: number, x: number, y: number, z: number, dirX: number, dirZ: number, size: number): void {
  const o = n * 16;
  m[o] = dirZ * size;
  m[o + 1] = 0;
  m[o + 2] = -dirX * size;
  m[o + 3] = 0;
  m[o + 4] = 0;
  m[o + 5] = size;
  m[o + 6] = 0;
  m[o + 7] = 0;
  m[o + 8] = dirX * size;
  m[o + 9] = 0;
  m[o + 10] = dirZ * size;
  m[o + 11] = 0;
  m[o + 12] = x;
  m[o + 13] = y;
  m[o + 14] = z;
  m[o + 15] = 1;
}
