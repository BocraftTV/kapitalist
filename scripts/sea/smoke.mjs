// SEA smoke test: runs the built single executable in a fresh temp dir and checks
// first-run setup, serving, the WebSocket, and a second start. Usage: node scripts/sea/smoke.mjs [--exe <path>]
import { spawn } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { createServer } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const win = process.platform === "win32";
const exeName = win ? "kapitalist.exe" : "kapitalist";
let failed = false;
let child;
let output = "";

const check = (ok, label) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}`);
  if (!ok) failed = true;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findExe() {
  const i = process.argv.indexOf("--exe");
  if (i !== -1) {
    const given = process.argv[i + 1];
    if (!given) throw new Error("--exe needs a path");
    return path.resolve(given);
  }
  const out = path.join(root, ".sea", "out");
  const found = existsSync(out)
    ? readdirSync(out)
        .filter((d) => d.startsWith("kapitalist-"))
        .map((d) => path.join(out, d, exeName))
        .filter((f) => existsSync(f))
    : [];
  if (found.length !== 1)
    throw new Error(`expected exactly one executable in .sea/out, found ${found.length}`);
  return found[0];
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

function start(exe, cwd, port) {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (!k.startsWith("KAPITALIST_")) env[k] = v;
  }
  env.PORT = String(port);
  output = "";
  child = spawn(exe, [], { cwd, env, stdio: "pipe" });
  child.stdout.on("data", (d) => (output += d));
  child.stderr.on("data", (d) => (output += d));
  child.exited = new Promise((resolve) => child.once("exit", resolve));
}

async function waitHealthy(port) {
  const end = Date.now() + 60_000;
  while (Date.now() < end) {
    if (child.exitCode !== null) throw new Error("server exited before becoming healthy");
    try {
      const res = await fetch(`http://127.0.0.1:${port}/healthz`);
      if (res.status === 200 && (await res.json()).ok === true) return;
    } catch {
      // not up yet
    }
    await sleep(250);
  }
  throw new Error("server did not become healthy within 60 s");
}

async function stop() {
  if (!child || child.exitCode !== null) return;
  child.kill();
  const timer = setTimeout(() => child.kill("SIGKILL"), 5000);
  await child.exited;
  clearTimeout(timer);
}

function wsSnapshot(port, roomId, token) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const timer = setTimeout(() => {
      ws.close();
      resolve(false);
    }, 5000);
    ws.onopen = () => ws.send(JSON.stringify({ type: "hello", roomId, token }));
    ws.onmessage = (ev) => {
      if (JSON.parse(String(ev.data)).type === "snapshot") {
        clearTimeout(timer);
        ws.close();
        resolve(true);
      }
    };
    ws.onerror = () => {
      clearTimeout(timer);
      resolve(false);
    };
  });
}

let dir;
try {
  const exe = findExe();
  dir = mkdtempSync(path.join(os.tmpdir(), "kapitalist-sea-"));
  const target = path.join(dir, exeName);
  copyFileSync(exe, target);
  if (!win) chmodSync(target, 0o755);
  const envFile = path.join(dir, "kapitalist.env");

  console.log("== run 1: first start");
  const port = await freePort();
  start(target, dir, port);
  await waitHealthy(port);
  const base = `http://127.0.0.1:${port}`;

  check(existsSync(envFile), "kapitalist.env exists");
  const envBytes = existsSync(envFile) ? readFileSync(envFile) : Buffer.alloc(0);
  const code = /^KAPITALIST_CREATE_CODE=(.*)$/m.exec(envBytes.toString("utf8"))?.[1]?.trim() ?? "";
  check(code.length >= 8, "kapitalist.env holds a create code of at least 8 characters");
  check(code.length > 0 && !output.includes(code), "output does not leak the code");
  check(!output.includes("ExperimentalWarning"), "no ExperimentalWarning in output");

  const home = await fetch(`${base}/`);
  const html = await home.text();
  check(
    home.status === 200 &&
      (home.headers.get("content-type") ?? "").includes("text/html") &&
      html.includes('id="app"'),
    "GET / serves the client",
  );
  const asset = /\/assets\/[^"'\s]+\.js/.exec(html)?.[0];
  const assetRes = asset ? await fetch(base + asset) : undefined;
  check(
    assetRes?.status === 200 && (assetRes.headers.get("cache-control") ?? "").includes("immutable"),
    "first /assets/*.js is served with immutable caching",
  );
  await assetRes?.arrayBuffer();

  const created = await fetch(`${base}/api/rooms`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ createCode: code, hostName: "Hanna" }),
  });
  const body = created.status === 201 ? await created.json() : {};
  check(created.status === 201, "POST /api/rooms with the generated code returns 201");
  check(
    await wsSnapshot(port, body.roomId, body.playerToken),
    "WebSocket hello receives a snapshot",
  );

  check(existsSync(path.join(dir, "data", "kapitalist.db")), "data/kapitalist.db exists");
  check(
    existsSync(path.join(dir, "data", "kapitalist-client", "index.html")),
    "data/kapitalist-client/index.html exists",
  );
  await stop();

  console.log("== run 2: second start");
  start(target, dir, port);
  await waitHealthy(port);
  const again = existsSync(envFile) ? readFileSync(envFile) : Buffer.alloc(1);
  check(again.equals(envBytes), "kapitalist.env is byte-identical after the second start");
  await stop();
} catch (err) {
  console.log(`FAIL ${err instanceof Error ? err.message : "unexpected error"}`);
  failed = true;
} finally {
  try {
    await stop();
  } catch {
    // already gone
  }
  if (dir) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  console.log(failed ? "== SEA SMOKE FAILED" : "== SEA SMOKE PASSED");
  process.exit(failed ? 1 : 0);
}
