import { ConfigError, loadConfig } from "./config.js";
import { buildApp, productionLogger } from "./app.js";

let config;
try {
  config = loadConfig(process.env);
} catch (err) {
  console.error(err instanceof ConfigError ? err.message : "invalid configuration");
  process.exit(1);
}

/** Prints one generic line (no stack, paths or values); adds a fixed hint only for known safe cases. */
function reportStartupFailure(err: unknown): never {
  const name = err instanceof Error ? err.name : "unknown error";
  let hint = "";
  if (err instanceof Error) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "EADDRINUSE") hint = " Der Port ist bereits belegt.";
    else if (err.message.startsWith("unsupported database schema")) {
      hint = " Das Datenbankschema ist veraltet; die Datenbankdatei zurücksetzen.";
    }
  }
  console.error(`Server konnte nicht starten: ${name}.${hint}`);
  process.exit(1);
}

let app;
try {
  ({ app } = await buildApp({ config, logger: productionLogger }));
  await app.listen({ port: config.port, host: "0.0.0.0" });
} catch (err) {
  reportStartupFailure(err);
}

const shutdown = async () => {
  await app.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
