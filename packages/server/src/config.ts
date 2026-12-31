import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { EmailSettings } from "./email/email.ts";

export type Config = {
  port: number;
  staticDir: string;
  databasePath: string;
  production: boolean;
  email: EmailSettings;
  auth: AuthSettings;
};
/** The server's public address, with no path, and the secret that signs sessions and links. */
export type AuthSettings = { publicUrl: string; secret: string };
export type ConfigResult = { ok: true; config: Config } | { ok: false; message: string };

const DEFAULT_PORT = 8080;
const MAX_PORT = 65535;

/** The built app, `packages/app/dist`, located from this file so any working directory works. */
const STATIC_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../../app/dist");

// req: server.database
/** `.data/db.sqlite` at the repository's root; the Docker image sets `DATABASE_URL` instead. */
const DEFAULT_DATABASE_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../.data/db.sqlite",
);

// req: server.settings
/** Outside production only: a production server must be given its own (design §6). */
const DEVELOPMENT_SECRET = "wargaming-simulator-development-secret-not-for-production";

// req: server.port
/** The port from `PORT`: unset means 8080; anything but an integer from 1 to 65535 is an error. */
export function parsePort(value: string | undefined): number | undefined {
  if (value === undefined) {
    return DEFAULT_PORT;
  }
  const port = /^\d+$/.test(value) ? Number(value) : Number.NaN;
  return port >= 1 && port <= MAX_PORT ? port : undefined;
}

// req: server.database
/** The SQLite file `DATABASE_URL` names, or `.data/db.sqlite`; `yarn seed` uses the same. */
export function readDatabasePath(): string {
  return process.env.DATABASE_URL || DEFAULT_DATABASE_PATH;
}

// req: server.settings
export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

// req: server.port
// req: server.database
// req: email.send
// req: email.log
// req: server.settings
/** With the two above, the only place the server reads `process.env`. */
export function readConfig(): ConfigResult {
  const value = process.env.PORT;
  const port = parsePort(value);
  if (port === undefined) {
    return {
      ok: false,
      message: `Invalid PORT "${value}": expected an integer from 1 to ${MAX_PORT}`,
    };
  }
  const databasePath = readDatabasePath();
  const email = {
    resendApiKey: process.env.RESEND_API_KEY || undefined,
    emailFrom: process.env.EMAIL_FROM || undefined,
  };
  const production = isProduction();
  const auth = {
    publicUrl: process.env.BETTER_AUTH_URL || `http://localhost:${port}`,
    secret: process.env.BETTER_AUTH_SECRET || DEVELOPMENT_SECRET,
  };
  return {
    ok: true,
    config: { port, staticDir: STATIC_DIR, databasePath, production, email, auth },
  };
}
