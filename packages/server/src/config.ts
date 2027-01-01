import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { LimitSettings } from "./auth/limits.ts";
import type { EmailSettings } from "./email/email.ts";

export type Config = {
  port: number;
  staticDir: string;
  databasePath: string;
  production: boolean;
  email: EmailSettings;
  auth: AuthSettings;
  limits: LimitSettings;
  google: GoogleSettings | undefined;
  /** The names of Google's settings that are missing when only one of them is set. */
  missingGoogle: string[];
};
/** The server's public address, with no path, and the secret that signs sessions and links. */
export type AuthSettings = { publicUrl: string; secret: string };
export type GoogleSettings = { clientId: string; clientSecret: string };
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
const MIN_SECRET_LENGTH = 32;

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

// req: account.limits-total
/** `IP_ADDRESS_HEADERS`: header names, separated by commas; unset trusts none. */
export function parseIpAddressHeaders(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((name) => name.trim().toLowerCase())
    .filter((name) => name !== "");
}

// req: server.port
// req: server.database
// req: account.limits
// req: email.send
// req: email.log
// req: server.settings
// req: server.google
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
  const auth = readAuthSettings(
    { url: process.env.BETTER_AUTH_URL, secret: process.env.BETTER_AUTH_SECRET },
    { port, production },
  );
  if (!auth.ok) {
    return auth;
  }
  const googleValues = {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  };
  const limits = {
    enabled: production,
    ipAddressHeaders: parseIpAddressHeaders(process.env.IP_ADDRESS_HEADERS),
  };
  return {
    ok: true,
    config: {
      port,
      staticDir: STATIC_DIR,
      databasePath,
      production,
      email,
      auth: auth.settings,
      limits,
      google: readGoogleSettings(googleValues),
      missingGoogle: missingGoogleSettings(googleValues),
    },
  };
}

type GoogleValues = { clientId: string | undefined; clientSecret: string | undefined };

// req: server.google
/** Google sign-in needs both; with one missing, it is off. */
export function readGoogleSettings(values: GoogleValues): GoogleSettings | undefined {
  const { clientId, clientSecret } = values;
  return clientId && clientSecret ? { clientId, clientSecret } : undefined;
}

// req: server.google
/** With only one of Google's settings set, the other one's name; with both or neither, none. */
export function missingGoogleSettings(values: GoogleValues): string[] {
  const { clientId, clientSecret } = values;
  if (!clientId === !clientSecret) {
    return [];
  }
  return [clientId ? "GOOGLE_CLIENT_SECRET" : "GOOGLE_CLIENT_ID"];
}

type AuthResult = { ok: true; settings: AuthSettings } | { ok: false; message: string };

// req: server.settings
/** Both are required in production; elsewhere they default. Messages never hold the secret. */
export function readAuthSettings(
  values: { url: string | undefined; secret: string | undefined },
  { port, production }: { port: number; production: boolean },
): AuthResult {
  if (!production) {
    return {
      ok: true,
      settings: {
        publicUrl: values.url || `http://localhost:${port}`,
        secret: values.secret || DEVELOPMENT_SECRET,
      },
    };
  }
  const publicUrl = parsePublicUrl(values.url);
  if (publicUrl === undefined) {
    return {
      ok: false,
      message: `Invalid BETTER_AUTH_URL "${values.url ?? ""}": a production server needs its public http or https address, with no path`,
    };
  }
  if (!values.secret || values.secret.length < MIN_SECRET_LENGTH) {
    return {
      ok: false,
      message: `Missing or short BETTER_AUTH_SECRET: a production server needs one of ${MIN_SECRET_LENGTH} characters or more`,
    };
  }
  return { ok: true, settings: { publicUrl, secret: values.secret } };
}

/** The address's origin when it is `http` or `https` with no path, query, fragment or credentials. */
function parsePublicUrl(value: string | undefined): string | undefined {
  const url = URL.parse(value ?? "");
  const bare =
    url !== null &&
    (url.protocol === "http:" || url.protocol === "https:") &&
    url.pathname === "/" &&
    !url.search &&
    !url.hash &&
    !url.username &&
    !url.password;
  return bare ? url.origin : undefined;
}
