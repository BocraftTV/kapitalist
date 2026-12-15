import { afterEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { extractClientAssets } from "./client-assets.js";
import { makeTmpDir, removeDir } from "./test-helpers.js";

const dirs: string[] = [];
const tmp = () => {
  const d = makeTmpDir();
  dirs.push(d);
  return d;
};
afterEach(() => dirs.splice(0).forEach(removeDir));

const enc = (s: string) => new TextEncoder().encode(s);

function run(dataDir: string, files: Record<string, Uint8Array>) {
  return extractClientAssets(dataDir, Object.keys(files), (k) => files[k]!);
}

describe("extractClientAssets", () => {
  it("writes nested files byte-identical and returns an absolute path", () => {
    const dir = tmp();
    const bin = new Uint8Array([0, 255, 1, 128, 7]);
    const out = run(dir, {
      "client/index.html": enc("<html></html>"),
      "client/assets/app-1a.js": enc("x"),
      "client/assets/img/logo@2x.bin": bin,
    });
    expect(isAbsolute(out)).toBe(true);
    expect(out).toBe(join(dir, "kapitalist-client"));
    expect(readFileSync(join(out, "index.html"), "utf8")).toBe("<html></html>");
    expect(new Uint8Array(readFileSync(join(out, "assets/img/logo@2x.bin")))).toEqual(bin);
  });

  it("accepts ArrayBuffer assets", () => {
    const dir = tmp();
    const out = extractClientAssets(
      dir,
      ["client/index.html"],
      () => enc("ab").buffer as ArrayBuffer,
    );
    expect(readFileSync(join(out, "index.html"), "utf8")).toBe("ab");
  });

  it("replaces old content on a second call", () => {
    const dir = tmp();
    run(dir, { "client/index.html": enc("1"), "client/old.js": enc("o") });
    const out = run(dir, { "client/index.html": enc("2") });
    expect(readFileSync(join(out, "index.html"), "utf8")).toBe("2");
    expect(existsSync(join(out, "old.js"))).toBe(false);
  });

  it.each([
    "client/../evil.js",
    "client/a/../../evil.js",
    "client//x.js",
    "client/./x.js",
    "client/a\\b.js",
    "client//abs.js",
    "client/sp ace.js",
    "client/a/",
    "client/",
  ])("rejects invalid path %s and writes nothing", (key) => {
    const dir = tmp();
    expect(() => run(dir, { "client/index.html": enc("i"), [key]: enc("x") })).toThrow();
    expect(existsSync(join(dir, "kapitalist-client"))).toBe(false);
    expect(readdirSync(dir)).toEqual([]);
  });

  it("rejects a set without index.html", () => {
    const dir = tmp();
    expect(() => run(dir, { "client/app.js": enc("x") })).toThrow(/index\.html/);
    expect(readdirSync(dir)).toEqual([]);
  });

  it("removes leftover tmp dirs but keeps the DB and unrelated dirs", () => {
    const dir = tmp();
    mkdirSync(join(dir, "kapitalist-client.tmp-abc123"));
    writeFileSync(join(dir, "kapitalist-client.tmp-abc123", "f"), "x");
    mkdirSync(join(dir, "kapitalist-client.tmp-xyz"));
    mkdirSync(join(dir, "other"));
    mkdirSync(join(dir, "client"));
    writeFileSync(join(dir, "kapitalist.db"), "db");
    run(dir, { "client/index.html": enc("i") });
    expect(existsSync(join(dir, "kapitalist-client.tmp-abc123"))).toBe(false);
    expect(existsSync(join(dir, "kapitalist-client.tmp-xyz"))).toBe(true);
    expect(existsSync(join(dir, "other"))).toBe(true);
    expect(readFileSync(join(dir, "kapitalist.db"), "utf8")).toBe("db");
    expect(readdirSync(dir).sort()).toEqual([
      "client",
      "kapitalist-client",
      "kapitalist-client.tmp-xyz",
      "kapitalist.db",
      "other",
    ]);
  });

  it("ignores keys without the client/ prefix", () => {
    const dir = tmp();
    const out = run(dir, {
      "client/index.html": enc("i"),
      "../escape": enc("x"),
      "server/x.js": enc("x"),
    });
    expect(readdirSync(out)).toEqual(["index.html"]);
    expect(readdirSync(dir)).toEqual(["kapitalist-client"]);
  });

  it("creates the data dir if missing", () => {
    const dir = join(tmp(), "a", "b");
    const out = run(dir, { "client/index.html": enc("i") });
    expect(existsSync(join(out, "index.html"))).toBe(true);
  });
});
