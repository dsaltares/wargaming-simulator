import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type Config = { port: number; staticDir: string };
export type ConfigResult = { ok: true; config: Config } | { ok: false; message: string };

const DEFAULT_PORT = 8080;
const MAX_PORT = 65535;

/** The built app, `packages/app/dist`, located from this file so any working directory works. */
const STATIC_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../../app/dist");

// req: server.port
/** The port from `PORT`: unset means 8080; anything but an integer from 1 to 65535 is an error. */
export function parsePort(value: string | undefined): number | undefined {
  if (value === undefined) {
    return DEFAULT_PORT;
  }
  const port = /^\d+$/.test(value) ? Number(value) : Number.NaN;
  return port >= 1 && port <= MAX_PORT ? port : undefined;
}

// req: server.port
/** The only place the server reads `process.env`. */
export function readConfig(): ConfigResult {
  const value = process.env.PORT;
  const port = parsePort(value);
  if (port === undefined) {
    return {
      ok: false,
      message: `Invalid PORT "${value}": expected an integer from 1 to ${MAX_PORT}`,
    };
  }
  return { ok: true, config: { port, staticDir: STATIC_DIR } };
}
