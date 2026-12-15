import { mkdirSync, writeFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ROOM_ID_ALPHABET, formatRoomId, normalizeRoomId } from "@kapitalist/shared";
import { generateRoomId, hashToken, newToken } from "./crypto.js";
import { Store } from "./store.js";
import {
  CREATE_CODE,
  type TestServer,
  createRoom,
  joinRoom,
  makeTmpDir,
  post,
  removeDir,
  startServer,
} from "./test-helpers.js";

describe("room ids", () => {
  it("generates 10 000 ids of 6 characters from the alphabet", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 10_000; i++) {
      const id = generateRoomId((x) => seen.has(x));
      expect(id).toHaveLength(6);
      expect([...id].every((c) => ROOM_ID_ALPHABET.includes(c))).toBe(true);
      seen.add(id);
    }
    expect(seen.size).toBe(10_000);
  });

  it("avoids ids that already exist", () => {
    let calls = 0;
    const id = generateRoomId(() => ++calls < 3);
    expect(calls).toBe(3);
    expect(id).toHaveLength(6);
  });

  it("normalizes and formats", () => {
    expect(normalizeRoomId(" k7m-2xq ")).toBe("K7M2XQ");
    expect(formatRoomId("K7M2XQ")).toBe("K7M-2XQ");
  });

  it("generates tokens of 32 bytes (base64url) and hashes them", () => {
    const t = newToken();
    expect(Buffer.from(t, "base64url")).toHaveLength(32);
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hashToken(t)).toMatch(/^[0-9a-f]{64}$/);
    expect(newToken()).not.toBe(t);
  });
});

describe("room http api", () => {
  let dir: string;
  let srv: TestServer;
  beforeEach(async () => {
    dir = makeTmpDir();
    srv = await startServer(`${dir}/db.sqlite`);
  });
  afterEach(async () => {
    await srv.close();
    removeDir(dir);
  });

  it("serves /healthz and noindex headers", async () => {
    const res = await fetch(`${srv.base}/healthz`);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get("x-robots-tag")).toBe("noindex");
    expect((await fetch(`${srv.base}/api/unknown`)).status).toBe(404);
  });

  it("creates a room and stores only the token hash", async () => {
    const res = await post(`${srv.base}/api/rooms`, { createCode: CREATE_CODE, hostName: "Anna" });
    expect(res.status).toBe(201);
    expect(res.body.roomId).toMatch(new RegExp(`^[${ROOM_ID_ALPHABET}]{6}$`));
    expect(res.headers.get("x-robots-tag")).toBe("noindex");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const store = new Store(`${dir}/db.sqlite`);
    const [host] = store.getPlayers(res.body.roomId);
    store.close();
    expect(host?.isHost).toBe(true);
    expect(host?.tokenHash).toBe(hashToken(res.body.playerToken));
    expect(host?.tokenHash).not.toBe(res.body.playerToken);
  });

  it("rejects a wrong create code and blocks the address after repeated failures", async () => {
    await srv.close();
    srv = await startServer(`${dir}/db.sqlite`, { createFailureLimit: 2 });
    const bad = await post(`${srv.base}/api/rooms`, { createCode: "wrong", hostName: "Anna" });
    expect(bad.status).toBe(403);
    expect(bad.body.error.code).toBe("BAD_CREATE_CODE");
    await post(`${srv.base}/api/rooms`, { createCode: "wrong", hostName: "Anna" });
    const blocked = await post(`${srv.base}/api/rooms`, {
      createCode: CREATE_CODE,
      hostName: "Anna",
    });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("RATE_LIMITED");
  });

  it("validates creation input", async () => {
    expect((await post(`${srv.base}/api/rooms`, { createCode: CREATE_CODE })).status).toBe(400);
    expect(
      (await post(`${srv.base}/api/rooms`, { createCode: CREATE_CODE, hostName: "" })).status,
    ).toBe(400);
    const r = await fetch(`${srv.base}/api/rooms`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{oops",
    });
    expect(r.status).toBe(400);
  });

  it("joins with normalized id, enforces unique names, max 6 players and lobby only", async () => {
    const host = await createRoom(srv, "Host");
    const dashed = formatRoomId(host.roomId).toLowerCase();
    const first = await post(`${srv.base}/api/rooms/${dashed}/join`, { name: "Anna" });
    expect(first.status).toBe(200);
    expect(first.body.playerToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(
      (await post(`${srv.base}/api/rooms/${host.roomId}/join`, { name: "anna" })).body.error.code,
    ).toBe("NAME_TAKEN");
    expect(
      (await post(`${srv.base}/api/rooms/${host.roomId}/join`, { name: "host" })).body.error.code,
    ).toBe("NAME_TAKEN");
    expect(
      (await post(`${srv.base}/api/rooms/${host.roomId}/join`, { name: "x".repeat(17) })).status,
    ).toBe(400);
    for (const n of ["B", "C", "D", "E"]) await joinRoom(srv, host.roomId, n);
    const full = await post(`${srv.base}/api/rooms/${host.roomId}/join`, { name: "G" });
    expect(full.status).toBe(409);
    expect(full.body.error.code).toBe("ROOM_FULL");
  });

  it("rejects joining unknown rooms and rooms that have started", async () => {
    expect((await post(`${srv.base}/api/rooms/ZZZZZZ/join`, { name: "A" })).body.error.code).toBe(
      "ROOM_NOT_FOUND",
    );
    expect((await post(`${srv.base}/api/rooms/abc/join`, { name: "A" })).status).toBe(404);
    const host = await createRoom(srv);
    await joinRoom(srv, host.roomId, "Anna");
    const { TestClient } = await import("./test-helpers.js");
    const c = await TestClient.connect(srv, host);
    await c.nextView();
    c.send({ type: "start" });
    await c.nextView((v) => v.status === "playing");
    const late = await post(`${srv.base}/api/rooms/${host.roomId}/join`, { name: "Zed" });
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe("ROOM_NOT_JOINABLE");
    c.close();
  });
});

describe("static client", () => {
  let dir: string;
  let srv: TestServer;
  beforeEach(async () => {
    dir = makeTmpDir();
    mkdirSync(`${dir}/dist`, { recursive: true });
    writeFileSync(`${dir}/dist/index.html`, '<!doctype html><div id="app"></div>');
    srv = await startServer(`${dir}/db.sqlite`, { clientDist: `${dir}/dist` });
  });
  afterEach(async () => {
    await srv.close();
    removeDir(dir);
  });

  it("falls back to index.html for SPA routes, but not for API paths or files", async () => {
    const spa = await fetch(`${srv.base}/r/ABC123`);
    expect(spa.status).toBe(200);
    expect(spa.headers.get("content-type")).toContain("text/html");
    expect(spa.headers.get("cache-control")).toBe("no-cache");
    const host = new URL(srv.base).host;
    expect(spa.headers.get("content-security-policy")).toBe(
      `default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' ws://${host} wss://${host}; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'`,
    );
    expect(spa.headers.get("x-frame-options")).toBe("DENY");
    expect(spa.headers.get("x-content-type-options")).toBe("nosniff");
    expect(spa.headers.get("referrer-policy")).toBe("no-referrer");
    expect(await spa.text()).toContain('id="app"');
    expect((await fetch(`${srv.base}/api/nope`)).status).toBe(404);
    expect((await fetch(`${srv.base}/missing.js`)).status).toBe(404);
  });

  it("does not add CSP directives from a malicious Host header", async () => {
    const res = await srv.app.inject({
      method: "GET",
      url: "/r/ABC123",
      headers: { host: "x;script-src *" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-security-policy"]).toBe(
      "default-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
    );
    expect(res.headers["content-security-policy"]).not.toContain("script-src");
  });

  it("sends no-store on API answers", async () => {
    const res = await post(`${srv.base}/api/rooms`, { createCode: "wrong", hostName: "Anna" });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});
