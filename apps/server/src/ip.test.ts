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
});
