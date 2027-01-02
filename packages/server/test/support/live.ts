import {
  createTRPCClient,
  createWSClient,
  type TRPCClient,
  type TRPCClientError,
  wsLink,
} from "@trpc/client";
import {
  applyChange,
  type ChangeResult,
  historyFrom,
  type SharedHistory,
} from "@wargaming/core/shared/shared-history.ts";
import type { Step } from "@wargaming/core/shared/step.ts";
import { expect } from "vitest";
import WebSocket from "ws";
import { LIVE_PATH } from "#/table/live-socket.ts";
import type { PlayerPresence } from "#/table/presence.ts";
import type {
  AppRouter,
  PreviewEvent,
  TableEvent,
  TableSendAnswer,
  WholeGame,
} from "#/trpc/router.ts";
import type { Browser } from "./browser.ts";
import type { TestApp } from "./test-app.ts";

export type PageHeaders = { cookie?: string; origin?: string };

/** A server the tests can reach: a test app, or one started as its own process. */
export type Reachable = Pick<TestApp, "url">;

/** The address of the live tables' WebSocket. */
export function liveUrl(running: Reachable): string {
  return `${running.url.replace(/^http/, "ws")}${LIVE_PATH}`;
}

/** What a page of the app sends when it connects: its origin, and the browser's cookies if it has one. */
export function pageHeaders(
  running: TestApp,
  browser?: Browser,
  origin = running.publicUrl,
): PageHeaders {
  const cookie = browser?.cookieHeader() ?? "";
  return cookie === "" ? { origin } : { origin, cookie };
}

// tRPC names its option for the WebSocket class `WebSocket`, which the naming rule refuses as a plain key.
const PONYFILL = "WebSocket";

export type TableClient = {
  trpc: TRPCClient<AppRouter>;
  /** Sends the changes in one `table.send`, as a table does, and returns the answers. */
  send: (gameId: string, changes: readonly unknown[]) => Promise<TableSendAnswer[]>;
  /** Sends a preview, valid or not, as a table does while it drags. */
  preview: (gameId: string, preview: unknown) => Promise<void>;
  close: () => Promise<void>;
};

/** A tRPC client over the WebSocket, as a page of the app with `headers` would connect. */
export function tableClient(running: Reachable, headers: PageHeaders): TableClient {
  const client = createWSClient({ url: liveUrl(running), [PONYFILL]: socketWith(headers) });
  const trpc = createTRPCClient<AppRouter>({ links: [wsLink({ client })] });
  return {
    trpc,
    send: (gameId, changes) => trpc.table.send.mutate({ gameId, changes: [...changes] }),
    preview: (gameId, preview) => trpc.table.preview.mutate({ gameId, preview }),
    close: () => client.close(),
  };
}

type SocketInit = ConstructorParameters<typeof globalThis.WebSocket>[1];

function socketWith(headers: PageHeaders): typeof globalThis.WebSocket {
  return class extends globalThis.WebSocket {
    constructor(url: string | URL, init?: SocketInit) {
      const protocols = typeof init === "object" && !Array.isArray(init) ? init.protocols : init;
      super(url, { protocols, headers: { ...headers } });
    }
  };
}

export type Following = {
  /** What the server sent, in order, with the ID each was tracked with. */
  events: { id: string; data: TableEvent }[];
  /** Resolves with the error that ended the subscription. */
  error: Promise<TRPCClientError<AppRouter>>;
  stop: () => void;
};

/** Follows a game's table, collecting what the server sends. */
export function follow(client: TableClient, gameId: string, lastEventId?: string): Following {
  const events: Following["events"] = [];
  let fail: (error: TRPCClientError<AppRouter>) => void = () => {};
  const error = new Promise<TRPCClientError<AppRouter>>((resolve) => {
    fail = resolve;
  });
  const subscription = client.trpc.table.follow.subscribe(
    { gameId, lastEventId },
    { onData: ({ id, data }) => events.push({ id, data }), onError: (cause) => fail(cause) },
  );
  return { events, error, stop: () => subscription.unsubscribe() };
}

/** Waits for the whole game, the first thing a follower is sent, and returns it. */
export async function wholeGameOf(following: Following): Promise<WholeGame> {
  await expect.poll(() => following.events.length).toBeGreaterThan(0);
  const first = following.events[0]?.data;
  if (first?.type !== "game") {
    throw new Error(`The first event isn't the whole game: ${first?.type}`);
  }
  return first;
}

/** The steps a follower has received, in order. */
export function stepsOf(following: Following): Step[] {
  return following.events.flatMap(({ data }) => (data.type === "step" ? [data.step] : []));
}

/** The previews a follower has received, in order. */
export function previewsOf(following: Following): PreviewEvent[] {
  return following.events.flatMap(({ data }) => (data.type === "preview" ? [data] : []));
}

/** The players a follower was last sent, or null if none yet. */
export function playersOf(following: Following): PlayerPresence[] | null {
  const sent = following.events.flatMap(({ data }) => (data.type === "players" ? [data] : []));
  return sent.at(-1)?.players ?? null;
}

/** The only stand of a new Generic game. */
export function firstStandOf(game: WholeGame): string {
  const stand = game.base.stands[0];
  if (stand === undefined) {
    throw new Error("The game has no stand");
  }
  return stand.id;
}

export type RawSocket = { socket: WebSocket; closed: Promise<number> };

/** A plain WebSocket, for messages a tRPC client wouldn't send; rejects with the status of a refused upgrade. */
export function openRawSocket(running: Reachable, headers: PageHeaders, path = LIVE_PATH) {
  const url = `${running.url.replace(/^http/, "ws")}${path}`;
  return new Promise<RawSocket>((resolve, reject) => {
    const socket = new WebSocket(url, { headers: { ...headers } });
    const closed = new Promise<number>((done) => socket.once("close", (code) => done(code)));
    socket.once("open", () => resolve({ socket, closed }));
    socket.once("unexpected-response", (_request, response) => {
      reject(new Error(`Refused with ${response.statusCode}`));
    });
    socket.once("error", reject);
  });
}

/** The table a follower shows: the whole game it was sent, with each later step applied. */
export function tableOf(following: Following): SharedHistory {
  const [first, ...rest] = following.events.map(({ data }) => data);
  if (first?.type !== "game") {
    throw new Error("The follower hasn't been sent the whole game");
  }
  let history = historyOrThrow(historyFrom(first));
  for (const event of rest) {
    if (event.type === "game") {
      throw new Error("A second whole game");
    }
    if (event.type === "step") {
      history = historyOrThrow(applyChange(history, event.step.change));
    }
  }
  return history;
}

function historyOrThrow(result: ChangeResult): SharedHistory {
  if (!result.ok) {
    throw new Error(`The follower can't apply a step: ${result.refusal}`);
  }
  return result.history;
}
