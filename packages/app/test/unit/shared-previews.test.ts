import type { GameResult } from "@wargaming/core/model/game-result.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { Preview } from "@wargaming/core/shared/preview.ts";
import {
  changeId,
  moveCommand,
  STAND_A,
  STAND_B,
  threeStands,
} from "@wargaming/core/test/shared-fixtures.ts";
import { describe, expect, it } from "vitest";
import { type Held, NOTHING_HELD } from "#/logic/changed-entities.ts";
import { connectionMessage, RECONNECTING_MESSAGE } from "#/logic/connection-message.ts";
import { drawnPreviews } from "#/logic/others-previews.ts";
import type { TableEvent } from "#/logic/table-connection.ts";
import { createAppStore } from "#/shell/app-store.ts";
import { openSharedStore, type SharedStore } from "#/shell/shared-store.ts";
import { wholeGameOf } from "#test/fixtures/shared-server.ts";
import {
  type FakeConnection,
  settle,
  type TableServer,
  tableServer,
} from "#test/fixtures/table-server.ts";

type Player = { store: SharedStore; connection: FakeConnection };

const UNKNOWN = "Z".padEnd(21, "z");

const DRAW: GameResult = {
  outcome: "drawn",
  players: [
    { username: "Ana", won: false, conceded: false },
    { username: "Bo", won: false, conceded: false },
  ],
  finishedBy: "Ana",
  finishedAt: "2027-01-02T12:00:00.000Z",
};

function ids(prefix: string): () => EntityId {
  let next = 0;
  return () => changeId(prefix, ++next);
}

async function sit(table: TableServer, username: string): Promise<Player> {
  const connection = table.connect(username);
  const opening = openSharedStore({
    connection,
    timers: table.clock,
    newId: ids(username.toLowerCase()),
  });
  table.clock.advance(0);
  return { store: await opening, connection };
}

async function pass(table: TableServer, ms = 0): Promise<void> {
  await settle();
  table.clock.advance(ms);
  await settle();
}

function holding(standId: EntityId, x: number, y: number): Preview {
  return {
    stands: [{ id: standId, position: { x, y }, facing: 0 }],
    feedback: { type: "move", standId },
  };
}

/** What the table draws of the others' previews: each label, with where it draws its stands. */
function drawn({ store }: Player, held: Held = NOTHING_HELD) {
  return drawnPreviews(store.getState(), store.othersPreviews.getState(), held).map(
    ({ by, stands }) =>
      `${by}: ${stands.map(({ id, position }) => `${id[0]} ${position.x},${position.y}`).join("; ")}`,
  );
}

/** Opens Bo's table with a way for the test to send it events as the server would. */
async function boWithEvents(table: TableServer) {
  const connection = table.connect("Bo");
  let tell: (event: TableEvent) => void = () => undefined;
  const follow = connection.follow;
  connection.follow = (lastSeq, listener) => {
    tell = listener.event;
    return follow(lastSeq, listener);
  };
  const opening = openSharedStore({ connection, timers: table.clock });
  table.clock.advance(0);
  const store = await opening;
  return { bo: { store, connection }, tell: (event: TableEvent) => tell(event) };
}

describe("the others' previews in a shared store", () => {
  it("changes neither the game, its history, Undo nor the store's subscribers", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    bo.store.dispatch(moveCommand(STAND_B, 250));
    await pass(table);
    const state = bo.store.getState();
    const history = bo.store.getHistory();
    let notified = 0;
    bo.store.subscribe(() => notified++);

    ana.connection.preview(holding(STAND_A, 150, 50));
    await pass(table);

    expect(drawn(bo)).toEqual(["Ana: A 150,50"]);
    expect(bo.store.getState()).toBe(state);
    expect(bo.store.getHistory()).toBe(history);
    expect(notified).toBe(0);
    expect(bo.store.undo()).toBe(true);
    await pass(table);
    expect(bo.store.getState().stands.find(({ id }) => id === STAND_B)?.position).toEqual({
      x: 200,
      y: 0,
    });
    expect(table.received.map(({ type }) => type)).toEqual(["command", "undo"]);
  });

  it("[live.end#watcher] drops the others' drags while reconnecting, and draws them again after", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    ana.connection.preview(holding(STAND_A, 150, 50));
    await pass(table);
    expect(drawn(bo)).toEqual(["Ana: A 150,50"]);

    bo.connection.drop();
    expect(connectionMessage(bo.store.getConnection())?.text).toBe(RECONNECTING_MESSAGE);
    expect(drawn(bo)).toEqual([]);
    expect(bo.store.getState().stands[0]?.position).toEqual({ x: 0, y: 0 });
    await pass(table, 1000);

    expect(bo.store.getConnection()).toBe("connected");
    expect(drawn(bo)).toEqual(["Ana: A 150,50"]);
  });

  it("[live.access#unknown] draws the known stand of a preview that also holds an unknown one, and goes on working", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");

    ana.connection.preview({
      stands: [
        { id: UNKNOWN, position: { x: 10, y: 10 }, facing: 0 },
        { id: STAND_A, position: { x: 150, y: 50 }, facing: 0 },
      ],
      feedback: { type: "move", standId: UNKNOWN },
    });
    await pass(table);
    expect(drawn(bo)).toEqual(["Ana: A 150,50"]);

    ana.store.dispatch(moveCommand(STAND_B, 250));
    await pass(table);
    expect(bo.store.getState().stands[1]?.position).toEqual({ x: 250, y: 0 });
    expect(bo.store.getConnection()).toBe("connected");
  });

  it("[live.same#own] draws the piece one's own gesture holds by that gesture only, on both tables", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");

    ana.connection.preview(holding(STAND_A, 150, 50));
    await pass(table);
    expect(drawn(bo)).toEqual(["Ana: A 150,50"]);
    bo.connection.preview(holding(STAND_A, 0, 100));
    await pass(table);

    expect(drawn(bo, { stands: [STAND_A] })).toEqual([]);
    expect(drawn(ana, { stands: [STAND_A] })).toEqual([]);
  });

  it("[live.same#third] draws a piece two others hold where the first holds it, then where the second does", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    const cy = await sit(table, "Cy");
    const seen: string[][] = [];
    cy.store.othersPreviews.subscribe(() => seen.push(drawn(cy)));

    ana.connection.preview(holding(STAND_A, 150, 50));
    bo.connection.preview(holding(STAND_A, 0, 100));
    ana.connection.preview(holding(STAND_A, 160, 50));
    bo.connection.preview(holding(STAND_A, 0, 110));
    ana.connection.preview(null);
    await pass(table);

    expect(seen).toEqual([
      ["Ana: A 150,50"],
      ["Ana: A 150,50"],
      ["Ana: A 160,50"],
      ["Ana: A 160,50"],
      ["Bo: A 0,110"],
    ]);
  });

  it("draws the drag of the player's other tab", async () => {
    const table = tableServer(threeStands());
    const first = await sit(table, "Ana");
    const second = await sit(table, "Ana");

    first.connection.preview(holding(STAND_A, 150, 50));
    await pass(table);

    expect(drawn(second)).toEqual(["Ana: A 150,50"]);
    expect(drawn(first)).toEqual([]);
  });

  it("gives a table opened during a drag the drags already going on", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    ana.connection.preview(holding(STAND_A, 150, 50));

    const bo = await sit(table, "Bo");

    expect(drawn(bo)).toEqual(["Ana: A 150,50"]);
  });

  it("drops a drag when its connection ends", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    ana.connection.preview(holding(STAND_A, 150, 50));
    await pass(table);

    ana.store.dispose();
    await pass(table);

    expect(drawn(bo)).toEqual([]);
  });

  it("drops the drags when the game gets a result", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const { bo, tell } = await boWithEvents(table);
    ana.connection.preview(holding(STAND_A, 150, 50));
    await pass(table);
    tell({ type: "result", result: null, by: null });
    expect(drawn(bo)).toEqual(["Ana: A 150,50"]);

    tell({ type: "result", result: DRAW, by: "Ana" });

    expect(drawn(bo)).toEqual([]);
  });

  it("drops the drags when the whole game is loaded again", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const { bo, tell } = await boWithEvents(table);
    ana.connection.preview(holding(STAND_A, 150, 50));
    await pass(table);

    tell({ type: "game", ...wholeGameOf(table.server) });

    expect(drawn(bo)).toEqual([]);
  });

  it("drops a drag that ends", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    ana.connection.preview(holding(STAND_A, 150, 50));
    await pass(table);

    ana.connection.preview(null);

    expect(drawn(bo)).toEqual([]);
    expect(bo.store.getHistory().commands).toEqual([]);
  });

  it("has none at a solo table", () => {
    expect(createAppStore(threeStands()).othersPreviews.getState()).toEqual([]);
  });
});
