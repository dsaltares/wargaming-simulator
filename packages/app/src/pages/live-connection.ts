import { createTRPCClient, createWSClient, wsLink } from "@trpc/client";
import type { AppRouter } from "@wargaming/server/trpc/router.ts";
import {
  type Denial,
  denialOf,
  denialOfAnswers,
  liveUrlOf,
  type OpenTable,
} from "#/logic/table-access.ts";
import { type FollowListener, retryDelay, type SendAnswer } from "#/logic/table-connection.ts";

const PING_MS = 10_000;
const PONG_WAIT_MS = 5_000;

type LiveClient = ReturnType<typeof createTRPCClient<AppRouter>>;

// req: online.reconnect
// req: online.access
/**
 * Ends the follow when its connection drops or the server refuses it; tRPC's own resubscribing is not
 * used, since the shared store follows again from the step it has.
 */
function followOver(
  trpc: LiveClient,
  { gameId, denied }: { gameId: string; denied: (denial: Denial) => void },
  lastSeq: number | undefined,
  listener: FollowListener,
): () => void {
  let connected = false;
  let done = false;
  const end = () => {
    if (!done) {
      done = true;
      subscription.unsubscribe();
      listener.ended();
    }
  };
  const input = { gameId, lastEventId: lastSeq === undefined ? undefined : String(lastSeq) };
  const subscription = trpc.table.follow.subscribe(input, {
    onStarted: () => listener.started(),
    onData: ({ data }) => listener.event(data),
    onError: (error) => {
      const denial = denialOf(error);
      if (denial !== null) {
        denied(denial);
      }
      end();
    },
    onComplete: () => queueMicrotask(end),
    onConnectionStateChange: ({ state }) => {
      if (state === "pending") {
        connected = true;
      } else if (state === "connecting" && connected) {
        queueMicrotask(end);
      }
    },
  });
  return () => {
    done = true;
    subscription.unsubscribe();
  };
}

// req: online.access
async function sendOver(
  trpc: LiveClient,
  { gameId, denied }: { gameId: string; denied: (denial: Denial) => void },
  changes: readonly unknown[],
): Promise<readonly SendAnswer[]> {
  try {
    const answers = await trpc.table.send.mutate({ gameId, changes: [...changes] });
    const denial = denialOfAnswers(answers);
    if (denial !== null) {
      denied(denial);
    }
    return answers;
  } catch (error) {
    const denial = denialOf(error);
    if (denial !== null) {
      denied(denial);
    }
    throw error;
  }
}

// req: online.open
// req: online.reconnect
// req: online.disconnected
/** The game's table over tRPC's WebSocket, which pings every 10 s and retries after 0.5, 1, 2, 4 and then 8 s. */
export const openLiveTable: OpenTable = (gameId, denied) => {
  const client = createWSClient({
    url: liveUrlOf(window.location),
    retryDelayMs: retryDelay,
    keepAlive: { enabled: true, intervalMs: PING_MS, pongTimeoutMs: PONG_WAIT_MS },
  });
  const trpc = createTRPCClient<AppRouter>({ links: [wsLink({ client })] });
  const game = { gameId, denied };
  return {
    follow: (lastSeq, listener) => followOver(trpc, game, lastSeq, listener),
    send: (changes) => sendOver(trpc, game, changes),
    close: () => void client.close(),
  };
};
