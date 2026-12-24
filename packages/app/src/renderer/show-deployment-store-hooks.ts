import { useStore } from "zustand/react";
import type { ShowDeploymentStore } from "./show-deployment-store.ts";

// req: deploy.show
export function useShowDeployment(showDeployment: ShowDeploymentStore): boolean {
  return useStore(showDeployment);
}
