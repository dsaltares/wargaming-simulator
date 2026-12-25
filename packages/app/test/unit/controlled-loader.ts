type Pending<Loaded> = {
  url: string;
  resolve: (loaded: Loaded) => void;
  reject: (error: Error) => void;
};

/** A loader whose requests stay pending until the test resolves or rejects them. */
export function controlledLoader<Loaded>() {
  const pending: Pending<Loaded>[] = [];
  const load = (url: string) =>
    new Promise<Loaded>((resolve, reject) => pending.push({ url, resolve, reject }));
  return { pending, load };
}

/** Runs the callbacks of every promise already settled. */
export const settled = () => new Promise<void>((resolve) => setImmediate(resolve));
