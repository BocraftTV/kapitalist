// Build and the checks of the client bundle.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { root, check } from "./lib.mjs";

function bundleChecks(bundle, assetsDir) {
  const allowedHosts = new Set(["www.w3.org", "svelte.dev", "json-schema.org"]);
  const urls = [...bundle.matchAll(/https?:\/\/([A-Za-z0-9.-]+)/g)].map((m) => m[1]);
  const foreign = [...new Set(urls.filter((h) => !allowedHosts.has(h)))];
  const others = readdirSync(assetsDir)
    .filter((f) => !f.endsWith(".js"))
    .map((f) => readFileSync(join(assetsDir, f), "utf8"))
    .concat(readFileSync(join(root, "apps/client/dist/index.html"), "utf8"))
    .join("\n");
  const plain = /https?:\/\/|@import|\/\/fonts\./.test(others);
  check(
    foreign.length === 0 && !plain,
    `client bundle makes no external request (${foreign.join(", ") || "no foreign host"}; HTML/CSS ${plain ? "have URLs" : "have no URLs"})`,
  );
  // No webfonts, imports or SVG filters; the script bundle may name http(s) only for the namespaces above.
  const inJs = ["fonts.", "@import", "feGaussianBlur", "feDropShadow"].filter((n) =>
    bundle.includes(n),
  );
  check(
    inJs.length === 0,
    `client bundle has no font service, @import or SVG filter (${inJs.join(", ") || "none found"})`,
  );
  const assets = readdirSync(assetsDir).map((f) => readFileSync(join(assetsDir, f)));
  const raw = assets.reduce((n, b) => n + b.length, 0);
  const zipped = assets.reduce((n, b) => n + gzipSync(b).length, 0);
  console.log(
    `info client assets: ${(raw / 1024).toFixed(1)} KB raw, ${(zipped / 1024).toFixed(1)} KB gzip`,
  );
}

/** Builds the client once more with source maps into a temp dir: from the engine only board data may be bundled. */
function sourceMapCheck() {
  const out = mkdtempSync(join(tmpdir(), "kapitalist-smoke-"));
  try {
    const r = spawnSync("npx", ["vite", "build", "--outDir", out, "--emptyOutDir", "--sourcemap"], {
      cwd: join(root, "apps/client"),
      stdio: "pipe",
      encoding: "utf8",
    });
    if (r.status !== 0) {
      console.log(r.stdout, r.stderr);
      throw new Error("sourcemap build failed");
    }
    const assets = join(out, "assets");
    const allowed =
      /^(board-data\.ts|boards\/[\w-]+\.board\.ts|boards\/[\w-]+\.card-texts\.ts|board\/types\.ts|boards\/registry\.ts)$/;
    const bad = new Set();
    let count = 0;
    for (const f of readdirSync(assets).filter((n) => n.endsWith(".map"))) {
      const map = JSON.parse(readFileSync(join(assets, f), "utf8"));
      for (const src of map.sources) {
        const m = /packages\/engine\/src\/(.*)$/.exec(src.replaceAll("\\", "/"));
        if (!m) continue;
        count += 1;
        if (!allowed.test(m[1])) bad.add(m[1]);
      }
    }
    check(
      count > 0 && bad.size === 0,
      `client bundle contains only engine board data (${count} engine sources; unexpected: ${[...bad].join(", ") || "none"})`,
    );
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

/** Builds everything and checks the client bundle: no engine logic, no deck data, no external requests. */
export function buildSection() {
  console.log("== build");
  const build = spawnSync("npm", ["run", "build"], { cwd: root, stdio: "pipe", encoding: "utf8" });
  if (build.status !== 0) {
    console.log(build.stdout, build.stderr);
    throw new Error("build failed");
  }
  console.log("ok   npm run build");

  const assetsDir = join(root, "apps/client/dist/assets");
  const bundle = readdirSync(assetsDir)
    .filter((f) => f.endsWith(".js"))
    .map((f) => readFileSync(join(assetsDir, f), "utf8"))
    .join("\n");
  // Identifiers (applyAction, viewFor, START_MONEY, ...) are mangled by the minifier and would give false
  // confidence, so only string literals, object keys and the source map are checked.
  const leaked = [
    // Card deck definitions are the only source of this object-literal shape (the shared zod schema
    // writes `effect:<schema>`, not `effect:{type:"`).
    /effect:\{type:["'`]/.test(bundle) ? "card effect data" : null,
    // String literals only present in engine rule code or deck data.
    ...[
      "dice rng: sequence exhausted",
      "testbrettDecks",
      "lindenhafenDecks",
      "testhafenDecks",
      "Hafenkarten",
      "Testkarten",
    ].filter((n) => bundle.includes(n)),
  ].filter(Boolean);
  check(
    leaked.length === 0,
    `client bundle contains no deck data or engine rule literals (${leaked.join(", ") || "none found"})`,
  );
  sourceMapCheck();
  bundleChecks(bundle, assetsDir);
}
