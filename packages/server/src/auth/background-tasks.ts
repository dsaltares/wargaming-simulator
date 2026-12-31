// req: account.sign-up
/** Work a request starts and doesn't wait for, such as sending an email. */
export type BackgroundTasks = {
  run: (task: Promise<unknown>) => void;
  /** Resolves once every task started so far has finished. */
  settled: () => Promise<void>;
};

export function createBackgroundTasks(): BackgroundTasks {
  const pending = new Set<Promise<unknown>>();
  return {
    run: (task) => {
      const tracked = task.then(
        () => undefined,
        () => undefined,
      );
      pending.add(tracked);
      void tracked.then(() => pending.delete(tracked));
    },
    settled: async () => {
      while (pending.size > 0) {
        await Promise.all(pending);
      }
    },
  };
}
