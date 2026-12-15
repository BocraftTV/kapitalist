import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultRandomCode, prepareSeaEnv, seaConfigDefaults } from "./sea-env.js";
import { loadConfig } from "./config.js";
import { makeTmpDir, removeDir } from "./test-helpers.js";

const CODE = "generated-code-abc123";
let dir: string;
beforeEach(() => {
  dir = makeTmpDir();
});
afterEach(() => {
  removeDir(dir);
  vi.restoreAllMocks();
});

describe("prepareSeaEnv", () => {
  it("creates the file with a generated code and returns no code", () => {
    const env: NodeJS.ProcessEnv = {};
    const out = vi.spyOn(console, "log");
    const err = vi.spyOn(console, "error");
    const res = prepareSeaEnv({ exeDir: dir, env, randomCode: () => CODE });
    expect(res).toEqual({ envFile: join(dir, "kapitalist.env"), existed: false, generated: true });
    expect(JSON.stringify(res)).not.toContain(CODE);
    expect(readFileSync(res.envFile, "utf8")).toContain(`KAPITALIST_CREATE_CODE=${CODE}`);
    expect(env["KAPITALIST_CREATE_CODE"]).toBe(CODE);
    expect(out).not.toHaveBeenCalled();
    expect(err).not.toHaveBeenCalled();
    if (process.platform !== "win32") expect(statSync(res.envFile).mode & 0o777).toBe(0o600);
  });
  it("loads the code on the second run and leaves the file unchanged", () => {
    prepareSeaEnv({ exeDir: dir, env: {}, randomCode: () => CODE });
    const file = join(dir, "kapitalist.env");
    const before = readFileSync(file);
    const env: NodeJS.ProcessEnv = {};
    const res = prepareSeaEnv({ exeDir: dir, env, randomCode: () => "other-code-99999" });
    expect(res).toMatchObject({ existed: true, generated: false });
    expect(env["KAPITALIST_CREATE_CODE"]).toBe(CODE);
    expect(readFileSync(file).equals(before)).toBe(true);
  });
  it("does not touch an existing file without a code", () => {
    const file = join(dir, "kapitalist.env");
    writeFileSync(file, "PORT=4000\n");
    const env: NodeJS.ProcessEnv = {};
    const res = prepareSeaEnv({ exeDir: dir, env, randomCode: () => CODE });
    expect(res.generated).toBe(false);
    expect(readFileSync(file, "utf8")).toBe("PORT=4000\n");
    expect(env["PORT"]).toBe("4000");
    expect(env["KAPITALIST_CREATE_CODE"]).toBeUndefined();
  });
  it("lets the real environment win, but treats empty values as unset", () => {
    writeFileSync(join(dir, "kapitalist.env"), "KAPITALIST_CREATE_CODE=from-file-1\nPORT=4000\n");
    const env: NodeJS.ProcessEnv = { PORT: "5000", KAPITALIST_CREATE_CODE: "" };
    prepareSeaEnv({ exeDir: dir, env, randomCode: () => CODE });
    expect(env["PORT"]).toBe("5000");
    expect(env["KAPITALIST_CREATE_CODE"]).toBe("from-file-1");
  });
  it("generates a code when the env value is empty and no file exists", () => {
    const env: NodeJS.ProcessEnv = { KAPITALIST_CREATE_CODE: "" };
    expect(prepareSeaEnv({ exeDir: dir, env, randomCode: () => CODE }).generated).toBe(true);
    expect(env["KAPITALIST_CREATE_CODE"]).toBe(CODE);
  });
  it("does not generate when the environment already has a code", () => {
    const env: NodeJS.ProcessEnv = { KAPITALIST_CREATE_CODE: "from-env-123" };
    const res = prepareSeaEnv({ exeDir: dir, env, randomCode: () => CODE });
    expect(res).toMatchObject({ existed: false, generated: false });
  });
  it("reports a write failure without values", () => {
    const missing = join(dir, "nope", "deeper");
    expect(() => prepareSeaEnv({ exeDir: missing, env: {}, randomCode: () => CODE })).toThrow(
      /could not write kapitalist.env/,
    );
  });
});

describe("helpers", () => {
  it("builds defaults next to the executable", () => {
    mkdirSync(dir, { recursive: true });
    expect(seaConfigDefaults(dir)).toEqual({
      defaultDbPath: join(dir, "data", "kapitalist.db"),
      baseDir: dir,
    });
  });
  it("generates codes long enough for loadConfig", () => {
    const code = defaultRandomCode();
    expect(code.length).toBeGreaterThanOrEqual(8);
    expect(() => loadConfig({ KAPITALIST_CREATE_CODE: code })).not.toThrow();
  });
});
