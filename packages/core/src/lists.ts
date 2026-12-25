class MissingItemError extends Error {}

/** The item at `index`, which the caller knows exists; throws when it doesn't. */
export function itemAt<T>(list: readonly T[], index: number): T {
  const item = list[index];
  if (item === undefined) {
    throw new MissingItemError(`No item ${index} in a list of ${list.length}`);
  }
  return item;
}

export function lastOf<T>(list: readonly T[]): T {
  return itemAt(list, list.length - 1);
}

/** The points with the first repeated at the end; an empty ring stays empty. */
export function closedRing<T>(points: readonly T[]): T[] {
  return points.length === 0 ? [] : [...points, itemAt(points, 0)];
}
