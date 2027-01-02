export type Feed<T> = {
  push: (item: T) => void;
  /** The items pushed, in order, each once, until `signal` aborts; items with a `latestOf` may wait, see `FeedOptions`. */
  items: (signal: AbortSignal) => AsyncGenerator<T>;
};

/** Runs `run` once after `ms`, unless stopped first. */
export type FeedTimer = {
  start: (run: () => void, ms: number) => unknown;
  stop: (handle: unknown) => void;
};

export type FeedOptions<T> = {
  /** Whether the connection has more waiting to go out than it can take. */
  isBehind?: () => boolean;
  /**
   * For an item that may be held back while the connection is behind, the key of what it replaces: only the latest
   * item of each key is sent once it catches up. Other items are never held back.
   */
  latestOf?: (item: T) => string | undefined;
  timer?: FeedTimer;
};

/** How often a feed holding items back looks again whether its connection has caught up. */
export const BEHIND_RETRY_MS = 50;

const GLOBAL_TIMER: FeedTimer = {
  start: (run, ms) => setTimeout(run, ms),
  stop: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

// req: online.share
// req: live.rate
/** Holds what a follower is to be sent from the moment it starts listening until it can send it. */
export function createFeed<T>({
  isBehind = () => false,
  latestOf = () => undefined,
  timer = GLOBAL_TIMER,
}: FeedOptions<T> = {}): Feed<T> {
  const waiting: T[] = [];
  let wake = () => {};

  const arrival = (signal: AbortSignal, retry: boolean) =>
    new Promise<void>((resolve) => {
      const handle = retry ? timer.start(() => done(), BEHIND_RETRY_MS) : undefined;
      const done = () => {
        if (handle !== undefined) {
          timer.stop(handle);
        }
        signal.removeEventListener("abort", done);
        resolve();
      };
      wake = done;
      signal.addEventListener("abort", done);
    });

  async function* items(signal: AbortSignal): AsyncGenerator<T> {
    const held = new Map<string, T>();
    while (!signal.aborted) {
      if (held.size > 0 && !isBehind()) {
        const caughtUp = [...held.values()];
        held.clear();
        yield* caughtUp;
      } else if (waiting.length === 0) {
        await arrival(signal, held.size > 0);
      } else {
        yield* sendOrHold(waiting.splice(0), held);
      }
    }
  }

  // An item whose key is already held is held too, so that an older one is never sent after it.
  function* sendOrHold(arrived: T[], held: Map<string, T>): Generator<T> {
    for (const item of arrived) {
      const key = latestOf(item);
      if (key !== undefined && (held.has(key) || isBehind())) {
        held.set(key, item);
      } else {
        yield item;
      }
    }
  }

  return {
    push: (item) => {
      waiting.push(item);
      wake();
    },
    items,
  };
}
