import { extname, join, relative, sep } from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { type Context, Hono } from "hono";
import type { Kysely } from "kysely";
import { ApiErrorSchema, HealthSchema } from "./api-schemas.ts";
import { AUTH_BASE_PATH, type Auth } from "./auth/auth.ts";
import type { Database } from "./db/schema.ts";
import { jsonResponse } from "./json-response.ts";

export type AppOptions = {
  /** The built app: the folder holding `index.html` and `assets/`. */
  staticDir: string;
  db: Kysely<Database>;
  auth: Auth;
};

const IMMUTABLE = "public, max-age=31536000, immutable";
const NO_CACHE = "no-cache";

/** The server's routes: the API under `/api/`, then the built app's files, then the SPA fallback. */
export function createApp({ staticDir, auth }: AppOptions): Hono {
  const app = new Hono();

  // req: account.sign-up
  // req: account.confirm
  // req: account.sign-in
  app.on(["GET", "POST"], `${AUTH_BASE_PATH}/*`, (c) => auth.handler(c.req.raw));

  // req: server.health
  app.get("/api/health", (c) => jsonResponse(c, HealthSchema, { status: "ok" }, 200));
  app.all("/api/*", (c) => jsonResponse(c, ApiErrorSchema, { error: "not-found" }, 404));

  // req: server.static
  const setCacheHeader = (path: string, c: Context) => {
    c.header("Cache-Control", isHashedAsset(staticDir, path) ? IMMUTABLE : NO_CACHE);
  };
  app.use("*", serveStatic({ root: staticDir, onFound: setCacheHeader }));
  const serveIndex = serveStatic({ root: staticDir, path: "index.html", onFound: setCacheHeader });
  app.get("*", async (c, next) => {
    if (extname(c.req.path) !== "") {
      return c.notFound();
    }
    return (await serveIndex(c, next)) ?? c.notFound();
  });

  return app;
}

/** Files under `assets/` carry a content hash in their name, so they never change. */
function isHashedAsset(staticDir: string, path: string): boolean {
  return relative(staticDir, path).startsWith(join("assets", sep));
}
