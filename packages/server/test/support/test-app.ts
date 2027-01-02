import { randomInt } from "node:crypto";
import { fileURLToPath } from "node:url";
import type { RandomSource } from "@wargaming/core/dice-draw.ts";
import type { Kysely } from "kysely";
import { createApp } from "#/app.ts";
import { createAuth } from "#/auth/auth.ts";
import { createBackgroundTasks } from "#/auth/background-tasks.ts";
import { createEmailLimits, type LimitSettings } from "#/auth/limits.ts";
import type { GoogleSettings } from "#/config.ts";
import { IN_MEMORY, openDatabase } from "#/db/client.ts";
import { migrateToLatest } from "#/db/migrator.ts";
import type { Database } from "#/db/schema.ts";
import type { Email, SendEmail } from "#/email/email.ts";
import { createPasswordGuesses } from "#/lobby/guesses.ts";
import { createLiveGames, type LiveGames } from "#/table/live-games.ts";
import { attachLiveSocket, type KeepAlive } from "#/table/live-socket.ts";
import { createTableStore, type TableStore } from "#/table/table-store.ts";
import { collectEmails } from "./emails.ts";
import { type Fetch, listen } from "./listen.ts";

const STATIC_DIR = fileURLToPath(new URL("../fixtures/app", import.meta.url));
const TEST_SECRET = "test-secret-that-is-at-least-32-characters-long";

export type TestApp = {
  /** Where the server listens. */
  url: string;
  /** The address its links start with: `url` unless the test gave another. */
  publicUrl: string;
  db: Kysely<Database>;
  emails: Email[];
  /** The warnings the server logged, in order. */
  warnings: string[];
  /** The errors the server logged, in order. */
  errors: string[];
  /** The other lines the server printed, in order. */
  logs: string[];
  liveGames: LiveGames;
  /** Resolves once every email the requests so far started has been sent. */
  settled: () => Promise<void>;
  close: () => Promise<void>;
};

export type TestAppOptions = {
  publicUrl?: string;
  /** Sends the emails instead of collecting them, which leaves `emails` empty. */
  sendEmail?: SendEmail;
  /** The limits a production server has; off by default, as outside production. */
  limits?: LimitSettings;
  /** Limits guesses at games' passwords, as a production server does; off by default. */
  passwordGuesses?: boolean;
  /** How the live tables' WebSocket pings; every 10 seconds by default, as in production. */
  keepAlive?: KeepAlive;
  /** How often the followers of live tables are checked; once a minute by default, as in production. */
  recheckMs?: number;
  /** Google's settings; without them, Google sign-in is off. */
  google?: GoogleSettings;
  /** Where the server draws dice from; `node:crypto` by default, as in production. */
  random?: RandomSource;
  /** Wraps the live tables' store, to act while a part of it runs. */
  tableStore?: (store: TableStore) => TableStore;
};

const NO_LIMITS: LimitSettings = { enabled: false, ipAddressHeaders: [] };

/**
 * `createApp` on a free port with the live tables' WebSocket, a migrated in-memory database and emails collected,
 * not sent.
 */
export async function startTestApp(options: TestAppOptions = {}): Promise<TestApp> {
  const db = openDatabase(IN_MEMORY);
  await migrateToLatest(db);
  const collected = collectEmails();
  const background = createBackgroundTasks();
  let fetchApp: Fetch = () => new Response(null, { status: 503 });
  const running = await listen({ fetch: (request, env) => fetchApp(request, env) });
  const publicUrl = options.publicUrl ?? running.url;
  const limitSettings = options.limits ?? NO_LIMITS;
  const emailLimits = createEmailLimits(limitSettings.enabled);
  const warnings: string[] = [];
  const auth = createAuth({
    db,
    settings: { publicUrl, secret: TEST_SECRET },
    google: options.google,
    sendEmail: options.sendEmail ?? collected.sendEmail,
    background,
    limitSettings,
    limits: emailLimits,
    warn: (message) => warnings.push(message),
  });
  const passwordGuesses = createPasswordGuesses(options.passwordGuesses ?? false);
  const errors: string[] = [];
  const logs: string[] = [];
  const store = createTableStore(db, { log: (message) => logs.push(message) });
  const liveGames = createLiveGames({
    store: options.tableStore?.(store) ?? store,
    logError: (message) => errors.push(message),
    random: options.random ?? (() => randomInt(2 ** 32)),
    recheckMs: options.recheckMs,
  });
  fetchApp = createApp({
    staticDir: STATIC_DIR,
    db,
    auth,
    publicUrl,
    emailLimits,
    passwordGuesses,
    liveGames,
  }).fetch;
  const liveSocket = attachLiveSocket(running.server, {
    db,
    auth,
    passwordGuesses,
    liveGames,
    publicUrl,
    keepAlive: options.keepAlive,
  });
  return {
    url: running.url,
    publicUrl,
    db,
    emails: collected.emails,
    warnings,
    errors,
    logs,
    liveGames,
    settled: background.settled,
    close: async () => {
      liveGames.close();
      liveSocket.close();
      await running.close();
      await db.destroy();
    },
  };
}
