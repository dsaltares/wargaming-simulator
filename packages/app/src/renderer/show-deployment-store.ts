import { loadShowDeployment, saveShowDeployment } from "#/logic/show-deployment.ts";

/** Whether the deployment is shown: the deployment layer reads it, "Show deployment" sets it. */
export type ShowDeploymentStore = {
  getShown(): boolean;
  /** Applies and saves the choice. */
  setShown(shown: boolean): void;
  /** Called when the choice changes; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
};

type ShowDeploymentStorage = () => Pick<Storage, "getItem" | "setItem">;

const getLocalStorage: ShowDeploymentStorage = () => localStorage;

// req: deploy.show
export function createShowDeploymentStore(
  getStorage: ShowDeploymentStorage = getLocalStorage,
): ShowDeploymentStore {
  let shown = loadShowDeployment(getStorage);
  const listeners = new Set<() => void>();
  return {
    getShown: () => shown,
    setShown(next) {
      saveShowDeployment(getStorage, next);
      if (next !== shown) {
        shown = next;
        for (const listener of [...listeners]) {
          listener();
        }
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
