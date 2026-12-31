import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Kysely } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "#/app.ts";
import { IN_MEMORY, openDatabase } from "#/db/client.ts";
import type { Database } from "#/db/schema.ts";
import { listen, type Running } from "./support/listen.ts";

const STATIC_DIR = fileURLToPath(new URL("./fixtures/app", import.meta.url));
const HASHED_ASSET = "/assets/index-a1b2c3d4.js";

let server: Running;
let db: Kysely<Database>;
let indexHtml: string;

beforeAll(async () => {
  db = openDatabase(IN_MEMORY);
  server = await listen(createApp({ staticDir: STATIC_DIR, db }));
  indexHtml = await readFile(new URL("./fixtures/app/index.html", import.meta.url), "utf8");
});

afterAll(async () => {
  await server.close();
  await db.destroy();
});

function get(path: string): Promise<Response> {
  return fetch(`${server.url}${path}`);
}

describe("static files", () => {
  it("[server.static#root] serves index.html at / as text/html", async () => {
    const response = await get("/");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^text\/html/);
    expect(await response.text()).toBe(indexHtml);
  });

  it("[server.static#deep-link] serves index.html for an extensionless path", async () => {
    const response = await get("/games/abc");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^text\/html/);
    expect(await response.text()).toBe(indexHtml);
  });

  it("[server.static#missing-asset] answers 404 for a missing file with an extension", async () => {
    const response = await get("/assets/missing.js");
    expect(response.status).toBe(404);
    expect(await response.text()).not.toBe(indexHtml);
  });

  it("[server.static#caching] marks index.html no-cache and hashed assets immutable", async () => {
    const [root, index, deepLink, asset] = await Promise.all(
      ["/", "/index.html", "/games/abc", HASHED_ASSET].map(get),
    );
    expect(root?.headers.get("cache-control")).toBe("no-cache");
    expect(index?.headers.get("cache-control")).toBe("no-cache");
    expect(deepLink?.headers.get("cache-control")).toBe("no-cache");
    expect(asset?.status).toBe(200);
    expect(asset?.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
  });
});

describe("api", () => {
  it("[server.health#ok] answers /api/health with {status: ok}", async () => {
    const response = await get("/api/health");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(await response.text()).toBe('{"status":"ok"}');
  });

  it("[server.health#unknown-api] answers an unknown API route with a JSON 404", async () => {
    const response = await get("/api/nope");
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(await response.text()).toBe('{"error":"not-found"}');
  });

  it("[server.health#unknown-api] does not fall back to the app for extensionless API paths", async () => {
    const response = await get("/api/games/abc");
    expect(response.status).toBe(404);
    expect(await response.text()).toBe('{"error":"not-found"}');
  });
});
