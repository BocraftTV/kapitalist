// Build and the checks of the client bundle.
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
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
  const leaked = [
    "applyAction",
    "applyHostAction",
    "createGame",
    "viewFor",
    "validateBoard",
    "validateDecks",
    "acceptStoredState",
    "nextTurn",
    "defaultRules",
    "STATE_VERSION",
    "moveAndResolve",
    "rentFor",
    "START_MONEY",
    "JAIL_FEE",
    "START_BONUS",
    "MAX_JAIL_ATTEMPTS",
    "MAX_DOUBLES",
    "sendToJail",
    "alivePlayers",
    "playRandomGame",
    "transferBankruptcy",
    "bankruptAndPass",
    "appendLog",
    "liquidationValue",
    "HOUSE_SUPPLY",
    "MORTGAGE_INTEREST_PERCENT",
    "startNextAuction",
    "releaseJailCards",
    "AUCTION_MIN_BID",
    // String literals survive minification, unlike the names above.
    "dice rng: sequence exhausted",
    // The board names its deck id, so the id alone is fine; the deck definition is not.
    "testbrettDecks",
    "lindenhafenDecks",
    "Testkarten",
  ].filter((n) => bundle.includes(n));
  check(
    leaked.length === 0,
    `client bundle contains no engine logic or deck data (${leaked.join(", ") || "none found"})`,
  );
  bundleChecks(bundle, assetsDir);
}
