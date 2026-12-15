import { dirname, join } from "node:path";
import { ConfigError, loadConfig } from "./config.js";
import type { Config } from "./config.js";
import { buildApp, productionLogger } from "./app.js";
import { extractClientAssets } from "./client-assets.js";
import { seaRuntime } from "./sea.js";
import { defaultRandomCode, prepareSeaEnv, seaConfigDefaults } from "./sea-env.js";

/** Prints one generic line (no stack, paths or values); adds a fixed hint only for known safe cases. */
function reportStartupFailure(err: unknown): never {
  const name = err instanceof Error ? err.name : "unknown error";
  let hint = "";
  if (err instanceof Error) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "EADDRINUSE") hint = " Der Port ist bereits belegt.";
    else if (code === "EACCES" || code === "EPERM" || code === "EROFS") {
      hint = " Der Ordner neben dem Programm ist nicht beschreibbar.";
    } else if (err.message.startsWith("unsupported database schema")) {
      hint = " Das Datenbankschema ist veraltet; die Datenbankdatei zurücksetzen.";
    }
  }
  console.error(`Server konnte nicht starten: ${name}.${hint}`);
  process.exit(1);
}

async function main(): Promise<void> {
  const sea = seaRuntime();
  const exeDir = dirname(process.execPath);
  let envFileExists = false;
  let config: Config;
  try {
    if (sea) {
      const prepared = prepareSeaEnv({
        exeDir,
        env: process.env,
        randomCode: defaultRandomCode,
      });
      envFileExists = prepared.existed;
      if (prepared.generated) {
        console.log(
          "Erstell-Code erzeugt und in kapitalist.env neben dem Programm gespeichert (dort nachlesen).",
        );
      }
    }
    config = loadConfig(process.env, sea ? seaConfigDefaults(exeDir) : {});
  } catch (err) {
    const message = err instanceof ConfigError ? err.message : "invalid configuration";
    console.error(
      sea && envFileExists ? `${message}. kapitalist.env neben dem Programm prüfen.` : message,
    );
    process.exit(1);
  }

  const logger = sea ? { ...productionLogger, level: "warn" as const } : productionLogger;
  const clientDist = sea
    ? extractClientAssets(
        config.dbPath === ":memory:" ? join(exeDir, "data") : dirname(config.dbPath),
        sea.getAssetKeys(),
        (key) => sea.getAsset(key),
      )
    : undefined;
  const { app } = await buildApp({
    config,
    logger,
    ...(clientDist !== undefined ? { clientDist } : {}),
  });
  await app.listen({ port: config.port, host: "0.0.0.0" });
  if (sea) {
    console.log(
      `Kapitalist läuft auf Port ${config.port}. Im Browser http://localhost:${config.port} öffnen.`,
    );
  }

  const shutdown = async () => {
    await app.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch(reportStartupFailure);
