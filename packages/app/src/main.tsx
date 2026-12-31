import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { advancedLightingOf } from "./logic/lighting-query.ts";
import { thumbnailKind } from "./logic/terrain-thumbnail.ts";
import { SHADOW_MAP_SIZE } from "./renderer/lighting/scene-lighting.tsx";
import { ThumbnailView } from "./renderer/thumbnail-view.tsx";
import { App } from "./shell/app.tsx";
import { storeFromAutosave } from "./shell/autosave.ts";

const container = document.getElementById("root");
if (!container) {
  throw new Error('index.html has no element with id "root"');
}

function page() {
  // req: gallery.open
  const thumbnail = thumbnailKind(window.location.search);
  if (thumbnail !== null) {
    return <ThumbnailView kind={thumbnail} />;
  }
  const { store, message } = storeFromAutosave(window.localStorage);
  const advancedLighting = advancedLightingOf(window.location.search);
  return (
    <App
      store={store}
      autosave={window.localStorage}
      clipboard={window.localStorage}
      restoreMessage={message}
      enableAdvancedLighting={advancedLighting}
      shadowMapSize={advancedLighting ? SHADOW_MAP_SIZE : undefined}
    />
  );
}

createRoot(container).render(<StrictMode>{page()}</StrictMode>);
