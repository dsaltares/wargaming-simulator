import type { AddressInfo } from "node:net";
import { type ServerType, serve } from "@hono/node-server";

export type Running = { url: string; server: ServerType; close: () => Promise<void> };
/** `env` carries the connection, which the app reads the visitor's address from. */
export type Fetch = (request: Request, env: unknown) => Response | Promise<Response>;

/** Mounts the app on a free port (port 0) and returns its base URL. */
export function listen(app: { fetch: Fetch }): Promise<Running> {
  return new Promise((resolve) => {
    const server: ServerType = serve({ fetch: app.fetch, port: 0 }, (info: AddressInfo) => {
      const url = `http://localhost:${info.port}`;
      resolve({ url, server, close: () => closeServer(server) });
    });
  });
}

function closeServer(server: ServerType): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}
