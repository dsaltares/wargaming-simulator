import { randomInt } from "node:crypto";
import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { createAuth } from "./auth/auth.ts";
import { createBackgroundTasks } from "./auth/background-tasks.ts";
import { createEmailLimits } from "./auth/limits.ts";
import { readConfig } from "./config.ts";
import { openDatabase } from "./db/client.ts";
import { migrateToLatest } from "./db/migrator.ts";
import { createSendEmail, missingEmailSettings } from "./email/send-email.ts";
import { startCleanUp } from "./lobby/clean-up.ts";
import { createPasswordGuesses } from "./lobby/guesses.ts";
import { createLiveGames } from "./table/live-games.ts";
import { attachLiveSocket } from "./table/live-socket.ts";
import { createTableStore } from "./table/table-store.ts";

// req: server.port
const result = readConfig();
if (!result.ok) {
  console.error(result.message);
  process.exit(1);
}
const {
  port,
  staticDir,
  databasePath,
  production,
  email,
  auth: authSettings,
  limits: limitSettings,
  google,
  missingGoogle,
} = result.config;

// req: email.log
const missingEmail = missingEmailSettings(email);
if (production && missingEmail.length > 0) {
  console.warn(
    `Warning: emails are printed, not sent. Set ${missingEmail.join(" and ")} to send them through Resend.`,
  );
}

// req: server.google
if (missingGoogle.length > 0) {
  console.warn(
    `Warning: Google sign-in is off. Set ${missingGoogle.join(" and ")} as well to offer it.`,
  );
}

// req: server.database
// req: server.migrate
// req: server.migrate-failure
const db = openDatabase(databasePath);
const migrated = await migrateToLatest(db);
for (const name of migrated.applied) {
  console.log(`Applied migration ${name}`);
}
if (!migrated.ok) {
  console.error(migrated.message);
  await db.destroy();
  process.exit(1);
}

// req: online.access
// req: online.draw
const liveGames = createLiveGames({
  store: createTableStore(db, { log: console.log }),
  logError: console.error,
  random: () => randomInt(2 ** 32),
});

// req: lobby.clean-up
const cleanUp = startCleanUp({ db, liveGames, logError: console.error });

// req: account.sign-up
// req: account.limits
const sendEmail = createSendEmail(email, { print: console.log, logError: console.error });
const emailLimits = createEmailLimits(limitSettings.enabled);
const auth = createAuth({
  db,
  settings: authSettings,
  google,
  sendEmail,
  background: createBackgroundTasks(),
  limitSettings,
  limits: emailLimits,
  warn: console.warn,
});

// req: lobby.guesses
const passwordGuesses = createPasswordGuesses(limitSettings.enabled);
const app = createApp({
  staticDir,
  db,
  auth,
  publicUrl: authSettings.publicUrl,
  emailLimits,
  passwordGuesses,
  liveGames,
});
const server = serve({ fetch: app.fetch, port }, (info) => {
  console.log(`Listening on http://localhost:${info.port}`);
});

// req: online.access
const liveSocket = attachLiveSocket(server, {
  db,
  auth,
  passwordGuesses,
  liveGames,
  publicUrl: authSettings.publicUrl,
});

server.on("error", (error) => {
  console.error(`Cannot listen on port ${port}: ${error.message}`);
  process.exit(1);
});

// Docker sends SIGTERM to stop the container; Ctrl+C sends SIGINT.
// req: online.persist
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    cleanUp.stop();
    liveGames.close();
    liveSocket.close();
    server.close(async () => {
      await db.destroy();
      process.exit(0);
    });
  });
}
