import { useMemo, useState } from "react";
import { MatTexturesProvider } from "#/renderer/mat-texture-context.tsx";
import { createMatTextures } from "#/renderer/mat-textures.ts";
import { createModelCache } from "#/renderer/terrain/model-cache.ts";
import { TerrainModelsProvider } from "#/renderer/terrain/model-cache-context.tsx";
import { createTerrainModelLoader } from "#/renderer/terrain/model-loader.ts";
import { TroopTexturesProvider } from "#/renderer/triumph/troop-texture-context.tsx";
import { createTroopTextures } from "#/renderer/triumph/troop-textures.ts";
import { supportsWebgl2, WEBGL_MISSING_MESSAGE } from "#/renderer/webgl.ts";
import { type AppProps, createAppStores, useStoreLinks } from "./app-stores.ts";
import { useAutosave } from "./autosave-hook.ts";
import { useOnlineMessages } from "./online-table.ts";
import { Workspace } from "./workspace.tsx";

// req: table.webgl-missing
/** The whole page when the browser can't draw 3D: the message alone, no toolbar. */
function WebglMissing() {
  return (
    <main className="flex h-dvh w-full items-center justify-center p-6 text-center">
      <p role="alert">{WEBGL_MISSING_MESSAGE}</p>
    </main>
  );
}

// req: table.webgl-missing, mat.render, terrain.models
/** The table: the workspace, or the WebGL 2 message where it can't run. Needs a ThemeProvider above it. */
export function App(props: AppProps) {
  const [stores] = useState(() => createAppStores(props));
  const [matTextures] = useState(() => props.matTextures ?? createMatTextures());
  const [troopTextures] = useState(() => props.troopTextures ?? createTroopTextures());
  const [terrainModels] = useState(() =>
    createModelCache(props.terrainModels ?? createTerrainModelLoader()),
  );
  const [webgl] = useState(supportsWebgl2);
  useStoreLinks(stores);
  useAutosave(stores.store, props);
  useOnlineMessages(props.online);
  // req: result.menu
  // The stores are made once, but a shared table's items follow its players and result.
  const current = useMemo(() => ({ ...stores, online: props.online }), [stores, props.online]);
  return (
    <MatTexturesProvider matTextures={matTextures}>
      <TroopTexturesProvider troopTextures={troopTextures}>
        <TerrainModelsProvider terrainModels={terrainModels}>
          <title>Wargaming Simulator</title>
          {webgl ? <Workspace stores={current} /> : <WebglMissing />}
        </TerrainModelsProvider>
      </TroopTexturesProvider>
    </MatTexturesProvider>
  );
}
