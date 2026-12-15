// End-to-end smoke test: build, start the production server on a random port, play with WebSocket
// clients, print the result, stop the server. Plain Node, no shell features.
// The sections live in this folder, one module each; lib.mjs holds what they share.
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import {
  root,
  tmp,
  freePort,
  startServer,
  stopServer,
  hasFailed,
  markFailed,
  serverRunning,
} from "./lib.mjs";
import { buildSection } from "./bundle.mjs";
import { gameSection } from "./game.mjs";
import { estateSection } from "./estate.mjs";
import { auctionSection } from "./auction.mjs";
import { tradeSection } from "./trade.mjs";
import { hostSection } from "./host.mjs";
import { potSection } from "./pot.mjs";
import { httpSection } from "./http.mjs";
import { publicUrlSection } from "./public-url.mjs";

async function main() {
  buildSection();

  const port = await freePort();
  mkdirSync(tmp, { recursive: true });
  const base = `http://127.0.0.1:${port}`;
  await startServer(port, base);
  console.log(`== server up on random port ${port} (production mode, node on dist)`);

  await httpSection(base);

  const post = async (path, body) => {
    const res = await fetch(base + path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  await gameSection({ port, post });
  await estateSection({ port, post });
  await auctionSection({ port, post });
  await tradeSection({ port, post });
  await hostSection({ port, post });
  await potSection({ port, post });
  await publicUrlSection({ port, base, post });
}

try {
  await main();
} catch (err) {
  markFailed();
  console.log(`FAIL ${err.message}`);
} finally {
  if (serverRunning()) await stopServer();
  rmSync(join(root, ".smoke-tmp"), { recursive: true, force: true });
  console.log(hasFailed() ? "== SMOKE FAILED" : "== SMOKE PASSED (server stopped)");
  process.exit(hasFailed() ? 1 : 0);
}
