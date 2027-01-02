/** A random source that returns `values` in order, and throws once they run out. */
export function queuedRandom(...values: number[]): () => number {
  const queue = [...values];
  return () => {
    const value = queue.shift();
    if (value === undefined) {
      throw new Error("The random source ran out");
    }
    return value;
  };
}
