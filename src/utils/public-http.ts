import { lookup } from "node:dns";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { Agent, fetch, type Response } from "undici";
import { normalizeUrl } from "./url.js";

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const MAX_REDIRECTS = 20;

export class PublicDestinationError extends Error {
  constructor() {
    super(
      "Audit requests must target public HTTP or HTTPS destinations without credentials.",
    );
    this.name = "PublicDestinationError";
  }
}

export function normalizePublicHttpUrl(input: string): string {
  const value = input.trim();
  const hasScheme = /^[a-z][a-z\d+.-]*:(?!\d+(?:[/?#]|$))/i.test(value);
  if (!hasScheme) return normalizeUrl(value);

  const url = new URL(value);
  requireHttpUrl(url);
  return normalizeUrl(url.href);
}

export function createPublicHttpDispatcher(): Agent {
  return new Agent({ connect: { lookup: lookupPublicAddresses } });
}

export async function fetchPublicHttp(
  input: string,
  init: { headers: Record<string, string>; signal: AbortSignal },
  dispatcher: Agent,
): Promise<Response> {
  let url = new URL(input);
  for (let redirects = 0; ; redirects++) {
    requireHttpUrl(url);
    const hostname = url.hostname.replace(/^\[|\]$/g, "");
    if (isIP(hostname) && !isPublicIp(hostname)) {
      throw new PublicDestinationError();
    }

    const response = await fetch(url, {
      ...init,
      method: "GET",
      redirect: "manual",
      dispatcher,
    });
    const location = response.headers.get("location");
    if (location === null || !REDIRECT_STATUSES.has(response.status)) {
      return response;
    }

    await response.body?.cancel();
    if (redirects >= MAX_REDIRECTS) {
      throw new Error("Too many HTTP redirects.");
    }
    url = new URL(location, url);
  }
}

export const lookupPublicAddresses: LookupFunction = (
  hostname,
  options,
  done,
) => {
  lookup(hostname, { all: true }, (error, addresses) => {
    if (error) return done(error, "");
    if (
      addresses.length === 0 ||
      addresses.some(({ address }) => !isPublicIp(address))
    ) {
      return done(new PublicDestinationError(), "");
    }

    if (options.all) return done(null, addresses);
    done(null, addresses[0].address, addresses[0].family);
  });
};

function requireHttpUrl(url: URL): void {
  if (
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.username ||
    url.password
  ) {
    throw new PublicDestinationError();
  }
}

function isPublicIp(address: string): boolean {
  if (address.includes("%")) return false;
  const family = isIP(address);
  if (family === 4) return !nonPublicIpv4.check(address, "ipv4");
  return (
    family === 6 &&
    globalIpv6.check(address, "ipv6") &&
    !nonPublicIpv6.check(address, "ipv6")
  );
}

const nonPublicIpv4 = blockList("ipv4", [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
]);

const globalIpv6 = blockList("ipv6", [["2000::", 3]]);
const nonPublicIpv6 = blockList("ipv6", [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
]);

function blockList(
  family: "ipv4" | "ipv6",
  subnets: [address: string, prefix: number][],
): BlockList {
  const list = new BlockList();
  for (const [address, prefix] of subnets)
    list.addSubnet(address, prefix, family);
  return list;
}
