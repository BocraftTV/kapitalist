// Extracts the client bundle embedded in a single-file build to disk so that
// @fastify/static can serve it. Pure file-system logic; must not import node:sea
// (the caller passes the asset keys and a getAsset function).
//
// Key contract: every client file is stored as `client/<posix path relative to
// apps/client/dist>` (written by scripts/sea/build.mjs). `client/index.html` is required.
import { mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { dirname, join, resolve } from "node:path";

export const CLIENT_ASSET_PREFIX = "client/";

const SEGMENT = /^[A-Za-z0-9._@-]+$/;
const LEFTOVER = /^kapitalist-client\.tmp-[0-9a-f]+$/;

function validateRelPath(rel: string): string[] {
  if (rel.startsWith("/") || rel.includes("\\"))
    throw new Error(`invalid client asset path: ${rel}`);
  const segments = rel.split("/");
  for (const s of segments) {
    if (s === "" || s === "." || s === ".." || !SEGMENT.test(s)) {
      throw new Error(`invalid client asset path: ${rel}`);
    }
  }
  return segments;
}

/** Writes all `client/...` assets to `<dataDir>/kapitalist-client` and returns that absolute path. */
export function extractClientAssets(
  dataDir: string,
  keys: readonly string[],
  getAsset: (key: string) => ArrayBuffer | Uint8Array,
): string {
  const entries: { key: string; segments: string[] }[] = [];
  for (const key of keys) {
    if (!key.startsWith(CLIENT_ASSET_PREFIX)) continue;
    entries.push({ key, segments: validateRelPath(key.slice(CLIENT_ASSET_PREFIX.length)) });
  }
  if (!entries.some((e) => e.segments.length === 1 && e.segments[0] === "index.html")) {
    throw new Error("client assets are missing index.html");
  }

  const root = resolve(dataDir);
  mkdirSync(root, { recursive: true });
  const target = join(root, "kapitalist-client");
  const tmp = join(root, `kapitalist-client.tmp-${randomBytes(6).toString("hex")}`);
  mkdirSync(tmp);
  for (const { key, segments } of entries) {
    const file = join(tmp, ...segments);
    mkdirSync(dirname(file), { recursive: true });
    const data = getAsset(key);
    writeFileSync(file, data instanceof Uint8Array ? data : new Uint8Array(data));
  }

  rmSync(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  renameSync(tmp, target);

  for (const name of readdirSync(root)) {
    if (LEFTOVER.test(name)) {
      rmSync(join(root, name), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
  return target;
}
