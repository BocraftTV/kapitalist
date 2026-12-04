// Layout check: starts the built server, renders the real client in headless Chromium at phone and iPad
// sizes and checks overflow, tap targets, dialogs, the dice on phones, the ring on iPads and animations.
// Game screens are fed by answering the WebSocket hello with snapshots built from packages/engine/dist.
// Usage (repo root, after npm run build): npm run layout [-- --shots]   (shots go to .work/layout-shots/)
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import {
  root,
  tmp,
  createCode,
  freePort,
  startServer,
  stopServer,
  check,
  hasFailed,
  markFailed,
  serverRunning,
} from "../smoke/lib.mjs";

const SIZES = [
  [375, 667],
  [390, 844],
  [667, 375],
  [768, 1024],
  [1024, 768],
  [1366, 1024],
];
const withShots = process.argv.includes("--shots");
const shotDir = join(root, ".work", "layout-shots");

// Measures run inside the page: horizontal overflow, small tap targets, dialogs outside the viewport.
function measure() {
  const iw = innerWidth;
  const ih = innerHeight;
  const vis = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none";
  };
  const desc = (el) => {
    const c =
      typeof el.className === "string"
        ? el.className
            .split(" ")
            .filter((x) => x && !x.startsWith("svelte-"))
            .join(".")
        : "";
    const label = el.getAttribute("aria-label");
    return el.tagName.toLowerCase() + (c ? "." + c : "") + (label ? `[${label.slice(0, 30)}]` : "");
  };
  const all = [...document.querySelectorAll("body *")].filter(vis);
  const taps = all.filter((el) => el.matches("button, input, select, summary, a[href]"));
  const dialogs = [...document.querySelectorAll("[role=dialog], [role=alertdialog]")].filter(vis);
  return {
    scrollWidth: document.documentElement.scrollWidth,
    iw,
    smallTaps: taps
      .map((el) => {
        const r = el.getBoundingClientRect();
        const text = (el.textContent || el.value || el.placeholder || "").trim().slice(0, 24);
        return `${desc(el)} "${text}" ${Math.round(r.width)}x${Math.round(r.height)}`;
      })
      .filter((t) => {
        const [w, h] = t.split(" ").at(-1).split("x").map(Number);
        return w < 44 || h < 44;
      }),
    badDialogs: dialogs
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.left < -1 || r.top < -1 || r.right > iw + 1 || r.bottom > ih + 1)
      .map(
        ({ el, r }) =>
          `${desc(el)} L${Math.round(r.left)} T${Math.round(r.top)} R${Math.round(r.right)} B${Math.round(r.bottom)}`,
      ),
  };
}

async function main() {
  if (
    !existsSync(join(root, "apps/server/dist/index.js")) ||
    !existsSync(join(root, "packages/engine/dist/index.js"))
  ) {
    throw new Error("dist missing: run `npm run build` first");
  }
  const { chromium } = createRequire(import.meta.url)("playwright");
  const { buildViews, ROOM } = await import("./states.mjs");
  const views = buildViews();

  mkdirSync(tmp, { recursive: true });
  if (withShots) mkdirSync(shotDir, { recursive: true });
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  await startServer(port, base, { KAPITALIST_PUBLIC_URL: "http://kapitalist.example" });
  console.log(`== server up on random port ${port}`);

  const post = (path, body) =>
    fetch(base + path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }).then((r) => r.json());
  const host = await post("/api/rooms", { createCode, hostName: "Anna" });
  for (const n of ["Benedikt", "Clara", "Dominika-Lou"])
    await post(`/api/rooms/${host.roomId}/join`, { name: n });

  const browser = await chromium.launch();
  try {
    // Opens a page; with `view` the WebSocket hello is answered with that snapshot (handle in page.mockWs).
    async function newPage(w, h, view, reducedMotion = "no-preference") {
      const ctx = await browser.newContext({
        viewport: { width: w, height: h },
        deviceScaleFactor: 1,
        hasTouch: true,
        reducedMotion,
      });
      const page = await ctx.newPage();
      if (view) {
        await page.routeWebSocket(/\/ws$/, (ws) => {
          page.mockWs = ws;
          ws.onMessage((m) => {
            if (JSON.parse(String(m)).type === "hello")
              ws.send(JSON.stringify({ type: "snapshot", view }));
          });
        });
        await page.addInitScript(
          ([room, pid]) =>
            localStorage.setItem(
              `kapitalist:room:${room}`,
              JSON.stringify({ playerId: pid, token: "x".repeat(43) }),
            ),
          [ROOM, view.you.playerId],
        );
      }
      return { ctx, page };
    }

    async function openGame(w, h, view, reducedMotion) {
      const r = await newPage(w, h, view, reducedMotion);
      await r.page.goto(`${base}/r/${ROOM}`);
      await r.page.waitForSelector("main");
      await r.page.waitForTimeout(250);
      return r;
    }

    // Entry animations (sheets pop, panels slide) scale or move boxes while they run; measure only the settled
    // layout. Waits for every finite animation, at most 2 s (the longest one is 1.2 s).
    async function settle(page) {
      await page.evaluate(() =>
        Promise.race([
          Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))),
          new Promise((resolve) => setTimeout(resolve, 2000)),
        ]),
      );
    }

    // Checks 1 to 3 on one rendered screen: one line per screen and size.
    async function audit(page, name, w, h) {
      await settle(page);
      const m = await page.evaluate(measure);
      const problems = [];
      if (m.scrollWidth > m.iw) problems.push(`scrollWidth ${m.scrollWidth} > ${m.iw}`);
      if (m.smallTaps.length > 0)
        problems.push(`taps < 44px: ${m.smallTaps.slice(0, 6).join("; ")}`);
      if (m.badDialogs.length > 0)
        problems.push(`dialog outside viewport: ${m.badDialogs.join("; ")}`);
      check(
        problems.length === 0,
        `${name}@${w}x${h}: no overflow, taps >= 44px, dialogs inside${problems.length ? " | " + problems.join(" | ") : ""}`,
      );
      if (withShots) await page.screenshot({ path: join(shotDir, `${name}_${w}x${h}.png`) });
    }

    async function mocked(name, view, w, h, prep) {
      const { ctx, page } = await openGame(w, h, view);
      if (prep) await prep(page);
      await page.waitForTimeout(150);
      await audit(page, name, w, h);
      await ctx.close();
    }

    for (const [w, h] of SIZES) {
      {
        const { ctx, page } = await newPage(w, h);
        await page.goto(base + "/");
        await page.waitForSelector("main");
        await audit(page, "start", w, h);
        await ctx.close();
      }
      {
        const { ctx, page } = await newPage(w, h);
        await page.addInitScript(
          ([room, id]) => localStorage.setItem(`kapitalist:room:${room}`, JSON.stringify(id)),
          [host.roomId, { playerId: host.playerId, token: host.playerToken }],
        );
        await page.goto(`${base}/r/${host.roomId}`);
        await page.waitForSelector(".lobby");
        await page.waitForTimeout(150);
        await audit(page, "lobby", w, h);
        const big = page.getByRole("button", { name: "Groß anzeigen" });
        if (await big.count()) {
          await big.click();
          await page.waitForTimeout(150);
          await audit(page, "lobby-qr", w, h);
        }
        await ctx.close();
      }
      await mocked("game", views.game, w, h);
      await mocked("game-roll", views.walkBefore, w, h);
      await mocked("property", views.property, w, h, async (p) => {
        await p.locator("details.estate").evaluate((d) => (d.open = true));
      });
      await mocked("buy", views.buy, w, h);
      await mocked("auction", views.auction, w, h, async (p) => {
        await p.getByLabel("Gebot").fill("135");
      });
      await mocked("trade-dialog", views.trade, w, h, async (p) => {
        await p
          .getByRole("button", { name: /handel/i })
          .first()
          .click();
        await p.locator("[role=dialog] button", { hasText: "Benedikt" }).click();
        const sides = p.locator("fieldset.side");
        await sides.nth(0).locator("button.square").nth(0).click();
        await sides.nth(1).locator("button.square").nth(0).click();
        await sides.nth(0).locator("input").fill("150");
      });
      await mocked("trade-offer", views.offer, w, h);
      await mocked("trade-offer-proposer", views.offerProposer, w, h);
      await mocked("debt", views.debt, w, h);
      await mocked("debt-confirm", views.debt, w, h, async (p) => {
        await p.getByRole("button", { name: "Bankrott erklären" }).click();
      });
      await mocked("card", views.card, w, h);
      await mocked("gameover", views.over, w, h);
      await mocked("room-ended", views.ended, w, h);
    }

    // Check 4: phone, dice button reachable at scroll top and bottom; zoom toggle on phones only.
    {
      const zoom = (p) => p.getByRole("button", { name: /Ganzes Brett|Heranzoomen/ });
      const { ctx, page } = await openGame(375, 667, views.walkBefore);
      const dice = async () => {
        const btns = await page.getByRole("button", { name: "Würfeln" }).all();
        for (const b of btns) {
          const r = await b.boundingBox();
          if (r && r.y >= 0 && r.y + r.height <= 667 && r.x >= 0 && r.x + r.width <= 375)
            return true;
        }
        return false;
      };
      await page.evaluate(() => scrollTo(0, 0));
      check(await dice(), "375x667: Würfeln in viewport at scroll top");
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(100);
      check(await dice(), "375x667: Würfeln in viewport after scrolling to bottom");
      check(await zoom(page).first().isVisible(), "375x667: zoom toggle present");
      await ctx.close();
      const wide = await openGame(768, 1024, views.walkBefore);
      check(
        !(await zoom(wide.page)
          .first()
          .isVisible()
          .catch(() => false)),
        "768x1024: zoom toggle absent",
      );
      await wide.ctx.close();
    }

    // Check 5: iPad sizes, ring inside the viewport; landscape legend right of the ring.
    for (const [w, h] of [
      [768, 1024],
      [1024, 768],
    ]) {
      const { ctx, page } = await openGame(w, h, views.walkBefore);
      await settle(page);
      const g = await page.evaluate(() => {
        const rect = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
        };
        return { ring: rect(".ring"), legend: rect(".legend"), iw: innerWidth, ih: innerHeight };
      });
      const r = g.ring;
      const inside =
        r !== null && r.left >= 0 && r.top >= 0 && r.right <= g.iw + 1 && r.bottom <= g.ih + 1;
      check(
        inside,
        `${w}x${h}: ring inside viewport${r ? ` (${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)})` : " (no .ring)"}`,
      );
      if (w === 1024) {
        check(
          g.legend !== null && r !== null && g.legend.left >= r.right - 1,
          `${w}x${h}: legend left edge >= ring right edge${g.legend && r ? ` (${Math.round(g.legend.left)} vs ${Math.round(r.right)})` : ""}`,
        );
      }
      await ctx.close();
    }

    // Checks 6 and 7: animations after a snapshot in which a token moved.
    async function transformAnimations(reducedMotion) {
      const { ctx, page } = await openGame(768, 1024, views.walkBefore, reducedMotion);
      page.mockWs.send(JSON.stringify({ type: "snapshot", view: views.walkAfter }));
      await page.waitForTimeout(60);
      const found = await page.evaluate(() => {
        const anims = document.getAnimations();
        return {
          total: anims.length,
          transform: anims.filter((a) =>
            (a.effect?.getKeyframes?.() ?? []).some((k) =>
              Object.keys(k).some(
                (p) => p === "transform" || p === "translate" || p === "scale" || p === "rotate",
              ),
            ),
          ).length,
        };
      });
      await ctx.close();
      return found;
    }
    const reduced = await transformAnimations("reduce");
    check(
      reduced.transform === 0,
      `reduced motion: no transform animation after a move (${reduced.transform} of ${reduced.total})`,
    );
    const normal = await transformAnimations("no-preference");
    check(
      normal.transform > 0,
      `motion allowed: transform animation runs after a move (${normal.transform} of ${normal.total})`,
    );
  } finally {
    await browser.close();
  }
}

try {
  await main();
} catch (err) {
  markFailed();
  console.log(`FAIL ${err.message}`);
} finally {
  if (serverRunning()) await stopServer();
  rmSync(tmp, { recursive: true, force: true });
  console.log(hasFailed() ? "== LAYOUT CHECK FAILED" : "== LAYOUT CHECK PASSED (server stopped)");
  process.exit(hasFailed() ? 1 : 0);
}
