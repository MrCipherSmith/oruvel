// The pack donkeys on the map: those that go behind a drover, and the one he left in a store's
// yard. For the picture only: the rules know a walker and a building with an animal, no donkey.
//
// They are drawn like people (`peopleLayer.ts`): the same material, the same table of poses, thin
// instances. One draw call for those with a load of one kind, one for those without, one for the leads; a
// frame without any costs none. Where the followers are is `followers.ts`, where the one in the
// yard stands `packYard.ts`, how they walk `figure/donkeyGait.ts`.

import { loadPackAnimals, PACK_BODIES, type ContentDb, type PackAnimalsDef, type PackBody } from "@rc/content";
import type { SimView } from "@rc/sim-core";

import type { ThinInstancer } from "../spike/thinInstancer.js";
import { FOREARM_L } from "./figure/body.js";
import { handAt } from "./figure/carry.js";
import type { DonkeyClip, DonkeyForm } from "./figure/donkey.js";
import { WOOLLY_CHIN } from "./figure/guestBeasts.js";
import { BODY, DONKEY_CHIN, MUZZLE, type DonkeyLoad } from "./figure/donkeyBody.js";
import { leadRope } from "./figure/donkeyLead.js";
import { colorOf, type FigureSet } from "./figure/figures.js";
import { movePoint } from "./figure/rig.js";
import { drawWalker, newWay, type Drawn, type WayState } from "./figure/wayfarer.js";
import { headingOf } from "./facing.js";
import { clearTrail, extendTrail, followerPlace, guessWay, layWay, newPlace, newTrail, trailGap, wayFrom, type FollowerPlace, type Footing, type Trail } from "./followers.js";
import { footprintTop, type GroundField, type LayerLike } from "./groundMath.js";
import type { SourceGeometry } from "./instanceSet.js";
import type { SkinnedGeometry } from "./figure/body.js";
import type { Rgb } from "./look.js";
import { yardPlace, type YardPlace } from "./packYard.js";
import { isAblazeOrRubble } from "./posts.js";
import { surfaceHeight } from "./roadShape.js";

/** A drover farther than this from the end of his trail, in tiles, was put there and did not walk. */
const JUMP = 1.5;
/** So many tiles of a way are guessed for a drover whose way is not known. */
const GUESSED = 6;
/** A lead is drawn while it is no longer than this, in heights of an adult: not across the road when he comes back past them. */
const LEAD_MOST = 0.95;
const LEAD_SAG = 0.12;
const LEAD_THICK = 0.012;
/** Where the second donkey's lead is tied to the load of the first. */
const LOAD_END: readonly [number, number, number] = [0, 0.6, -0.2];
const SHADOW_ACROSS = 0.3;
const SHADOW_ALONG = 0.52;
const TILT_REACH = 0.24;
/** Half of the way from the first guest to the one at their left. */
const SECOND_STANDS = 0.27;

/** What is the same for every body of a kind: how slowly it lies down or gets up, its rope, how it strays, its shadow. */
const HABITS: Readonly<Record<PackBody, Pick<Look, "settle" | "chin" | "stray" | "shadow" | "alive">>> = {
  woolly: { settle: 10, chin: WOOLLY_CHIN, stray: 0, shadow: [0.46, 0.62], alive: true },
  goat: { settle: 3, chin: null, stray: 0.17, shadow: [0.24, 0.5], alive: true },
  seedCart: { settle: 0, chin: null, stray: 0, shadow: [0.42, 0.52], alive: false },
};

/** What the layer of the people lends: its material and its buffers. */
export interface PackHost {
  body(name: string, geometry: SkinnedGeometry): ThinInstancer;
  prop(name: string, geometry: SourceGeometry): ThinInstancer;
  /** A dark spot under something, `across` and `along` its nose in tiles. */
  shadow(x: number, ground: number, z: number, dirX: number, dirZ: number, across: number, along: number, shown: number): void;
}

/** Dev page: a caravan that no rule knows, for a picture or a film. */
export interface StagedCaravan {
  /** The tiles the drover goes over, as x, y; the same tile twice: he stands for the time of a tile. */
  readonly way: readonly (readonly [number, number])[];
  /** How far along it he is, in tiles. */
  readonly at: number;
  /** Whose: a kind that leads something. Default: the drover. */
  readonly kind?: string;
  /** Buildings, by a tile of each, in whose yard a donkey stands. */
  readonly yards?: readonly (readonly [number, number])[];
}

/** One that follows as it is remembered from frame to frame. */
interface Beast {
  readonly place: FollowerPlace;
  beat: number;
  phase: number;
  /** The way it has gone, in heights of an adult. */
  way: number;
  lastX: number;
  lastY: number;
  clip: DonkeyClip | null;
  row: number;
  fromRow: number;
  blendStart: number;
}

type Forms = readonly [full: ThinInstancer, simple: ThinInstancer];

/** What goes behind a kind of walker. */
interface Look {
  readonly loaded: Forms;
  readonly free: Forms;
  /** So many at the end of the file take `free`. */
  readonly bare: number;
  readonly walk: DonkeyClip;
  readonly stand: DonkeyClip;
  /** Ticks over which it changes from one to the other. */
  readonly settle: number;
  readonly sizes: readonly number[];
  readonly first: number;
  readonly next: number;
  readonly coats: readonly Rgb[];
  readonly blankets: readonly Rgb[];
  /** Where a rope is tied to it, or null: goats run free, and a cart has its bar. */
  readonly chin: readonly [number, number, number] | null;
  /** How far it strays to the sides of the file, in heights of an adult. */
  readonly stray: number;
  /** The shadow under it: across and along. */
  readonly shadow: readonly [number, number];
  /** Drawn as people are, and counted with them; a cart is a thing. */
  readonly alive: boolean;
  /** Whose people the town goes round where they stand. */
  readonly guest: boolean;
}

interface Caravan {
  readonly trail: Trail;
  readonly beasts: Beast[];
  readonly look: Look;
  /** How far behind the last person in file goes, in heights of an adult. */
  readonly people: number;
  /** The last frame that showed the drover. */
  seen: number;
}

const newBeast = (beat: number): Beast => ({ place: newPlace(), beat, phase: beat, way: beat * 3, lastX: Number.NaN, lastY: 0, clip: null, row: 0, fromRow: 0, blendStart: -Infinity });

export class PackAnimals {
  readonly def: PackAnimalsDef;
  private readonly followers: readonly number[];
  /** By walker kind: how far behind the first the last person in file goes, in heights of an adult; 0 for a kind without any. */
  private readonly files: readonly number[];
  private readonly kindIds: readonly string[];
  private readonly leads: ThinInstancer;
  /** By walker kind: what it leads; and the donkey in a yard. */
  private readonly looks: readonly Look[];
  private readonly yardLook: Look;
  private readonly yardCoat: Rgb;
  /** So many steps on a road weigh as much as one over open ground, in the rules of ways. */
  private readonly openGround: number;
  /** By building kind: the yard, or undefined. */
  private readonly yards: readonly (PackAnimalsDef["yards"][string] | undefined)[];
  private readonly caravans = new Map<number, Caravan>();
  private readonly yardBeasts = new Map<number, Beast>();
  /** How many donkeys the last frame showed. */
  count = 0;
  /** Where guests from far lands and what follows them stand in this frame, for those who go round them: x, y, the way each looks, how far it reaches back, and how far to its left its middle lies. */
  readonly standing: number[] = [];
  // The frame that is being made.
  private frame = 0;
  private now = 0;
  private elapsed = 0;
  private sudden = true;
  private height = 0;
  private far = false;
  /** Per donkey of a caravan x, y, z, height and the drover's id, for pointing. */
  private readonly places: number[] = [];
  private readonly spot: [number, number] = [0, 0];
  private readonly yardSpot: YardPlace = { x: 0, y: 0, faceX: 0, faceY: 1 };
  private readonly matrix = new Float32Array(16);
  private readonly point: [number, number, number] = [0, 0, 0];
  private readonly from: [number, number, number] = [0, 0, 0];
  private readonly hand: readonly [number, number, number];

  constructor(host: PackHost, private readonly set: FigureSet, private readonly field: GroundField, private readonly view: SimView, content: ContentDb, private readonly ticksPerTile: number, def: PackAnimalsDef = loadPackAnimals()) {
    this.def = def;
    this.host = host;
    const { donkey, beasts } = set;
    const forms = (name: string, form: DonkeyForm): Forms => [host.body(`people:${name}`, form.full), host.body(`people:${name}-far`, form.simple)];
    const bare = forms("donkey-bare", donkey.bare);
    const loaded: Readonly<Record<DonkeyLoad, Forms>> = { jars: forms("donkey", donkey.loaded.jars), sacks: forms("donkey-sacks", donkey.loaded.sacks), pots: forms("donkey-pots", donkey.loaded.pots) };
    const guests = Object.fromEntries(PACK_BODIES.map((body) => {
      const { form, free } = beasts[body];
      const own = forms(`beast-${body}`, form);
      return [body, { loaded: own, free: free === form ? own : forms(`beast-${body}-free`, free) }];
    })) as Readonly<Record<PackBody, { readonly loaded: Forms; readonly free: Forms }>>;
    this.leads = host.prop("people:donkey-lead", leadRope());
    this.followers = content.walkers.kinds.map((kind) => def.followers[kind.id] ?? 0);
    this.files = content.walkers.kinds.map((kind) => (set.kinds.get(kind.id) ?? []).reduce((most, member) => (member.inFile ? Math.max(most, member.behind) : most), 0));
    const donkeys = (load: DonkeyLoad): Look => ({
      loaded: loaded[load], free: bare, bare: 0, walk: donkey.walk, stand: donkey.stand, settle: set.def.blendTicks, sizes: [1], first: def.first, next: def.next,
      coats: def.coats.map(colorOf), blankets: def.blankets.map(colorOf), chin: DONKEY_CHIN, stray: 0, shadow: [SHADOW_ACROSS, SHADOW_ALONG], alive: true, guest: false,
    });
    this.kindIds = content.walkers.kinds.map((kind) => kind.id);
    this.looks = this.kindIds.map((id) => {
      const own = def.animals[id];
      if (own === undefined) return donkeys(def.loads[id] ?? "jars");
      const { walk, stand } = beasts[own.body];
      return { ...guests[own.body], bare: own.free, walk, stand, sizes: own.sizes, first: own.first, next: own.next, coats: own.coats.map(colorOf), blankets: own.blankets.map(colorOf), guest: true, ...HABITS[own.body] };
    });
    this.yardLook = { ...donkeys("jars"), loaded: bare };
    this.yardCoat = colorOf(def.yardCoat);
    this.openGround = content.walkers.openGroundWeight;
    this.yards = content.buildings.map((building) => def.yards[building.id]);
    this.hand = handAt(set.def.measures.adult, -1);
  }
  private readonly host: PackHost;

  /** How many donkeys a walker of a kind leads, by the kind's index. */
  leadsBy(kind: number): number {
    return this.followers[kind] ?? 0;
  }

  /** Whether the way of a walker of a kind has to be known: something, or somebody, comes behind on it. */
  hasFile(kind: number): boolean {
    return this.leadsBy(kind) > 0 || (this.files[kind] ?? 0) > 0;
  }

  /** Forgets every way: after a load. */
  forget(): void {
    this.caravans.clear();
    this.yardBeasts.clear();
  }

  /** `sudden`: nothing is known of the moment before; `elapsed`: ticks since the last frame; `far`: the simple bodies. */
  begin(now: number, elapsed: number, sudden: boolean, height: number, far: boolean): void {
    this.frame++;
    this.now = now;
    this.elapsed = elapsed;
    this.sudden = sudden;
    this.height = height;
    this.far = far;
    this.count = 0;
    this.places.length = 0;
    this.standing.length = 0;
  }

  /** What there is to walk on: a guess keeps out of houses and the river. */
  private readonly footing = (x: number, y: number): Footing => {
    const { width, height, layers } = this.view.grid;
    if (x < 0 || y < 0 || x >= width || y >= height) return 0;
    const tile = y * width + x;
    return (layers.road[tile] ?? 0) !== 0 ? 2 : (layers.region[tile] ?? 0) !== 0 && (layers.occupant[tile] ?? -1) < 0 ? 1 : 0;
  };

  /** The way a drover came who stands on a tile: from where people come into the map, or a guess where no such way is found. */
  private cameBy(tile: number): readonly (readonly [number, number])[] | null {
    const { entryTile, grid } = this.view;
    return wayFrom(entryTile, tile, grid.width, grid.height, GUESSED, this.openGround, this.footing)
      ?? guessWay(tile % grid.width, Math.floor(tile / grid.width), 0, 0, GUESSED, this.footing);
  }

  /** Before a drover who stands is drawn for the first time after a load: he faces along the way he came, with the file behind him. */
  recall(way: WayState, tile: number): void {
    if (way.dirX !== 0 || way.dirY !== 0) return;
    const guess = this.cameBy(tile);
    const here = guess?.at(-1);
    const before = guess?.at(-2);
    if (here === undefined || before === undefined) return;
    way.dirX = here[0] - before[0];
    way.dirY = here[1] - before[1];
    way.from = tile;
    way.rest = -Infinity;
  }

  /**
   * The way of a drover whose place is known and who is not drawn yet. `tile`: the one he leaves or stands on;
   * `step`: the way to the next one; `kind`: his, by its index; `way`: how he goes.
   */
  lead(id: number, kind: number, tile: number, stepX: number, stepY: number, way: WayState, at: Drawn): void {
    const many = this.leadsBy(kind);
    let caravan = this.caravans.get(id);
    if (caravan === undefined) {
      caravan = { trail: newTrail(), beasts: Array.from({ length: many }, (_, k) => newBeast(((id * 5 + k * 3) % 8) / 8)), look: this.looks[kind] ?? this.yardLook, people: this.files[kind] ?? 0, seen: 0 };
      this.caravans.set(id, caravan);
    }
    caravan.seen = this.frame;
    const { trail } = caravan;
    if (trail.at.length === 0 ? this.sudden : trailGap(trail, at.x, at.y) > JUMP) this.invent(trail, tile, stepX, stepY, way, at);
    extendTrail(trail, at.x, at.y, stepX, stepY, this.reach(caravan));
  }

  /** The file behind him, after `lead` and after he has been drawn. `row`, `size`: his pose and his height. */
  follow(id: number, row: number, size: number, at: Drawn): void {
    const caravan = this.caravans.get(id);
    if (caravan === undefined) return;
    this.place(id, caravan, at.moving, row, size, at);
    if (at.moving || !caravan.look.guest) return;
    const { height, standing } = this;
    // Two people stand side by side, or one behind the cart.
    standing.push(at.x, at.y, at.faceX, at.faceY, 0.2 * height, caravan.look.alive ? SECOND_STANDS * height : 0);
    for (const { place } of caravan.beasts) if (place.shown > 0) standing.push(place.x, place.y, place.faceX, place.faceY, (caravan.look.alive ? 0.4 : 0.9) * height, 0);
  }

  /** Where somebody is who walks so far behind a drover on his way, in tiles; false when there is no such way yet. After `lead`. */
  inFile(id: number, behind: number, moving: boolean, out: FollowerPlace): boolean {
    const caravan = this.caravans.get(id);
    if (caravan === undefined) return false;
    followerPlace(caravan.trail, behind, 0.1 * this.height, this.def.appear, moving, out);
    return out.shown > 0.5;
  }

  /** How much of the way behind him is wanted: as far as the last of the file, and whoever steers behind it. */
  private reach(caravan: Caravan): number {
    return Math.max(this.behind(caravan.look, caravan.beasts.length), caravan.people * this.height);
  }

  private behind({ first, next }: Look, k: number): number {
    return (first + k * next) * this.height;
  }

  /** A way for a drover of whom only the present is known. */
  private invent(trail: Trail, tile: number, stepX: number, stepY: number, way: WayState, at: Drawn): void {
    clearTrail(trail);
    // Where people come into the map there is nothing behind them.
    if (tile === this.view.entryTile && (stepX !== 0 || stepY !== 0)) return;
    const { width } = this.view.grid;
    const stands = stepX === 0 && stepY === 0;
    const guess = stands ? this.cameBy(tile) : guessWay(tile % width, Math.floor(tile / width), way.dirX, way.dirY, GUESSED, this.footing);
    if (guess !== null) layWay(trail, guess, way.dirX, way.dirY, this.def.lane, at.x, at.y);
  }

  private place(id: number, caravan: Caravan, moving: boolean, row: number, size: number, leader: Drawn | null): void {
    const { trail, beasts, look } = caravan;
    const { height } = this;
    let tied = false;
    if (leader !== null && look.chin !== null) {
      this.inWorld(row, FOREARM_L, this.hand, leader.x, leader.y, leader.faceX, leader.faceY, size, this.from);
      tied = true;
    }
    beasts.forEach((beast, k) => {
      const { place } = beast;
      const tall = height * (look.sizes[k % look.sizes.length] ?? 1);
      followerPlace(trail, this.behind(look, k), (this.def.turnSpread * height) / 2, this.def.appear, moving, place);
      if (place.shown <= 0) {
        beast.lastX = Number.NaN;
        tied = false;
        return;
      }
      if (look.stray > 0) {
        // Out of the file and back again, by the way it has gone: where it stands it stays.
        const off = look.stray * height * Math.sin(beast.way * 1.3 + k * 2.4);
        place.x -= place.faceY * off;
        place.y += place.faceX * off;
      }
      const ground = this.draw(look, k >= beasts.length - look.bare ? look.free : look.loaded, beast, tall, Number.NaN, look.coats[k % look.coats.length], look.blankets[k % look.blankets.length]);
      this.places.push(place.x, ground, this.field.height - place.y, tall, id);
      if (look.chin === null) return;
      this.inWorld(beast.row, MUZZLE, look.chin, place.x, place.y, place.faceX, place.faceY, tall, this.point);
      if (tied && place.shown === 1) this.tie(this.from, this.point);
      this.inWorld(beast.row, BODY, LOAD_END, place.x, place.y, place.faceX, place.faceY, tall, this.from);
      tied = place.shown === 1;
    });
  }

  /** Files whose drover is gone go on to where he left; and the donkeys of the yards. Call when every walker is placed, and before the townspeople, who fill what room is left. */
  finish(packAnimal: LayerLike | undefined): void {
    for (const [id, caravan] of this.caravans) {
      if (caravan.seen === this.frame) continue;
      caravan.trail.beyond += this.elapsed / this.ticksPerTile;
      if (!this.sudden) this.place(-1, caravan, true, 0, 0, null);
      if (this.sudden || caravan.beasts.every((beast) => beast.place.shown <= 0)) this.caravans.delete(id);
    }
    if (packAnimal !== undefined) {
      const { buildings } = this.view;
      for (let slot = 0; slot < buildings.slots; slot++) if (buildings.alive[slot] === 1 && (packAnimal[slot] ?? 0) !== 0) this.standInYard(slot);
    }
  }

  /** The donkey of a building, where its yard has a place for one. */
  private standInYard(slot: number): void {
    const { buildings, grid } = this.view;
    const yard = this.yards[buildings.kind[slot] ?? -1];
    if (yard === undefined || isAblazeOrRubble(buildings, slot)) return;
    const id = buildings.idAt(slot);
    let beast = this.yardBeasts.get(id);
    if (beast === undefined) {
      beast = newBeast(((id * 3) % 8) / 8);
      this.yardBeasts.set(id, beast);
    }
    const x = buildings.x[slot] ?? 0;
    const y = buildings.y[slot] ?? 0;
    const w = buildings.w[slot] ?? 1;
    const h = buildings.h[slot] ?? 1;
    yardPlace(yard, x, y, w, h, headingOf(grid, buildings, slot), this.yardSpot);
    Object.assign(beast.place, this.yardSpot);
    this.draw(this.yardLook, this.yardLook.loaded, beast, Math.min(this.height, this.def.yardHeight), footprintTop(this.field, x, y, w, h) + yard.lift, this.yardCoat, this.yardLook.blankets[0]);
  }

  /** Draws a donkey whose place is set and returns the height of the ground under it. */
  private draw(look: Look, forms: Forms, beast: Beast, height: number, floor: number, coat: Rgb | undefined, blanket: Rgb | undefined): number {
    const { place } = beast;
    const { x, y, faceX, faceY, shown } = place;
    const { walk, stand } = look;
    const clip = place.going ? walk : stand;
    if (clip !== beast.clip) {
      beast.fromRow = beast.row;
      beast.blendStart = beast.clip !== null && !this.sudden && this.elapsed > 0 ? this.now : -Infinity;
      beast.clip = clip;
      if (clip === walk) beast.phase = beast.beat;
    }
    if (clip === walk) {
      const way = Math.hypot(x - beast.lastX, y - beast.lastY);
      if (way < JUMP) {
        beast.phase += way / (walk.stride * height);
        beast.way += way / this.height;
      }
    } else beast.phase = this.now / stand.ticks + beast.beat;
    beast.phase -= Math.floor(beast.phase);
    beast.lastX = x;
    beast.lastY = y;

    const at = beast.phase * clip.frames;
    const low = Math.min(clip.frames - 1, Math.floor(at));
    let rowA = clip.firstRow + low;
    let rowB = clip.firstRow + (clip.open === true ? low + 1 : (low + 1) % clip.frames);
    let share = at - low;
    const nearest = share > 0.5 ? rowB : rowA;
    const blend = (this.now - beast.blendStart) / Math.max(1e-6, look.settle);
    if (blend < 1) {
      rowA = beast.fromRow;
      rowB = nearest;
      const t = Math.max(0, blend);
      share = t * t * (3 - 2 * t);
      beast.row = share > 0.5 ? rowB : rowA;
    } else beast.row = nearest;

    const { field } = this;
    const { road, occupant } = this.view.grid.layers;
    const flat = !Number.isNaN(floor);
    const reach = TILT_REACH * height;
    const front = flat ? floor : surfaceHeight(road, occupant, field, x + faceX * reach, y + faceY * reach);
    const back = flat ? floor : surfaceHeight(road, occupant, field, x - faceX * reach, y - faceY * reach);
    const ground = (front + back) / 2;
    const slope = (front - back) / (2 * reach);
    const z = field.height - y;
    const instancer = forms[this.far ? 1 : 0];
    const n = instancer.count;
    instancer.ensureCapacity(n + 1);
    // It stands on all four: on a ramp the trunk leans with the ground and the legs with it.
    this.write(instancer.matrices, n, x, ground, z, faceX, -faceY, height, slope);
    write4(instancer.extras[0], n, rowA, rowB, share, shown);
    write4(instancer.extras[1], n, coat?.[0] ?? 1, coat?.[1] ?? 1, coat?.[2] ?? 1, 0);
    write4(instancer.extras[2], n, blanket?.[0] ?? 1, blanket?.[1] ?? 1, blanket?.[2] ?? 1, 1);
    instancer.count = n + 1;
    if (look.alive) this.count++;
    this.host.shadow(x, ground, z, faceX, -faceY, look.shadow[0] * height, look.shadow[1] * height, shown);
    return ground;
  }

  /** Turns +z to (dirX, dirZ), leans it along the slope, scales and moves. */
  private write(m: Float32Array, n: number, x: number, y: number, z: number, dirX: number, dirZ: number, size: number, slope: number): void {
    const o = n * 16;
    m[o] = dirZ * size;
    m[o + 1] = 0;
    m[o + 2] = -dirX * size;
    m[o + 3] = 0;
    m[o + 4] = -slope * dirX * size;
    m[o + 5] = size;
    m[o + 6] = -slope * dirZ * size;
    m[o + 7] = 0;
    m[o + 8] = dirX * size;
    m[o + 9] = slope * size;
    m[o + 10] = dirZ * size;
    m[o + 11] = 0;
    m[o + 12] = x;
    m[o + 13] = y;
    m[o + 14] = z;
    m[o + 15] = 1;
  }

  /** A point of a body in a row of the table, in the world, into `out`. */
  private inWorld(row: number, bone: number, at: readonly [number, number, number], x: number, y: number, faceX: number, faceY: number, size: number, out: [number, number, number]): void {
    const { table } = this.set;
    const { road, occupant } = this.view.grid.layers;
    movePoint(table.rows, row * table.rowLength + bone * 16, at[0], at[1], at[2], out);
    this.write(this.matrix, 0, x, surfaceHeight(road, occupant, this.field, x, y), this.field.height - y, faceX, -faceY, size, 0);
    movePoint(this.matrix, 0, out[0], out[1], out[2], out);
  }

  /** A lead between two points, hanging through a little. */
  private tie(a: readonly [number, number, number], b: readonly [number, number, number]): void {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dz = b[2] - a[2];
    const length = Math.hypot(dx, dz);
    if (length > LEAD_MOST * this.height || length < 1e-3) return;
    const { leads } = this;
    const n = leads.count;
    leads.ensureCapacity(n + 1);
    const thick = (LEAD_THICK * this.height) / length;
    const m = leads.matrices;
    const o = n * 16;
    m.fill(0, o, o + 16);
    m[o] = dz * thick;
    m[o + 2] = -dx * thick;
    m[o + 5] = LEAD_SAG * this.height;
    m[o + 8] = dx;
    m[o + 9] = dy;
    m[o + 10] = dz;
    m[o + 12] = a[0];
    m[o + 13] = a[1];
    m[o + 14] = a[2];
    m[o + 15] = 1;
    write4(leads.extras[0], n, 1, 1, 1, 1);
    leads.count = n + 1;
  }

  /** The drover whose donkey is under a point of the screen, or -1. */
  droverAt(clientX: number, clientY: number, project: (x: number, y: number, z: number, out: [number, number]) => void): number {
    const { places, spot } = this;
    let best = -1;
    let least = 1;
    for (let i = 0; i < places.length; i += 5) {
      const id = places[i + 4] ?? -1;
      if (id < 0) continue;
      const height = places[i + 3] ?? 0;
      project(places[i] ?? 0, (places[i + 1] ?? 0) + height * 0.45, places[i + 2] ?? 0, spot);
      const [x, y] = spot;
      project(places[i] ?? 0, (places[i + 1] ?? 0) + height * 1.45, places[i + 2] ?? 0, spot);
      const reach = Math.max(9, Math.abs(y - spot[1]) * 0.55);
      const away = Math.hypot(clientX - x, clientY - y) / reach;
      if (away < least) {
        least = away;
        best = id;
      }
    }
    return best;
  }

  /**
   * Dev page: walks a staged drover from the beginning of his way up to now, so that one frame alone shows what a
   * film would. `at` is where he is; the caller draws him and then asks for `followStaged`.
   */
  rehearse(staged: StagedCaravan, corner: number, at: Drawn): Caravan {
    const kind = this.kindIds.indexOf(staged.kind ?? "drover");
    const look = this.looks[kind] ?? this.yardLook;
    const known = this.caravans.get(STAGED);
    const caravan = known?.look === look ? known : { trail: newTrail(), beasts: Array.from({ length: this.leadsBy(kind) }, (_, k) => newBeast(k * 0.4)), look, people: this.files[kind] ?? 0, seen: 0 };
    this.caravans.set(STAGED, caravan);
    caravan.seen = this.frame;
    clearTrail(caravan.trail);
    const way = newWay();
    const { width } = this.view.grid;
    const steps = Math.max(1, Math.round(Math.min(staged.at, staged.way.length - 1.001) * 20));
    for (let i = 0; i <= steps; i++) {
      const gone = (i / steps) * Math.min(staged.at, staged.way.length - 1.001);
      const n = Math.floor(gone);
      const [fx, fy] = staged.way[n] ?? [0, 0];
      const [tx, ty] = staged.way[n + 1] ?? [fx, fy];
      const share = tx === fx && ty === fy ? 0 : gone - n;
      drawWalker(way, fy * width + fx, fx + 0.5, fy + 0.5, tx - fx, ty - fy, share, gone * this.ticksPerTile, this.ticksPerTile, corner, this.def.lane, false, at);
      extendTrail(caravan.trail, at.x, at.y, tx - fx, ty - fy, this.reach(caravan));
    }
    return caravan;
  }

  followStaged(staged: StagedCaravan, caravan: Caravan, at: Drawn, row: number, size: number): void {
    this.place(-1, caravan, at.moving, row, size, at);
    const { buildings, grid } = this.view;
    for (const [x, y] of staged.yards ?? []) {
      const slot = buildings.slotOf(grid.layers.occupant[y * grid.width + x] ?? -1);
      if (slot >= 0) this.standInYard(slot);
    }
  }
}

/** The key of the staged file: no walker has it. */
export const STAGED = -1;

function write4(out: Float32Array | undefined, n: number, a: number, b: number, c: number, d: number): void {
  if (out === undefined) return;
  out[n * 4] = a;
  out[n * 4 + 1] = b;
  out[n * 4 + 2] = c;
  out[n * 4 + 3] = d;
}
