import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { advancedLightingOf } from "#/logic/lighting-query.ts";
import { thumbnailKind } from "#/logic/terrain-thumbnail.ts";
import { BOUNCED_LIGHT } from "#/renderer/lighting/bounce-edge.ts";
import { SHADOW_MAP_SIZE } from "#/renderer/lighting/scene-lighting.tsx";
import { ThumbnailView } from "#/renderer/thumbnail-view.tsx";
import { App } from "#/shell/app.tsx";
import { storeFromAutosave } from "#/shell/autosave.ts";

// req: page.table, page.leave
function Table({ advancedLighting }: { advancedLighting: boolean }) {
  const [{ store, message }] = useState(() => storeFromAutosave(window.localStorage));
  const navigate = useNavigate();
  return (
    <App
      store={store}
      autosave={window.localStorage}
      clipboard={window.localStorage}
      restoreMessage={message}
      enableAdvancedLighting={advancedLighting}
      shadowMapSize={advancedLighting ? SHADOW_MAP_SIZE : undefined}
      bouncedLight={advancedLighting ? BOUNCED_LIGHT : undefined}
      onHome={() => void navigate("/")}
    />
  );
}

// req: page.table, gallery.open
export default function PlayPage() {
  const { search } = useLocation();
  const thumbnail = thumbnailKind(search);
  if (thumbnail !== null) {
    return <ThumbnailView kind={thumbnail} />;
  }
  return <Table advancedLighting={advancedLightingOf(search)} />;
}
