import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { readConfig } from "./config.ts";
import { openDatabase } from "./db/client.ts";
import { migrateToLatest } from "./db/migrator.ts";
import { missingEmailSettings } from "./email/send-email.ts";

// req: server.port
const result = readConfig();
if (!result.ok) {
  console.error(result.message);
  process.exit(1);
}
const { port, staticDir, databasePath, production, email } = result.config;

// req: email.log
const missingEmail = missingEmailSettings(email);
if (production && missingEmail.length > 0) {
  console.warn(
    `Warning: emails are printed, not sent. Set ${missingEmail.join(" and ")} to send them through Resend.`,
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

const server = serve({ fetch: createApp({ staticDir, db }).fetch, port }, (info) => {
  console.log(`Listening on http://localhost:${info.port}`);
});

server.on("error", (error) => {
  console.error(`Cannot listen on port ${port}: ${error.message}`);
  process.exit(1);
});

// Docker sends SIGTERM to stop the container; Ctrl+C sends SIGINT.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    server.close(async () => {
      await db.destroy();
      process.exit(0);
    });
  });
}
