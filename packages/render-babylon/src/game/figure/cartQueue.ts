// Carts keep their distance (pure). The rules send all carters of a plot in one tick, from one tile
// and at one pace, so that drawn as they are they would stand inside one another all the way. In
// the picture they go one after the other: a cart that has another right before it waits where it
// is, and from then on is shown that much later than the rules have it.
//
// A cart is `lag` ticks behind its walker, never more than `MOST_LAG`. Where it was then is known
// from the legs of its way that were seen; a cart that has not set out yet by that time is not
// shown. Nothing is written back, and after a load everybody is where the rules have them.

/** One leg of a walker's way: from a tile to the next, or a rest on one. */
interface Leg {
  /** The tick in which it began. */
  at: number;
  from: number;
  to: number;
  load: number;
}

export interface CartPlace {
  from: number;
  to: number;
  /** How far on the way to the next tile. */
  share: number;
  load: number;
  /** Whether it waits for the one before it. */
  waits: boolean;
}

interface Cart {
  id: number;
  seen: number;
  lag: number;
  readonly legs: Leg[];
  readonly place: CartPlace;
  shown: boolean;
  x: number;
  y: number;
  dirX: number;
  dirY: number;
}

/** From the middle of one cart with its carter to the next, in tiles. */
const GAP = 1.15;
/** Beside each other by more than this they do not hinder one another. */
const ASIDE = 0.5;
const MOST_LAG = 70;
/** Nearer than this two are on one spot. */
const SAME = 0.02;

export class CartQueue {
  private readonly carts = new Map<number, Cart>();
  private frame = 0;
  private readonly width: number;
  private readonly ticksPerTile: number;

  constructor(width: number, ticksPerTile: number) {
    this.width = width;
    this.ticksPerTile = ticksPerTile;
  }

  /** Before the carts of a frame are named. `sudden`: nothing is known of the time before it. */
  begin(sudden: boolean): void {
    this.frame++;
    if (sudden) this.carts.clear();
  }

  /** One cart as the rules have it: from the tile it left to the next one, `share` of the way. */
  note(id: number, from: number, to: number, share: number, load: number, time: number): void {
    let cart = this.carts.get(id);
    if (cart === undefined) {
      cart = { id, seen: 0, lag: 0, legs: [], place: { from, to, share, load, waits: false }, shown: false, x: 0, y: 0, dirX: 0, dirY: 0 };
      this.carts.set(id, cart);
    }
    cart.seen = this.frame;
    const { legs } = cart;
    const last = legs[legs.length - 1];
    if (last === undefined || last.from !== from || last.to !== to) legs.push({ at: from === to ? time : time - Math.max(0, share) * this.ticksPerTile, from, to, load });
    // The legs before the one it is shown on are no longer needed.
    while (legs.length > 1 && (legs[1]?.at ?? Infinity) <= time - MOST_LAG) legs.shift();
  }

  /** After all are named: who waits in this frame, and where everybody is shown. */
  settle(time: number, elapsed: number): void {
    for (const cart of this.carts.values()) {
      if (cart.seen !== this.frame) this.carts.delete(cart.id);
      else this.put(cart, time);
    }
    for (const cart of this.carts.values()) {
      if (cart.lag + elapsed > MOST_LAG || (cart.dirX === 0 && cart.dirY === 0)) continue;
      for (const other of this.carts.values()) {
        if (other === cart || !this.hinders(cart, other)) continue;
        cart.lag += elapsed;
        this.put(cart, time);
        cart.place.waits = true;
        break;
      }
    }
  }

  /** Where a cart is shown, or null for one that has not set out yet. */
  placeOf(id: number): CartPlace | null {
    const cart = this.carts.get(id);
    return cart?.shown === true ? cart.place : null;
  }

  private put(cart: Cart, time: number): void {
    const { legs, place } = cart;
    const then = time - cart.lag;
    let leg = legs[0];
    for (const next of legs) if (next.at <= then) leg = next;
    if (leg === undefined) return;
    cart.shown = cart.lag === 0 || leg.at <= then;
    place.from = leg.from;
    place.to = leg.to;
    place.load = leg.load;
    place.waits = false;
    place.share = leg.from === leg.to ? 0 : Math.max(-1 / this.ticksPerTile, Math.min(1, (then - leg.at) / this.ticksPerTile));
    const { width } = this;
    const fromX = leg.from % width;
    const fromY = (leg.from - fromX) / width;
    const toX = leg.to % width;
    cart.dirX = toX - fromX;
    cart.dirY = (leg.to - toX) / width - fromY;
    cart.x = fromX + cart.dirX * place.share;
    cart.y = fromY + cart.dirY * place.share;
  }

  /** Whether `other` is so close before a cart that it has to wait. */
  private hinders(cart: Cart, other: Cart): boolean {
    // Who rests or comes towards it is passed, and who has not set out yet is in nobody's way but of those who wait there too.
    if ((other.dirX === 0 && other.dirY === 0) || cart.dirX * other.dirX + cart.dirY * other.dirY < 0 || (cart.shown && !other.shown)) return false;
    const dx = other.x - cart.x;
    const dy = other.y - cart.y;
    const ahead = dx * cart.dirX + dy * cart.dirY;
    if (ahead < -SAME || ahead >= GAP || Math.abs(dx * cart.dirY - dy * cart.dirX) >= ASIDE) return false;
    /** How far this one is before the other, as the other goes. */
    const mine = -(dx * other.dirX + dy * other.dirY);
    // Each before the other where two ways meet, or both on one spot: the one with the lower number goes first.
    if (ahead > SAME) return mine <= SAME || other.id < cart.id;
    return mine < -SAME || (mine <= SAME && other.id < cart.id);
  }
}
