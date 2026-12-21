import { decodeJson, encodeJson } from "@wargaming/core/codec.ts";
import { z } from "zod";

// req: deploy.show
export const SHOW_DEPLOYMENT_STORAGE_KEY = "wargaming.show-deployment";
const ShowDeploymentSchema = z.boolean();

// req: deploy.show
/** The saved "Show deployment" choice: only JSON `false` hides; anything else, or nothing, shows. */
export function readShowDeployment(text: string | null): boolean {
  if (text === null) {
    return true;
  }
  const result = decodeJson(ShowDeploymentSchema, text);
  return result.ok ? result.value : true;
}

// req: deploy.show
export function loadShowDeployment(getStorage: () => Pick<Storage, "getItem">): boolean {
  try {
    return readShowDeployment(getStorage().getItem(SHOW_DEPLOYMENT_STORAGE_KEY));
  } catch {
    return true;
  }
}

// req: deploy.show
export function saveShowDeployment(
  getStorage: () => Pick<Storage, "setItem">,
  shown: boolean,
): void {
  try {
    getStorage().setItem(SHOW_DEPLOYMENT_STORAGE_KEY, encodeJson(ShowDeploymentSchema, shown));
  } catch {
    // Storage can be full or disabled; the choice still applies for this visit.
  }
}
