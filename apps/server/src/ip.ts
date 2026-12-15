import type { IncomingHttpHeaders } from "node:http";
import { isIPv6 } from "node:net";

function ipv6Groups(value: string): string[] {
  let address = value.split("%", 1)[0]!;
  if (address.includes(".")) {
    const lastColon = address.lastIndexOf(":");
    const octets = address
      .slice(lastColon + 1)
      .split(".")
      .map(Number);
    address = `${address.slice(0, lastColon)}:${((octets[0]! << 8) | octets[1]!).toString(16)}:${((octets[2]! << 8) | octets[3]!).toString(16)}`;
  }

  const compression = address.indexOf("::");
  if (compression === -1) return address.split(":");

  const before = address.slice(0, compression).split(":").filter(Boolean);
  const after = address
    .slice(compression + 2)
    .split(":")
    .filter(Boolean);
  return [...before, ...Array(8 - before.length - after.length).fill("0"), ...after];
}

function limiterKey(value: string): string {
  if (!isIPv6(value)) return value;

  const groups = ipv6Groups(value).map((group) => Number.parseInt(group, 16));
  if (groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff) {
    const a = groups[6]! >> 8;
    const b = groups[6]! & 0xff;
    const c = groups[7]! >> 8;
    const d = groups[7]! & 0xff;
    return `${a}.${b}.${c}.${d}`;
  }

  return `ipv6:${groups
    .slice(0, 4)
    .map((group) => group!.toString(16))
    .join(":")}/64`;
}

/**
 * Client key for rate limiting. IPv6 addresses share a key per /64. With a configured proxy header
 * (e.g. cf-connecting-ip) its first value is used, otherwise the socket address. Only enable the
 * header behind a trusted proxy.
 */
export function clientIp(
  headers: IncomingHttpHeaders,
  socketIp: string,
  trustProxyHeader: string | undefined,
): string {
  if (trustProxyHeader) {
    const raw = headers[trustProxyHeader];
    const value = (Array.isArray(raw) ? raw[0] : raw)?.split(",")[0]?.trim();
    if (value) return limiterKey(value);
  }
  return limiterKey(socketIp);
}
