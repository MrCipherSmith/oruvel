// Everybody on the map (M1-28; REN-M4, REN-M7, REN-M9, REN-X7): the walkers of the simulation
// and the townspeople of `streetLife.ts`, drawn with thin instances. One draw call for all
// bodies, one for all contact shadows, and one per kind of headwear or carried thing in use.
//
// - A walker's place is read from (fromTile, toTile, progress) and the frame's interpolation
//   factor: at `alpha` the frame shows the state between the previous tick and the current one,
//   so a walker is drawn (progress - 1 + alpha) ticks into its move.
// - The frame of a pose is worked out here from the simulation's time, not from a clock, so
//   feet move with the ground they cover, at every speed, and stand still in a pause.
// - A figure's size depends on the scale of the view (`figureHeights` of street-life.json): far
//   away people are drawn larger than life, or they would be a few pixels.
// - Figures are counted against `figuresMax`, the walkers of the rules first. Props do not count.
//
// All buffers are kept and grown by doubling: a frame allocates nothing.

import { VertexBuffer } from "@babylonjs/core/Buffers/buffer.js";
import { Material } from "@babylonjs/core/Materials/material.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { STYLE } from "@rc/asset-kit";
import type { ContentDb, StreetLifeDef } from "@rc/content";
import type { SimView } from "@rc/sim-core";

import { buildSoup } from "../spike/primitives.js";
import { ThinInstancer } from "../spike/thinInstancer.js";
import { createBakedFigure, type BakedFigure } from "../spike/walkers.js";
import { clipOf, gameFigure, POSE_FRAMES, WALK_BOB, type Pose } from "./figure.js";
import type { GroundField } from "./groundMath.js";
import { createSourceMesh, type SourceGeometry } from "./instanceSet.js";
import type { GameKit } from "./kit.js";
import { slotColor, slotHex, type Rgb } from "./look.js";
import { onRamp, surfaceHeight } from "./roadShape.js";
import {
  CARTER_WITH_GRAIN, CHILD_SHARE, errandLook, PEOPLE_PROPS, PLAIN_ROLE, PROP_NAMES, ROLE_LOOKS, SHEAF_GOODS, SLEDGE_BEHIND, TIER_CLOTHS, TIER_TUNICS,
  type CarriedProp, type PersonLook, type PropName, type RoleLook,
} from "./roles.js";
import { emptyPerson, HAT_CLOTH, HAT_REED, STREET_DOINGS, StreetLife, type StreetDoing, type StreetPerson } from "./streetLife.js";
import { streetPlaces, streetWorldOf } from "./streetWorld.js";

/** The exact attribute name the engine's VAT shader reads for thin instances. */
const VAT_SETTINGS_KIND = "bakedVertexAnimationSettingsInstanced";
const BODY_VAT = 0;
const BODY_COLOR = 1;
const WHITE: Rgb = [1, 1, 1];
/** A walker turns into a new direction over this share of a tile. */
const TURN_SHARE = 0.3;
const SHADOW_SIDES = 14;
/** The shadow's radius in figure heights, its darkest alpha, and its lift above the floor in units. */
const SHADOW_RADIUS = 0.36;
const SHADOW_ALPHA = 0.42;
const SHADOW_LIFT = 0.012;
/** A pointer this near to a figure points at it, in CSS pixels, however small the figure is. */
const POINT_REACH = 7;

/** Whom the pointer is on. */
export type PersonHit =
  | { readonly kind: "walker"; readonly id: number }
  | { readonly kind: "resident"; readonly house: number; readonly index: number; readonly child: boolean; readonly doing: StreetDoing };

/** Projects a world point to client pixels, into `out` as x, y. */
export type Projector = (x: number, y: number, z: number, out: [number, number]) => void;

interface PropMesh {
  readonly instancer: ThinInstancer;
  shown: boolean;
}

/** The colours a look needs, looked up once. */
interface Dressed {
  readonly look: PersonLook;
  readonly tunic: Rgb;
  readonly cloth: Rgb;
}

const dress = (look: PersonLook): Dressed => ({ look, tunic: slotColor(look.tunic), cloth: slotColor(look.cloth) });

interface DressedRole {
  readonly loaded: Dressed;
  readonly empty: Dressed;
  readonly with: readonly { readonly dressed: Dressed; readonly right: number; readonly behind: number }[];
}

const dressRole = (role: RoleLook): DressedRole => ({
  loaded: dress(role.loaded),
  empty: dress(role.empty),
  with: (role.with ?? []).map((other) => ({ dressed: dress(other.look), right: other.right, behind: other.behind })),
});

/** Kit models face the south (-z), the figure faces +z: half a turn. */
function turnedAbout(source: SourceGeometry): SourceGeometry {
  const flip = (values: Float32Array): Float32Array => {
    const out = new Float32Array(values);
    for (let i = 0; i < out.length; i += 3) {
      out[i] = -(out[i] ?? 0);
      out[i + 2] = -(out[i + 2] ?? 0);
    }
    return out;
  };
  return { ...source, positions: flip(source.positions), normals: flip(source.normals) };
}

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

export class PeopleLayer {
  readonly figure: BakedFigure;
  readonly street: StreetLife;
  private readonly bodies: ThinInstancer;
  private readonly shadows: ThinInstancer;
  private readonly props = {} as Record<PropName, PropMesh>;
  private readonly field: GroundField;
  private readonly view: SimView;
  private readonly tuning: StreetLifeDef;
  private readonly ticksPerTile: number;
  private readonly roles: readonly DressedRole[];
  private readonly grain: Dressed;
  private readonly grainGoods: readonly boolean[];
  private readonly tierTunics: readonly (readonly Rgb[])[] = TIER_TUNICS.map((slots) => slots.map(slotColor));
  private readonly tierCloths: readonly Rgb[] = TIER_CLOTHS.map(slotColor);
  private readonly person: StreetPerson = emptyPerson();
  private readonly sought: StreetPerson = emptyPerson();
  /** Walkers on a ramp in the last frame, and the tile one of them came from and goes to. */
  readonly rampWalkers = { count: 0, from: -1, to: -1 };
  /** The walkers of the rules, the townspeople, and all figures drawn in the last frame. */
  walkerCount = 0;
  townspeople = 0;
  /** Height of a standing adult in units in the last frame. */
  adultHeight = 0;
  /** Off: no townspeople (to measure what they cost). */
  streetShown = true;
  /** Dev page: a row of every role at this tile. */
  lineUp: { readonly x: number; readonly y: number } | null = null;
  // Facing per simulation slot: the direction of the last move and of the one before it.
  private faceX = new Float32Array(64);
  private faceY = new Float32Array(64);
  private oldX = new Float32Array(64);
  private oldY = new Float32Array(64);
  // Who each drawn figure is, for pointing.
  private whoWalker = new Int32Array(64);
  private whoHouse = new Int32Array(64);
  private whoIndex = new Int32Array(64);
  private whoDoing = new Uint8Array(64);
  private whoChild = new Uint8Array(64);
  private readonly spot: [number, number] = [0, 0];
  private colorsChanged = false;
  // The figure being placed.
  private worldX = 0;
  private worldY = 0;
  private worldZ = 0;
  private dirX = 0;
  private dirZ = 1;
  private size = 1;

  constructor(scene: Scene, bodyMaterial: Material, propMaterial: Material, kit: GameKit, field: GroundField, view: SimView, content: ContentDb, tuning: StreetLifeDef) {
    this.field = field;
    this.view = view;
    this.tuning = tuning;
    this.ticksPerTile = Math.max(1, content.walkers.ticksPerTile);
    this.figure = createBakedFigure(scene, gameFigure(), bodyMaterial);
    this.bodies = new ThinInstancer(this.figure.mesh, 64, [
      { kind: VAT_SETTINGS_KIND, stride: 4 },
      { kind: VertexBuffer.ColorKind, stride: 4 },
    ]);
    this.figure.mesh.setEnabled(false);

    const contact = new StandardMaterial("contact", scene);
    contact.disableLighting = true;
    contact.emissiveColor = new Color3(...slotColor("soil_wet")).scale(0.45);
    contact.backFaceCulling = false;
    contact.disableDepthWrite = true;
    contact.zOffset = -1;
    const disc = createSourceMesh(scene, "people:shadow", shadowDisc(), contact);
    disc.hasVertexAlpha = true;
    disc.alwaysSelectAsActiveMesh = true;
    disc.setEnabled(false);
    this.shadows = new ThinInstancer(disc, 64);

    for (const name of PROP_NAMES) {
      const source: SourceGeometry =
        kit.models.get(PEOPLE_PROPS[name]) ?? buildSoup([{ shape: "box", center: [0, 0.05, 0], size: [0.1, 0.1, 0.1], color: slotHex("blossom_pink") }], true);
      const mesh = createSourceMesh(scene, `people:${name}`, turnedAbout(source), propMaterial);
      mesh.alwaysSelectAsActiveMesh = true;
      mesh.setEnabled(false);
      // Only the headcloth takes the wearer's colour; the others keep the palette's.
      const extras = name === "headcloth" ? [{ kind: VertexBuffer.ColorKind, stride: 4 }] : [];
      this.props[name] = { instancer: new ThinInstancer(mesh, 16, extras), shown: false };
    }

    this.roles = content.walkers.kinds.map((kind) => dressRole(ROLE_LOOKS[kind.id] ?? PLAIN_ROLE));
    this.grain = dress(CARTER_WITH_GRAIN);
    this.grainGoods = content.goods.map((good) => SHEAF_GOODS.includes(good.id));

    const { calendar } = content;
    const months: { sow: number[]; cut: number[] } = { sow: [], cut: [] };
    for (const { plot } of content.buildings) {
      if (plot === null) continue;
      const sow = calendar.seasons[plot.growSeason]?.firstMonth ?? 0;
      if (!months.sow.includes(sow)) months.sow.push(sow);
      if (!months.cut.includes(plot.harvestMonth)) months.cut.push(plot.harvestMonth);
    }
    this.street = new StreetLife(streetWorldOf(view, content), streetPlaces(content), tuning, {
      ticksPerMonth: Math.max(1, calendar.ticksPerDay * calendar.daysPerMonth),
      monthsPerYear: Math.max(1, calendar.months.length),
      sowMonths: months.sow,
      cutMonths: months.cut,
    });
  }

  /** All figures drawn in the last frame. */
  get figures(): number {
    return this.bodies.count;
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

  /** Writes everybody's place for this frame. No allocation unless a buffer has to grow. */
  update(alpha: number, pixelsPerTile: number): void {
    this.adultHeight = this.heightAt(pixelsPerTile);
    this.bodies.count = 0;
    this.shadows.count = 0;
    for (const name of PROP_NAMES) this.props[name].instancer.count = 0;
    this.colorsChanged = false;
    const time = this.view.tick - 1 + alpha;

    if (this.lineUp === null) this.placeWalkers(alpha, time);
    else this.placeLineUp(this.lineUp, time);
    this.walkerCount = this.lineUp === null ? this.view.walkers.count : 0;
    const before = this.bodies.count;
    if (this.streetShown && this.lineUp === null) this.street.each(time, this.person, this.putResident);
    this.townspeople = this.bodies.count - before;

    const any = this.bodies.count > 0;
    if (any && !this.figure.mesh.isEnabled()) useInstanceColors(this.figure.mesh);
    this.figure.mesh.setEnabled(any);
    this.shadows.mesh.setEnabled(any);
    if (any) {
      this.bodies.commit();
      this.bodies.commitExtra(BODY_VAT);
      if (this.colorsChanged) this.bodies.commitExtra(BODY_COLOR);
      this.shadows.commit();
    }
    for (const name of PROP_NAMES) {
      const prop = this.props[name];
      const shown = prop.instancer.count > 0;
      if (shown !== prop.shown) {
        prop.shown = shown;
        if (shown && name === "headcloth") useInstanceColors(prop.instancer.mesh);
        prop.instancer.mesh.setEnabled(shown);
      }
      if (!shown) continue;
      prop.instancer.commit();
      if (name === "headcloth") prop.instancer.commitExtra(0);
    }
  }

  /** The person drawn under a point of the screen: a walker before a townsperson, the nearest first. */
  personAt(clientX: number, clientY: number, project: Projector): PersonHit | null {
    const { matrices, count } = this.bodies;
    const { spot } = this;
    let best = -1;
    let bestScore = Infinity;
    for (let i = 0; i < count; i++) {
      const o = i * 16;
      const x = matrices[o + 12] ?? 0;
      const y = matrices[o + 13] ?? 0;
      const z = matrices[o + 14] ?? 0;
      const size = matrices[o + 5] ?? 0;
      project(x, y, z, spot);
      const footX = spot[0];
      const footY = spot[1];
      project(x, y + size, z, spot);
      const height = footY - spot[1];
      const aside = Math.abs(clientX - footX);
      const reach = Math.max(POINT_REACH, height * 0.22);
      if (aside > reach || clientY > footY + 3 || clientY < spot[1] - Math.max(3, height * 0.2)) continue;
      const score = aside / reach + ((this.whoWalker[i] ?? -1) >= 0 ? 0 : 1);
      if (score < bestScore) {
        bestScore = score;
        best = i;
      }
    }
    if (best < 0) return null;
    const walker = this.whoWalker[best] ?? -1;
    if (walker >= 0) return { kind: "walker", id: walker };
    const house = this.whoHouse[best] ?? -1;
    return house < 0 ? null : { kind: "resident", house, index: this.whoIndex[best] ?? 0, child: this.whoChild[best] === 1, doing: STREET_DOINGS[this.whoDoing[best] ?? 0] ?? "homeward" };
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
    const ramps = this.rampWalkers;
    ramps.count = 0;
    ramps.from = -1;
    ramps.to = -1;
    this.growFacing(walkers.slots);
    const { alive, kind, fromTile, toTile, progress, amount } = walkers;
    for (let slot = 0; slot < walkers.slots; slot++) {
      if (alive[slot] !== 1) continue;
      const from = fromTile[slot] ?? 0;
      const to = toTile[slot] ?? from;
      const fromX = from % width;
      const fromY = (from - fromX) / width;
      const toX = to % width;
      const toY = (to - toX) / width;
      const moving = from !== to;
      const share = moving ? ((progress[slot] ?? 0) - 1 + alpha) / this.ticksPerTile : 0;
      if (moving) {
        const length = Math.hypot(toX - fromX, toY - fromY) || 1;
        const nextX = (toX - fromX) / length;
        const nextY = (toY - fromY) / length;
        if (nextX !== this.faceX[slot] || nextY !== this.faceY[slot]) {
          this.oldX[slot] = this.faceX[slot] ?? 0;
          this.oldY[slot] = this.faceY[slot] ?? 0;
          this.faceX[slot] = nextX;
          this.faceY[slot] = nextY;
        } else if (share > TURN_SHARE) {
          this.oldX[slot] = nextX;
          this.oldY[slot] = nextY;
        }
        if (onRamp(road, this.field, from, to, share)) {
          ramps.count++;
          ramps.from = from;
          ramps.to = to;
        }
      }
      let faceX = this.faceX[slot] ?? 0;
      let faceY = this.faceY[slot] ?? 0;
      if (faceX === 0 && faceY === 0) faceY = 1;
      if (moving && share < TURN_SHARE) {
        const turn = Math.max(0, share) / TURN_SHARE;
        const blendX = (this.oldX[slot] ?? 0) * (1 - turn) + faceX * turn;
        const blendY = (this.oldY[slot] ?? 0) * (1 - turn) + faceY * turn;
        const length = Math.hypot(blendX, blendY);
        if (length > 0.05) {
          faceX = blendX / length;
          faceY = blendY / length;
        }
      }
      const role = this.roles[kind[slot] ?? 0];
      if (role === undefined) continue;
      const load = amount[slot] ?? 0;
      let dressed = load > 0 ? role.loaded : role.empty;
      if (load > 0 && dressed.look.pulls !== null && this.grainGoods[walkers.goodOf(slot)] === true) dressed = this.grain;
      const x = fromX + 0.5 + (toX - fromX) * share;
      const y = fromY + 0.5 + (toY - fromY) * share;
      // Not all in step.
      const own = time + slot * 3.7;
      this.placeRole(role, dressed, x, y, faceX, faceY, moving, own, Math.max(1, load), walkers.idAt(slot));
    }
  }

  private placeRole(role: DressedRole, dressed: Dressed, x: number, y: number, faceX: number, faceY: number, moving: boolean, time: number, people: number, id: number): void {
    const size = this.adultHeight;
    if (!this.putPerson(dressed, x, y, faceX, faceY, size, moving, time, dressed.look.pose, dressed.look.carries, id, -1)) return;
    if (dressed.look.pulls !== null) this.putSledge(dressed.look.pulls, x, y, faceX, faceY, size);
    // The last of a family is its child: a pair is an adult and a child, a lone walker is alone.
    const company = Math.min(role.with.length, people - 1);
    for (let i = 0; i < company; i++) {
      const other = role.with[i + (role.with.length - company)];
      if (other === undefined) continue;
      const right = other.right * size;
      const behind = other.behind * size;
      const look = other.dressed.look;
      const height = look.child === true ? size * CHILD_SHARE : size;
      this.putPerson(other.dressed, x - faceY * right - faceX * behind, y + faceX * right - faceY * behind, faceX, faceY, height, moving, time + 4 * (i + 1), look.pose, look.carries, id, -1);
    }
  }

  private readonly putResident = (person: StreetPerson): boolean => {
    const tier = Math.max(0, Math.min(this.tierTunics.length - 1, person.tier));
    const tunics = this.tierTunics[tier] ?? [];
    const tunic = tunics[Math.floor(person.look * tunics.length)] ?? WHITE;
    const errand = errandLook(person.carry, person.doing);
    const size = person.child ? this.adultHeight * CHILD_SHARE : this.adultHeight;
    if (!this.putBody(person.x, person.y, person.faceX, person.faceY, size, person.walking, person.child ? person.time * 1.4 : person.time, person.walking ? errand.walking : errand.standing, tunic, -1, person.house)) return false;
    this.whoIndex[this.bodies.count - 1] = person.index;
    this.whoDoing[this.bodies.count - 1] = person.doing;
    this.whoChild[this.bodies.count - 1] = person.child ? 1 : 0;
    if (person.hat === HAT_CLOTH) this.putProp("headcloth", 0, 0.9, 0, this.tierCloths[tier] ?? WHITE);
    else if (person.hat === HAT_REED) this.putProp("reedHat", 0, 0.93, 0, WHITE);
    this.putCarried(errand.carries, person.time, person.walking);
    return true;
  };

  private putPerson(dressed: Dressed, x: number, y: number, faceX: number, faceY: number, size: number, moving: boolean, time: number, pose: Pose, carries: readonly CarriedProp[], walker: number, house: number): boolean {
    if (!this.putBody(x, y, faceX, faceY, size, moving, time, pose, dressed.tunic, walker, house)) return false;
    if (dressed.look.hat === "headcloth") this.putProp("headcloth", 0, 0.9, 0, dressed.cloth);
    else if (dressed.look.hat === "reedHat") this.putProp("reedHat", 0, 0.93, 0, WHITE);
    this.putCarried(carries, time, moving);
    return true;
  }

  /** Every role with and without its load, then the errands of the townspeople: for a picture. */
  private placeLineUp(at: { readonly x: number; readonly y: number }, time: number): void {
    const kinds = this.roles.length;
    const step = 1.15 * this.adultHeight + 0.35;
    this.roles.forEach((role, i) => {
      const x = at.x + 0.5 + (i - (kinds - 1) / 2) * step;
      this.placeRole(role, role.loaded, x, at.y + 0.5, 0, 1, true, time + i * 5, 3, -1);
      this.placeRole(role, role.empty, x, at.y + 0.5 + 2.4 * step, 0, 1, false, time + i * 5, 3, -1);
    });
    this.placeRole(this.roles[0] ?? dressRole(PLAIN_ROLE), this.grain, at.x + 0.5 + ((kinds + 1) / 2) * step, at.y + 0.5, 0, 1, true, time, 1, -1);
    const { person } = this;
    for (let i = 0; i < 12; i++) {
      person.house = -1;
      person.x = at.x + 0.5 + (i - 5.5) * step * 0.72;
      person.y = at.y + 0.5 + 4.2 * step;
      person.faceX = 0;
      person.faceY = 1;
      person.tier = i % this.tierTunics.length;
      person.look = (i * 0.37) % 1;
      person.child = i === 11;
      person.carry = i % 8;
      person.doing = i === 8 ? STREET_DOINGS.indexOf("talk") : 0;
      person.walking = person.carry !== 6 && i !== 8;
      person.hat = person.carry >= 5 ? HAT_REED : i % 2;
      person.time = time + i * 3;
      this.putResident(person);
    }
  }

  // ------------------------------------------------------------------ writing instances

  /** A body and its shadow; false when no more figures may be drawn. */
  private putBody(x: number, y: number, faceX: number, faceY: number, size: number, moving: boolean, time: number, pose: Pose, tunic: Rgb, walker: number, house: number): boolean {
    const { bodies, shadows, field } = this;
    const n = bodies.count;
    if (n >= this.tuning.figuresMax) return false;
    if (bodies.ensureCapacity(n + 1)) this.colorsChanged = true;
    shadows.ensureCapacity(n + 1);
    if (n >= this.whoWalker.length) this.growWho();
    this.whoWalker[n] = walker;
    this.whoHouse[n] = house;
    const { road, occupant } = this.view.grid.layers;
    const ground = surfaceHeight(road, occupant, field, x, y);
    // Tile y grows to the south, world z to the north.
    this.worldX = x;
    this.worldY = ground;
    this.worldZ = field.height - y;
    this.dirX = faceX;
    this.dirZ = -faceY;
    this.size = size;
    writeFigureMatrix(bodies.matrices, n, this.worldX, this.worldY, this.worldZ, this.dirX, this.dirZ, size);
    writeFigureMatrix(shadows.matrices, n, this.worldX, ground + SHADOW_LIFT, this.worldZ, 0, 1, size * SHADOW_RADIUS);
    bodies.count = n + 1;
    shadows.count = n + 1;

    const clip = this.figure.clips[clipOf(pose, moving)];
    const settings = bodies.extras[BODY_VAT];
    if (settings !== undefined && clip !== undefined) {
      // Speed 0 and the frame as an offset: the shader then shows exactly this frame.
      const s = n * 4;
      settings[s] = clip.firstRow;
      settings[s + 1] = clip.lastRow;
      settings[s + 2] = Math.min(POSE_FRAMES - 1, Math.floor(this.cycle(time, moving) * POSE_FRAMES)) + 0.25;
      settings[s + 3] = 0;
    }
    const colors = bodies.extras[BODY_COLOR];
    if (colors !== undefined) {
      const c = n * 4;
      if (colors[c] !== Math.fround(tunic[0]) || colors[c + 1] !== Math.fround(tunic[1]) || colors[c + 2] !== Math.fround(tunic[2])) {
        colors[c] = tunic[0];
        colors[c + 1] = tunic[1];
        colors[c + 2] = tunic[2];
        colors[c + 3] = 1;
        this.colorsChanged = true;
      }
    }
    return true;
  }

  /** How far through its loop a pose is, 0 up to 1. A standing pose takes about two seconds. */
  private cycle(time: number, moving: boolean): number {
    const turns = moving ? (time / this.ticksPerTile) * (this.tuning.stepsPerTile / 100) : time / 22;
    return turns - Math.floor(turns);
  }

  private putCarried(carries: readonly CarriedProp[], time: number, moving: boolean): void {
    for (let i = 0; i < carries.length; i++) {
      const carried = carries[i];
      if (carried === undefined) continue;
      // What stands on the ground stays there; the rest rises and falls with the hips.
      let lift = 0;
      if (carried.prop === "hoeWork") lift = 0.22 * Math.max(0, -Math.sin(this.cycle(time, moving) * 2 * Math.PI));
      else if (moving) lift = WALK_BOB * Math.sin(this.cycle(time, moving) * 4 * Math.PI) + (carried.prop === "staff" ? 0.04 * Math.max(0, Math.sin(this.cycle(time, moving) * 2 * Math.PI)) : 0);
      this.putProp(carried.prop, carried.at[0], carried.at[1] + lift, carried.at[2], WHITE);
    }
  }

  /** A prop beside the figure placed last; the place is in figure heights in its frame. */
  private putProp(name: PropName, right: number, up: number, forward: number, tint: Rgb): void {
    const { instancer } = this.props[name];
    const n = instancer.count;
    instancer.ensureCapacity(n + 1);
    const { dirX, dirZ, size } = this;
    writeFigureMatrix(
      instancer.matrices, n,
      this.worldX + (dirZ * right + dirX * forward) * size, this.worldY + up * size, this.worldZ + (-dirX * right + dirZ * forward) * size,
      dirX, dirZ, size / STYLE.walkerHeight,
    );
    const colors = instancer.extras[0];
    if (colors !== undefined) {
      const c = n * 4;
      colors[c] = tint[0];
      colors[c + 1] = tint[1];
      colors[c + 2] = tint[2];
      colors[c + 3] = 1;
    }
    instancer.count = n + 1;
  }

  /** The sledge lies on the ground behind the carter and tilts with it. */
  private putSledge(name: PropName, x: number, y: number, faceX: number, faceY: number, size: number): void {
    const { instancer } = this.props[name];
    const n = instancer.count;
    instancer.ensureCapacity(n + 1);
    const { road, occupant } = this.view.grid.layers;
    const half = 0.45 * size;
    const cx = x - faceX * SLEDGE_BEHIND * size;
    const cy = y - faceY * SLEDGE_BEHIND * size;
    const front = surfaceHeight(road, occupant, this.field, cx + faceX * half, cy + faceY * half);
    const back = surfaceHeight(road, occupant, this.field, cx - faceX * half, cy - faceY * half);
    const m = instancer.matrices;
    writeFigureMatrix(m, n, cx, (front + back) / 2, this.field.height - cy, this.dirX, this.dirZ, size / STYLE.walkerHeight);
    // Forward leans up or down; up leans with it. The slope is gentle enough to leave lengths alone.
    const slope = (front - back) / (2 * half);
    const scale = size / STYLE.walkerHeight;
    const o = n * 16;
    m[o + 9] = slope * scale;
    m[o + 4] = -slope * this.dirX * scale;
    m[o + 6] = -slope * this.dirZ * scale;
    instancer.count = n + 1;
  }

  private growFacing(slots: number): void {
    if (this.faceX.length >= slots) return;
    const grow = (old: Float32Array): Float32Array<ArrayBuffer> => {
      const next = new Float32Array(Math.max(slots, old.length * 2));
      next.set(old);
      return next;
    };
    this.faceX = grow(this.faceX);
    this.faceY = grow(this.faceY);
    this.oldX = grow(this.oldX);
    this.oldY = grow(this.oldY);
  }

  private growWho(): void {
    const length = this.whoWalker.length * 2;
    const grow = <T extends Int32Array | Uint8Array>(next: T, old: T): T => {
      next.set(old);
      return next;
    };
    this.whoWalker = grow(new Int32Array(length), this.whoWalker);
    this.whoHouse = grow(new Int32Array(length), this.whoHouse);
    this.whoIndex = grow(new Int32Array(length), this.whoIndex);
    this.whoDoing = grow(new Uint8Array(length), this.whoDoing);
    this.whoChild = grow(new Uint8Array(length), this.whoChild);
  }
}

/**
 * The engine decides once whether a mesh's shader takes a colour per instance, and a mesh that
 * had no instances at that moment is drawn white for ever. So it is asked again when the first
 * instance appears.
 */
function useInstanceColors(mesh: Mesh): void {
  mesh.material?.markAsDirty(Material.AttributesDirtyFlag);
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
