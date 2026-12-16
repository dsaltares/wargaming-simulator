import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./shell/app.tsx";
import { storeFromAutosave } from "./shell/autosave.ts";

const container = document.getElementById("root");
if (!container) {
  throw new Error('index.html has no element with id "root"');
}
const { store, message } = storeFromAutosave(window.localStorage);
createRoot(container).render(
  <StrictMode>
    <App store={store} autosave={window.localStorage} restoreMessage={message} />
  </StrictMode>,
);
