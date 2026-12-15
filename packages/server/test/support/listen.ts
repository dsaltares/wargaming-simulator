import type { AddressInfo } from "node:net";
import { type ServerType, serve } from "@hono/node-server";
import type { Hono } from "hono";

export type Running = { url: string; close: () => Promise<void> };

/** Mounts the app on a free port (port 0) and returns its base URL. */
export function listen(app: Hono): Promise<Running> {
  return new Promise((resolve) => {
    const server: ServerType = serve({ fetch: app.fetch, port: 0 }, (info: AddressInfo) => {
      resolve({ url: `http://localhost:${info.port}`, close: () => closeServer(server) });
    });
  });
}

function closeServer(server: ServerType): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}
