import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "./config.js";

describe("loadConfig", () => {
  it("refuses a missing or short create code without revealing it", () => {
    expect(() => loadConfig({})).toThrow(ConfigError);
    expect(() => loadConfig({ KAPITALIST_CREATE_CODE: "short" })).toThrow(/at least 8/);
  });
  it("applies defaults", () => {
    expect(loadConfig({ KAPITALIST_CREATE_CODE: "12345678" })).toEqual({
      port: 3000,
      createCode: "12345678",
      dbPath: "./data/kapitalist.db",
      trustProxyHeader: undefined,
      publicUrl: undefined,
    });
  });
  it("reads port, db path and proxy header", () => {
    const c = loadConfig({
      KAPITALIST_CREATE_CODE: "12345678",
      PORT: "8080",
      KAPITALIST_DB_PATH: "x.db",
      TRUST_PROXY_HEADER: "CF-Connecting-IP",
    });
    expect(c.port).toBe(8080);
    expect(c.dbPath).toBe("x.db");
    expect(c.trustProxyHeader).toBe("cf-connecting-ip");
    expect(() => loadConfig({ KAPITALIST_CREATE_CODE: "12345678", PORT: "abc" })).toThrow(
      ConfigError,
    );
  });

  describe("SEA options", () => {
    const env = { KAPITALIST_CREATE_CODE: "12345678" };
    const base = resolve("/opt/kap");
    it("uses the default db path and keeps absolute paths", () => {
      const defaultDbPath = join(base, "data", "kapitalist.db");
      expect(loadConfig(env, { defaultDbPath, baseDir: base }).dbPath).toBe(defaultDbPath);
      const abs = resolve("/var/x.db");
      expect(loadConfig({ ...env, KAPITALIST_DB_PATH: abs }, { baseDir: base }).dbPath).toBe(abs);
    });
    it("resolves a relative env path against baseDir", () => {
      const c = loadConfig({ ...env, KAPITALIST_DB_PATH: "d/x.db" }, { baseDir: base });
      expect(c.dbPath).toBe(join(base, "d", "x.db"));
    });
    it("keeps :memory: and the old default without options", () => {
      expect(loadConfig({ ...env, KAPITALIST_DB_PATH: ":memory:" }, { baseDir: base }).dbPath).toBe(
        ":memory:",
      );
      expect(loadConfig(env).dbPath).toBe("./data/kapitalist.db");
    });
  });

  describe("KAPITALIST_PUBLIC_URL", () => {
    const base = { KAPITALIST_CREATE_CODE: "12345678" };
    const read = (v: string | undefined) =>
      loadConfig(v === undefined ? base : { ...base, KAPITALIST_PUBLIC_URL: v }).publicUrl;

    it("is optional: unset, empty and blank mean not set", () => {
      expect(read(undefined)).toBeUndefined();
      expect(read("")).toBeUndefined();
      expect(read("   ")).toBeUndefined();
    });
    it("stores the origin", () => {
      expect(read("https://example.test")).toBe("https://example.test");
      expect(read("http://192.0.2.10:3000/")).toBe("http://192.0.2.10:3000");
      expect(read(" http://example.test:8080 ")).toBe("http://example.test:8080");
    });
    it("refuses anything but a plain http(s) origin, without echoing the value", () => {
      const bad = [
        "ftp://example.test",
        "example.test",
        "http://",
        "http://example.test/lobby",
        "http://user:pw@example.test",
        "http://example.test?x=1",
        "http://example.test/?x",
        "http://example.test#y",
        "http://example.test/#",
      ];
      for (const v of bad) {
        let message = "";
        try {
          read(v);
        } catch (err) {
          expect(err).toBeInstanceOf(ConfigError);
          message = (err as Error).message;
        }
        expect(message, v).toMatch(/KAPITALIST_PUBLIC_URL/);
        for (const part of ["example", "user", "pw", "lobby", "x=1", "ftp"]) {
          expect(message, `${v} leaks ${part}`).not.toContain(part);
        }
      }
    });
  });
});
