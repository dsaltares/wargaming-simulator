import { z } from "zod";
import { storedChoice } from "./browser-storage.ts";

// req: deploy.show
export const SHOW_DEPLOYMENT_STORAGE_KEY = "wargaming.show-deployment";

// req: deploy.show
export const {
  parse: readShowDeployment,
  load: loadShowDeployment,
  save: saveShowDeployment,
} = storedChoice(SHOW_DEPLOYMENT_STORAGE_KEY, z.boolean(), true);
