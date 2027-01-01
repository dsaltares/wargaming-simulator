import { fileURLToPath } from "node:url";
import type { Kysely } from "kysely";
import { createApp } from "#/app.ts";
import { createAuth } from "#/auth/auth.ts";
import { createBackgroundTasks } from "#/auth/background-tasks.ts";
import { createEmailLimits, type LimitSettings } from "#/auth/limits.ts";
import { IN_MEMORY, openDatabase } from "#/db/client.ts";
import { migrateToLatest } from "#/db/migrator.ts";
import type { Database } from "#/db/schema.ts";
import type { Email, SendEmail } from "#/email/email.ts";
import { createPasswordGuesses } from "#/lobby/guesses.ts";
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
};

const NO_LIMITS: LimitSettings = { enabled: false, ipAddressHeaders: [] };

/** `createApp` on a free port, with a migrated in-memory database and emails collected, not sent. */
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
    sendEmail: options.sendEmail ?? collected.sendEmail,
    background,
    limitSettings,
    limits: emailLimits,
    warn: (message) => warnings.push(message),
  });
  const passwordGuesses = createPasswordGuesses(options.passwordGuesses ?? false);
  fetchApp = createApp({
    staticDir: STATIC_DIR,
    db,
    auth,
    publicUrl,
    emailLimits,
    passwordGuesses,
  }).fetch;
  return {
    url: running.url,
    publicUrl,
    db,
    emails: collected.emails,
    warnings,
    settled: background.settled,
    close: async () => {
      await running.close();
      await db.destroy();
    },
  };
}
