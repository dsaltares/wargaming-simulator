import { extname, join, relative, sep } from "node:path";
import { getConnInfo } from "@hono/node-server/conninfo";
import { serveStatic } from "@hono/node-server/serve-static";
import { type Context, Hono } from "hono";
import type { Kysely } from "kysely";
import { ApiErrorSchema, HealthSchema } from "./api-schemas.ts";
import { AUTH_BASE_PATH, type Auth } from "./auth/auth.ts";
import { authRequest } from "./auth/auth-request.ts";
import type { EmailLimits } from "./auth/limits.ts";
import type { Database } from "./db/schema.ts";
import { jsonResponse } from "./json-response.ts";
import type { PasswordGuesses } from "./lobby/admission.ts";
import type { LiveGames } from "./table/live-games.ts";
import { handleTrpc, isLiveOnly, TRPC_BASE_PATH } from "./trpc/handler.ts";

export type AppOptions = {
  /** The built app: the folder holding `index.html` and `assets/`. */
  staticDir: string;
  db: Kysely<Database>;
  auth: Auth;
  /** The address the app is served at; requests from pages of any other origin can't change an account. */
  publicUrl: string;
  emailLimits: EmailLimits;
  passwordGuesses: PasswordGuesses;
  liveGames: LiveGames;
};

const IMMUTABLE = "public, max-age=31536000, immutable";
const NO_CACHE = "no-cache";

/** The server's routes: the API under `/api/`, then the built app's files, then the SPA fallback. */
export function createApp({
  staticDir,
  db,
  auth,
  publicUrl,
  emailLimits,
  passwordGuesses,
  liveGames,
}: AppOptions): Hono {
  const app = new Hono();

  // req: server.origin
  const ownOrigin = new URL(publicUrl).origin;
  app.use("/api/*", async (c, next) => {
    if (isForeignChange(c.req.method, c.req.header("origin"), ownOrigin)) {
      return jsonResponse(c, ApiErrorSchema, { error: "forbidden" }, 403);
    }
    await next();
  });

  // req: account.sign-up
  // req: account.confirm
  // req: account.sign-in
  // req: account.limits
  app.on(["GET", "POST"], `${AUTH_BASE_PATH}/*`, async (c) => {
    const address = getConnInfo(c).remote.address ?? "";
    const result = await authRequest(c.req.raw, address, emailLimits);
    if (result.refused) {
      return jsonResponse(c, ApiErrorSchema, { error: "too-many-requests" }, 429);
    }
    return auth.handler(result.request);
  });

  // req: account.username-choose
  // req: account.delete
  // req: lobby.guesses
  // req: online.access
  app.on(["GET", "POST"], `${TRPC_BASE_PATH}/*`, (c) =>
    isLiveOnly(c.req.raw)
      ? jsonResponse(c, ApiErrorSchema, { error: "not-found" }, 404)
      : handleTrpc(c.req.raw, { db, auth, passwordGuesses, liveGames }),
  );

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

const SAFE_METHODS = new Set(["GET", "HEAD"]);

// req: server.origin
/** A request that may change something, sent by a page of another site. */
function isForeignChange(method: string, origin: string | undefined, ownOrigin: string): boolean {
  return !SAFE_METHODS.has(method) && origin !== undefined && origin !== ownOrigin;
}

/** Files under `assets/` carry a content hash in their name, so they never change. */
function isHashedAsset(staticDir: string, path: string): boolean {
  return relative(staticDir, path).startsWith(join("assets", sep));
}
