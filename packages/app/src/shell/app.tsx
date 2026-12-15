import { createGameStore, type GameStore } from "@wargaming/core/game-store.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { useEffect, useState } from "react";
import "../index.css";
import { type CameraStore, createCameraStore } from "../renderer/camera-store.ts";
import { TableView } from "../renderer/table-view.tsx";
import { ThemeProvider } from "../theme/theme-provider.tsx";
import { installTestBridge } from "./test-bridge.ts";
import { Toolbar } from "./toolbar.tsx";

type AppProps = {
  /** The game to show; a new game when omitted. Tests pass their own to apply commands. */
  store?: GameStore;
  /** The camera's view state; a fresh one when omitted. Tests pass their own to read it. */
  camera?: CameraStore;
};

// req: shell.toolbar, table.render, camera.reset
/** The page: the toolbar on top, and the 3D view filling the rest of the window. */
export function App({ store: givenStore, camera: givenCamera }: AppProps) {
  const [store] = useState(() => givenStore ?? createGameStore(createNewGame()));
  const [camera] = useState(() => givenCamera ?? createCameraStore());
  useEffect(() => installTestBridge(store, camera), [store, camera]);
  return (
    <ThemeProvider>
      <title>Wargaming Simulator</title>
      <div className="flex h-dvh w-full flex-col overflow-hidden">
        <Toolbar onResetView={camera.requestReset} />
        <main aria-label="3D view" className="relative min-h-0 flex-1">
          <TableView store={store} camera={camera} />
        </main>
      </div>
    </ThemeProvider>
  );
}
