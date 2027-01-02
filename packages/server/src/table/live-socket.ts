import { type IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";
import type { ServerType } from "@hono/node-server";
import { applyWSSHandler } from "@trpc/server/adapters/ws";
import { type WebSocket, WebSocketServer } from "ws";
import { contextOf, sessionUserId, type TrpcDependencies } from "#/trpc/handler.ts";
import { appRouter } from "#/trpc/router.ts";

export const LIVE_PATH = "/api/live";
const MAX_PAYLOAD = 1024 * 1024;
const BEHIND_BYTES = 64 * 1024;

/** How often the server pings a connection, and how long it waits for the answer before giving it up. */
export type KeepAlive = { pingMs: number; pongWaitMs: number };

const KEEP_ALIVE: KeepAlive = { pingMs: 10_000, pongWaitMs: 5_000 };

export type LiveSocketOptions = TrpcDependencies & {
  /** The address the app is served at; pages of any other origin can't connect. */
  publicUrl: string;
  keepAlive?: KeepAlive;
};

export type LiveSocket = {
  /** Closes every open connection, so that the server can close. */
  close: () => void;
};

// req: online.access
// req: online.size
// req: online.disconnected
/**
 * tRPC over a WebSocket at `/api/live`, on the server's own port; messages over 1 MB close their connection, and so
 * does a ping left unanswered.
 */
export function attachLiveSocket(server: ServerType, options: LiveSocketOptions): LiveSocket {
  if (!(server instanceof Server)) {
    throw new Error("The live tables need an HTTP/1.1 server");
  }
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD });
  applyWSSHandler({
    wss,
    router: appRouter,
    keepAlive: { enabled: true, ...(options.keepAlive ?? KEEP_ALIVE) },
    createContext: ({ req, res }) => liveContext(req, res, options),
  });
  const ownOrigin = new URL(options.publicUrl).origin;
  server.on("upgrade", (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    socket.on("error", () => socket.destroy());
    const refusal = refusalOf(request, ownOrigin);
    if (refusal !== null) {
      socket.end(`HTTP/1.1 ${refusal}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
      return;
    }
    wss.handleUpgrade(request, socket, head, (client) => wss.emit("connection", client, request));
  });
  return {
    close: () => {
      for (const client of wss.clients) {
        client.terminate();
      }
      wss.close();
    },
  };
}

// req: online.access
/** The middleware on `/api/*` lets every GET through, so the upgrade checks the page's origin itself. */
function refusalOf(request: IncomingMessage, ownOrigin: string): string | null {
  if (URL.parse(request.url ?? "/", "http://localhost")?.pathname !== LIVE_PATH) {
    return "404 Not Found";
  }
  const origin = request.headers.origin;
  return origin === undefined || origin === ownOrigin ? null : "403 Forbidden";
}

// req: online.access
// req: live.rate
/**
 * Who is signed in is read on connecting, and again by each call to the table. tRPC sends without looking at the
 * socket's buffer, so the feed asks it (design §3).
 */
function liveContext(request: IncomingMessage, socket: WebSocket, options: LiveSocketOptions) {
  const headers = headersOf(request);
  const live = {
    currentUserId: () => sessionUserId(options.auth, headers),
    isBehind: () => socket.bufferedAmount > BEHIND_BYTES,
  };
  return contextOf(headers, new Headers(), options, live);
}

function headersOf(request: IncomingMessage): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    for (const item of [value ?? []].flat()) {
      headers.append(name, item);
    }
  }
  return headers;
}
