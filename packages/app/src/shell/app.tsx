import { createGameStore, type GameStore } from "@wargaming/core/game-store.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { useEffect, useState } from "react";
import "../index.css";
import { TableView } from "../renderer/table-view.tsx";
import { ThemeProvider } from "../theme/theme-provider.tsx";
import { installTestBridge } from "./test-bridge.ts";
import { Toolbar } from "./toolbar.tsx";

type AppProps = {
  /** The game to show; a new game when omitted. Tests pass their own to apply commands. */
  store?: GameStore;
};

// req: shell.toolbar, table.render
/** The page: the toolbar on top, and the 3D view filling the rest of the window. */
export function App({ store: given }: AppProps) {
  const [store] = useState(() => given ?? createGameStore(createNewGame()));
  useEffect(() => installTestBridge(store), [store]);
  return (
    <ThemeProvider>
      <title>Wargaming Simulator</title>
      <div className="flex h-dvh w-full flex-col overflow-hidden">
        <Toolbar />
        <main aria-label="3D view" className="relative min-h-0 flex-1">
          <TableView store={store} />
        </main>
      </div>
    </ThemeProvider>
  );
}
