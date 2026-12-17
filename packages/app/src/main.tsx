import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { thumbnailKind } from "./logic/terrain-thumbnail.ts";
import { ThumbnailView } from "./renderer/thumbnail-view.tsx";
import { App } from "./shell/app.tsx";
import { storeFromAutosave } from "./shell/autosave.ts";

const container = document.getElementById("root");
if (!container) {
  throw new Error('index.html has no element with id "root"');
}

function Page() {
  // req: gallery.open
  const thumbnail = thumbnailKind(window.location.search);
  if (thumbnail !== null) {
    return <ThumbnailView kind={thumbnail} />;
  }
  const { store, message } = storeFromAutosave(window.localStorage);
  return <App store={store} autosave={window.localStorage} restoreMessage={message} />;
}

createRoot(container).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
