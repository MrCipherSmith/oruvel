// The address of the page under test. Pure.

export interface AddressOptions {
  /** Left out: the page's own default (Russian). */
  readonly lang?: "ru" | "en" | undefined;
  /** Ask for the read-only debug handle. Default true. */
  readonly debug?: boolean | undefined;
  /** Further parameters, for example "seed=10&dpr=1". */
  readonly query?: string | undefined;
}

export function buildAddress(base: string, options: AddressOptions = {}): string {
  const url = new URL(base);
  if (options.debug !== false) url.searchParams.set("debug", "1");
  if (options.lang !== undefined) url.searchParams.set("lang", options.lang);
  for (const [name, value] of new URLSearchParams(options.query ?? "")) url.searchParams.set(name, value);
  return url.href;
}

/** True for an address on this machine: it is never asked through a proxy. */
export function isLocal(address: string): boolean {
  return ["127.0.0.1", "localhost", "[::1]"].includes(new URL(address).hostname);
}
