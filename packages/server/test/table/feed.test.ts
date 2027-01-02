import type { Preview } from "@wargaming/core/shared/preview.ts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BEHIND_RETRY_MS, createFeed, type Feed, type FeedTimer } from "#/table/feed.ts";
import { type PreviewedGame, type PreviewFollower, sharePreview } from "#/table/previews.ts";

type Item = { type: "step"; seq: number } | { type: "preview"; from: string; x: number | null };

const latestOf = (item: Item) => (item.type === "preview" ? item.from : undefined);

/** A timer the test fires by hand, which knows what is waiting to run. */
function fakeTimer() {
  const pending = new Map<number, { run: () => void; ms: number }>();
  let next = 0;
  const timer: FeedTimer = {
    start: (run, ms) => {
      next += 1;
      pending.set(next, { run, ms });
      return next;
    },
    stop: (handle) => pending.delete(handle as number),
  };
  const fire = () => {
    for (const [handle, { run }] of [...pending]) {
      pending.delete(handle);
      run();
    }
  };
  return { timer, pending, fire };
}

const stops: AbortController[] = [];

afterEach(() => {
  for (const stop of stops.splice(0)) {
    stop.abort();
  }
});

/** Reads the feed as a connection would, into `received`, until `stop` aborts. */
function reading<T>(feed: Feed<T>) {
  const stop = new AbortController();
  stops.push(stop);
  const received: T[] = [];
  const done = (async () => {
    for await (const item of feed.items(stop.signal)) {
      received.push(item);
    }
  })();
  return { received, stop, done };
}

/** A feed over a connection that is behind until `catchUp`. */
function behindFeed<T>(options: { latestOf: (item: T) => string | undefined }) {
  const clock = fakeTimer();
  let behind = true;
  const feed = createFeed<T>({ ...options, isBehind: () => behind, timer: clock.timer });
  const catchUp = () => {
    behind = false;
    clock.fire();
  };
  return { feed, clock, catchUp };
}

function place(from: string, x: number | null): Item {
  return { type: "preview", from, x };
}

const heldAt = (x: number): Preview => ({
  stands: [{ id: "s1", position: { x, y: 0 }, facing: 0 }],
});

type Told = { from: string; preview: Preview | null };

function previewFollower(userId: string, feed: Feed<Told>): PreviewFollower {
  return {
    userId,
    connection: {},
    id: userId,
    onPreview: (from, _by, preview) => feed.push({ from, preview }),
  };
}

const xOf = ({ preview }: Told) => preview?.stands?.[0]?.position.x;

describe("a feed over a connection that can't keep up", () => {
  it("[live.rate#slow] sends the slow table only the last place, without holding up the others", async () => {
    const bo = behindFeed<Told>({ latestOf: ({ from }) => from });
    const cyFeed = createFeed<Told>({ latestOf: ({ from }) => from, isBehind: () => false });
    const ana = previewFollower("ana", createFeed<Told>());
    const game: PreviewedGame = {
      followers: new Set([ana, previewFollower("bo", bo.feed), previewFollower("cy", cyFeed)]),
      players: ["ana", "bo", "cy"].map((userId) => ({ userId, username: userId })),
      previews: new Map(),
    };
    const boTable = reading(bo.feed);
    const cyTable = reading(cyFeed);
    const hundred = Array.from({ length: 100 }, (_, i) => i + 1);

    for (const x of hundred) {
      sharePreview(game, ana.connection, heldAt(x));
    }
    await vi.waitFor(() => expect(cyTable.received.map(xOf)).toEqual(hundred));
    expect(cyTable.received.every(({ from }) => from === "ana")).toBe(true);
    expect(boTable.received).toEqual([]);

    bo.catchUp();
    await vi.waitFor(() => expect(boTable.received.map(xOf)).toEqual([100]));
  });

  it("replaces a waiting place with the null that ends its drag, and sends the null in the end", async () => {
    const { feed, clock, catchUp } = behindFeed({ latestOf });
    const table = reading(feed);
    feed.push(place("ana", 1));
    feed.push(place("ana", null));
    await vi.waitFor(() => expect(clock.pending.size).toBe(1));
    expect(table.received).toEqual([]);

    catchUp();
    await vi.waitFor(() => expect(table.received).toEqual([place("ana", null)]));
  });

  it("keeps the latest place of each drag", async () => {
    const { feed, clock, catchUp } = behindFeed({ latestOf });
    const table = reading(feed);
    feed.push(place("ana", 1));
    feed.push(place("bo", 10));
    feed.push(place("ana", 2));
    feed.push(place("bo", 20));
    await vi.waitFor(() => expect(clock.pending.size).toBe(1));

    catchUp();
    await vi.waitFor(() => expect(table.received).toEqual([place("ana", 2), place("bo", 20)]));
  });

  it("never holds back or replaces the other items, also while places wait", async () => {
    const { feed, catchUp } = behindFeed({ latestOf });
    const table = reading(feed);
    const steps: Item[] = [
      { type: "step", seq: 1 },
      { type: "step", seq: 2 },
    ];
    feed.push(place("ana", 1));
    for (const step of steps) {
      feed.push(step);
    }
    await vi.waitFor(() => expect(table.received).toEqual(steps));

    catchUp();
    await vi.waitFor(() => expect(table.received).toEqual([...steps, place("ana", 1)]));
  });

  it("never sends a place after a newer one of the same drag", async () => {
    let asked = 0;
    const feed = createFeed<Item>({
      latestOf,
      isBehind: () => asked++ === 0,
      timer: fakeTimer().timer,
    });
    feed.push(place("ana", 1));
    feed.push(place("ana", 2));
    const table = reading(feed);

    await vi.waitFor(() => expect(table.received).toEqual([place("ana", 2)]));
  });

  it("runs its timer only while something is held back", async () => {
    const { feed, clock, catchUp } = behindFeed({ latestOf });
    const table = reading(feed);
    feed.push({ type: "step", seq: 1 });
    await vi.waitFor(() => expect(table.received).toHaveLength(1));
    expect(clock.pending.size).toBe(0);

    feed.push(place("ana", 1));
    await vi.waitFor(() => expect(clock.pending.size).toBe(1));
    expect([...clock.pending.values()].map(({ ms }) => ms)).toEqual([BEHIND_RETRY_MS]);

    catchUp();
    await vi.waitFor(() => expect(table.received).toHaveLength(2));
    expect(clock.pending.size).toBe(0);
  });

  it("looks again after each wait while the connection stays behind", async () => {
    const { feed, clock } = behindFeed({ latestOf });
    const table = reading(feed);
    feed.push(place("ana", 1));
    await vi.waitFor(() => expect(clock.pending.size).toBe(1));

    clock.fire();
    await vi.waitFor(() => expect(clock.pending.size).toBe(1));
    expect(table.received).toEqual([]);
  });

  it("stops its timer when the follow ends", async () => {
    const { feed, clock } = behindFeed({ latestOf });
    const table = reading(feed);
    feed.push(place("ana", 1));
    await vi.waitFor(() => expect(clock.pending.size).toBe(1));

    table.stop.abort();
    await table.done;
    expect(clock.pending.size).toBe(0);
  });
});
