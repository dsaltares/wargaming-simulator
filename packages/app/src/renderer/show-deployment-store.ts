import { createStore } from "zustand/vanilla";
import { loadShowDeployment, saveShowDeployment } from "#/logic/show-deployment.ts";
import type { ReadableStore } from "./view-store.ts";

/** Whether the deployment is shown: the deployment layer reads it, "Show deployment" sets it. */
export type ShowDeploymentStore = ReadableStore<boolean> & {
  /** Applies and saves the choice. */
  setShown(shown: boolean): void;
};

type ShowDeploymentStorage = () => Pick<Storage, "getItem" | "setItem">;

const getLocalStorage: ShowDeploymentStorage = () => localStorage;

// req: deploy.show
export function createShowDeploymentStore(
  getStorage: ShowDeploymentStorage = getLocalStorage,
): ShowDeploymentStore {
  const { setState, ...read } = createStore(() => loadShowDeployment(getStorage));
  return {
    ...read,
    setShown(next) {
      saveShowDeployment(getStorage, next);
      setState(next);
    },
  };
}
