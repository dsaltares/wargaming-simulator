import type { GameState } from "@wargaming/core/model/game-state.ts";
import { afterEach } from "vitest";
import { render } from "vitest-browser-react";
import { App } from "#/shell/app.tsx";
import { openSharedStore, type SharedStore } from "#/shell/shared-store.ts";
import { settle, type TableServer, tableServer } from "#test/fixtures/table-server.ts";
import { resetTheme } from "./theme-helpers.tsx";

export type ShownTable = {
  table: TableServer;
  store: SharedStore;
  /** Delivers what the server has sent so far. */
  arrive: () => Promise<void>;
};

let opened: SharedStore | undefined;

afterEach(() => {
  opened?.dispose();
  opened = undefined;
});

/**
 * Ana's shared table. The server answers on a fake clock, so nothing it sends arrives until
 * `arrive`.
 */
export async function showSharedTable(
  base: GameState,
  prepare: (table: TableServer) => void = () => undefined,
): Promise<ShownTable> {
  await resetTheme();
  const table = tableServer(base);
  prepare(table);
  const opening = openSharedStore({ connection: table.connect("Ana") });
  const arrive = async () => {
    await settle();
    table.clock.advance(0);
    await settle();
  };
  await arrive();
  const store = await opening;
  opened = store;
  await render(
    <App
      store={store}
      platform="Windows"
      online={{
        onMessage: store.onMessage,
        subscribe: store.subscribe,
        getPresence: store.getPresence,
        getConnection: store.getConnection,
        getResult: store.getResult,
        onResult: store.onResult,
        me: "Ana",
        onGamePage: () => undefined,
      }}
    />,
  );
  return { table, store, arrive };
}
