import { describe, expect, it } from "vitest";
import { clientIp } from "./ip.js";

describe("clientIp", () => {
  it("uses the first value of the proxy header", () => {
    expect(
      clientIp({ "cf-connecting-ip": "203.0.113.5, 10.0.0.1" }, "10.0.0.2", "cf-connecting-ip"),
    ).toBe("203.0.113.5");
  });

  it("falls back to the socket ip when the header is missing or empty", () => {
    expect(clientIp({}, "10.0.0.2", "cf-connecting-ip")).toBe("10.0.0.2");
    expect(clientIp({ "cf-connecting-ip": " " }, "10.0.0.2", "cf-connecting-ip")).toBe("10.0.0.2");
  });

  it("ignores the header when not configured", () => {
    expect(clientIp({ "cf-connecting-ip": "203.0.113.5" }, "10.0.0.2", undefined)).toBe("10.0.0.2");
  });

  it("uses a canonical /64 key for IPv6 addresses", () => {
    expect(
      clientIp({ "cf-connecting-ip": "2001:0DB8:abcd:0012::1" }, "10.0.0.2", "cf-connecting-ip"),
    ).toBe("ipv6:2001:db8:abcd:12/64");
    expect(
      clientIp({ "cf-connecting-ip": "2001:db8:abcd:12:ffff::1" }, "10.0.0.2", "cf-connecting-ip"),
    ).toBe("ipv6:2001:db8:abcd:12/64");
    expect(
      clientIp({ "cf-connecting-ip": "2001:db8:abcd:13::1" }, "10.0.0.2", "cf-connecting-ip"),
    ).toBe("ipv6:2001:db8:abcd:13/64");
  });

  it("keeps IPv4-mapped IPv6 addresses as IPv4 client keys", () => {
    expect(
      clientIp({ "cf-connecting-ip": "::ffff:192.0.2.1" }, "10.0.0.2", "cf-connecting-ip"),
    ).toBe("192.0.2.1");
  });
});
