export type Feed<T> = {
  push: (item: T) => void;
  /** The items pushed, in order, each once, until `signal` aborts. */
  items: (signal: AbortSignal) => AsyncGenerator<T>;
};

// req: online.share
/** Holds what a follower is to be sent from the moment it starts listening until it can send it. */
export function createFeed<T>(): Feed<T> {
  const waiting: T[] = [];
  let wake = () => {};

  const arrival = (signal: AbortSignal) =>
    new Promise<void>((resolve) => {
      const done = () => {
        signal.removeEventListener("abort", done);
        resolve();
      };
      wake = done;
      signal.addEventListener("abort", done);
    });

  async function* items(signal: AbortSignal): AsyncGenerator<T> {
    while (!signal.aborted) {
      if (waiting.length === 0) {
        await arrival(signal);
      } else {
        yield* waiting.splice(0);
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
