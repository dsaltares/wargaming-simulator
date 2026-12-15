import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { readConfig } from "./config.ts";

// req: server.port
const result = readConfig();
if (!result.ok) {
  console.error(result.message);
  process.exit(1);
}
const { port, staticDir } = result.config;

const server = serve({ fetch: createApp({ staticDir }).fetch, port }, (info) => {
  console.log(`Listening on http://localhost:${info.port}`);
});

server.on("error", (error) => {
  console.error(`Cannot listen on port ${port}: ${error.message}`);
  process.exit(1);
});

// Docker sends SIGTERM to stop the container; Ctrl+C sends SIGINT.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    server.close(() => process.exit(0));
  });
}
