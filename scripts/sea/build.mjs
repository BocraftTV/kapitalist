// Builds the standalone server executable (Node SEA) and its release archive.
// Usage: npm run build && npm run sea. Output: .sea/out/<name>/ and .sea/dist/<name>.(tar.gz|zip).
import { build } from "esbuild";
import { inject } from "postject";
import { isBuiltin } from "node:module";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const seaDir = join(root, ".sea");
const buildDir = join(seaDir, "build");
const clientDist = join(root, "apps", "client", "dist");
const isWin = process.platform === "win32";
const isMac = process.platform === "darwin";

const OS_NAMES = { darwin: "macos", linux: "linux", win32: "windows" };
const ARCH_NAMES = { x64: "amd64", arm64: "arm64" };
const FUSE = "NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2";
const ALLOWED_EXTERNALS = new Set(["bufferutil", "utf-8-validate"]);

function fail(message) {
  console.error(`Fehler: ${message}`);
  process.exit(1);
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { shell: false, encoding: "utf8", ...options });
  if (result.error) fail(`${command} konnte nicht gestartet werden: ${result.error.message}`);
  if (result.status !== 0) {
    fail(`${command} ${args.join(" ")} endete mit Status ${result.status}\n${result.stderr ?? ""}`);
  }
  return result;
}

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

function rmAll(path) {
  rmSync(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else if (entry.isFile()) files.push(full);
  }
  return files;
}

// 1. Preflight
const nodeVersion = readFileSync(join(root, ".node-version"), "utf8").trim();
if (process.version !== `v${nodeVersion}`) {
  fail(`Node ${nodeVersion} erforderlich (.node-version), gefunden ${process.version}.`);
}
const osName = OS_NAMES[process.platform];
const archName = ARCH_NAMES[process.arch];
if (!osName || !archName)
  fail(`Plattform ${process.platform}/${process.arch} wird nicht unterstützt.`);
if (!existsSync(join(clientDist, "index.html"))) {
  fail("apps/client/dist fehlt: erst `npm run build` ausführen.");
}
const name = `kapitalist-${osName}-${archName}`;
const outDir = join(seaDir, "out", name);
const distDir = join(seaDir, "dist");
const exePath = join(outDir, isWin ? "kapitalist.exe" : "kapitalist");

rmAll(buildDir);
rmAll(outDir);
mkdirSync(buildDir, { recursive: true });
mkdirSync(outDir, { recursive: true });
mkdirSync(distDir, { recursive: true });
for (const file of readdirSync(distDir)) {
  if (file.startsWith(`${name}.`)) rmAll(join(distDir, file));
}

// 2. Bundle
const bundlePath = join(buildDir, "server.cjs");
const result = await build({
  entryPoints: [join(root, "apps", "server", "src", "index.ts")],
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node24",
  conditions: ["kapitalist-source"],
  tsconfig: join(root, "apps", "server", "tsconfig.json"),
  external: [...ALLOWED_EXTERNALS],
  define: { "import.meta.url": "__kapitalistImportMetaUrl" },
  banner: {
    js: 'var __kapitalistImportMetaUrl = require("node:url").pathToFileURL(typeof __filename === "string" ? __filename : process.execPath).href;',
  },
  metafile: true,
  legalComments: "eof",
  logLevel: "warning",
  outfile: bundlePath,
});

const metaOutput = Object.values(result.metafile.outputs)[0];
const badExternals = new Set();
for (const entry of metaOutput.imports) {
  if (!entry.external) continue;
  const path = entry.path;
  if (isBuiltin(path) || ALLOWED_EXTERNALS.has(path)) continue;
  badExternals.add(path);
}
if (badExternals.size > 0) {
  fail(`Bundle hat nicht eingebundene Abhängigkeiten: ${[...badExternals].join(", ")}`);
}
console.log(`Bundle: ${mb(statSync(bundlePath).size)}`);

// 3. SEA config with assets
const assets = {};
for (const file of walk(clientDist).sort()) {
  const rel = relative(clientDist, file).split(sep).join("/");
  assets[`client/${rel}`] = file;
}
const seaConfigPath = join(buildDir, "sea-config.json");
const blobPath = join(buildDir, "sea-prep.blob");
writeFileSync(
  seaConfigPath,
  JSON.stringify(
    {
      main: bundlePath,
      output: blobPath,
      disableExperimentalSEAWarning: true,
      useSnapshot: false,
      useCodeCache: false,
      assets,
    },
    null,
    2,
  ),
);

// 4. Blob
run(process.execPath, ["--experimental-sea-config", seaConfigPath], { cwd: root });

// 5. Inject into a copy of the running Node binary
copyFileSync(process.execPath, exePath);
if (isMac) run("codesign", ["--remove-signature", exePath]);
// postject prints harmless "Can't find string offset for section name" messages on Linux.
await inject(exePath, "NODE_SEA_BLOB", readFileSync(blobPath), {
  sentinelFuse: FUSE,
  ...(isMac ? { machoSegmentName: "NODE_SEA" } : {}),
});
if (isMac) run("codesign", ["--sign", "-", exePath]);
if (!isWin) chmodSync(exePath, 0o755);

// 6. Third-party notices
function findNodeLicense() {
  const dir = dirname(process.execPath);
  const candidates = [
    join(dir, "LICENSE"),
    join(dir, "..", "LICENSE"),
    join(dir, "..", "share", "doc", "node", "LICENSE"),
    join(dir, "..", "..", "share", "doc", "node", "LICENSE"),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return readFileSync(candidate, "utf8");
  }
  return fail(
    `Node-LICENSE nicht gefunden (gesucht relativ zu ${process.execPath}):\n${candidates.join("\n")}`,
  );
}

function packageRootOf(inputPath) {
  const parts = inputPath.split("/");
  const idx = parts.lastIndexOf("node_modules");
  if (idx < 0 || idx + 1 >= parts.length) return null;
  const take = parts[idx + 1].startsWith("@") ? 2 : 1;
  return join(root, ...parts.slice(0, idx + 1 + take));
}

const packageDirs = new Set();
for (const input of Object.keys(result.metafile.inputs)) {
  const dir = packageRootOf(input);
  if (dir && existsSync(join(dir, "package.json"))) packageDirs.add(dir);
}
const sections = [];
for (const dir of [...packageDirs].sort()) {
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const file = readdirSync(dir).find((f) => /^(licen[cs]e|copying)(\..*)?$/i.test(f));
  const text = file
    ? readFileSync(join(dir, file), "utf8").trim()
    : `License: ${typeof pkg.license === "string" ? pkg.license : JSON.stringify(pkg.license ?? "unknown")}`;
  sections.push(`${pkg.name}@${pkg.version}\n\n${text}`);
}
const rule = "\n\n" + "=".repeat(72) + "\n\n";
writeFileSync(
  join(outDir, "THIRD-PARTY-NOTICES.txt"),
  `Node.js ${process.version}\n\n${findNodeLicense().trim()}${rule}${sections.join(rule)}\n`,
);

// 7. Archive
const archive = isWin ? `${name}.zip` : `${name}.tar.gz`;
const tarArgs = isWin
  ? ["-a", "-cf", join(distDir, archive), name]
  : ["-czf", join(distDir, archive), name];
run("tar", tarArgs, { cwd: join(seaDir, "out") });

console.log(`Programm: ${exePath} (${mb(statSync(exePath).size)})`);
console.log(`Archiv:   ${join(distDir, archive)} (${mb(statSync(join(distDir, archive)).size)})`);
console.log(`Pakete in den Hinweisen: ${packageDirs.size}`);
