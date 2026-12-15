import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { ConfigError } from "./config.js";

export interface SeaEnvResult {
  envFile: string;
  existed: boolean;
  generated: boolean;
}

/**
 * Loads `kapitalist.env` next to the executable into `env` (the real environment wins; empty values count as unset).
 * If no create code exists and the file is missing, writes a new file with a generated code. The code is never
 * returned or printed. An existing file is never modified.
 */
export function prepareSeaEnv(opts: {
  exeDir: string;
  env: NodeJS.ProcessEnv;
  randomCode: () => string;
}): SeaEnvResult {
  const { exeDir, env, randomCode } = opts;
  const envFile = join(exeDir, "kapitalist.env");
  const existed = existsSync(envFile);
  if (existed) {
    let parsed: Record<string, string>;
    try {
      parsed = parseEnv(readFileSync(envFile, "utf8")) as Record<string, string>;
    } catch {
      throw new ConfigError("could not read kapitalist.env next to the executable");
    }
    for (const [key, value] of Object.entries(parsed)) {
      if (env[key] === undefined || env[key] === "") env[key] = value;
    }
  }
  const codeMissing =
    env["KAPITALIST_CREATE_CODE"] === undefined || env["KAPITALIST_CREATE_CODE"] === "";
  if (existed || !codeMissing) return { envFile, existed, generated: false };
  const code = randomCode();
  const content = [
    "# Kapitalist server settings. Real environment variables take precedence over this file.",
    "# Keep the create code private: it is needed to open new rooms.",
    `KAPITALIST_CREATE_CODE=${code}`,
    "",
    "# Port of the server",
    "# PORT=3000",
    "# Address players use to reach the server (shown in the lobby QR code)",
    "# KAPITALIST_PUBLIC_URL=http://<server-ip>:3000",
    "# Database file (relative paths start at the executable's folder)",
    "# KAPITALIST_DB_PATH=data/kapitalist.db",
    "",
  ].join("\n");
  try {
    writeFileSync(envFile, content, { flag: "wx", mode: 0o600 });
  } catch {
    throw new ConfigError("could not write kapitalist.env next to the executable");
  }
  env["KAPITALIST_CREATE_CODE"] = code;
  return { envFile, existed: false, generated: true };
}

export function seaConfigDefaults(exeDir: string): { defaultDbPath: string; baseDir: string } {
  return { defaultDbPath: join(exeDir, "data", "kapitalist.db"), baseDir: exeDir };
}

export function defaultRandomCode(): string {
  return randomBytes(18).toString("base64url");
}
