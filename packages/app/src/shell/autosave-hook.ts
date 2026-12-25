import { useEffect } from "react";
import { toast } from "sonner";
import type { AppStore } from "./app-store.ts";
import { type AutosaveStorage, attachAutosave } from "./autosave.ts";

type AutosaveOptions = { autosave?: AutosaveStorage; restoreMessage?: string };

// req: autosave.write, autosave.restore
export function useAutosave(store: AppStore, { autosave, restoreMessage }: AutosaveOptions): void {
  useEffect(() => {
    if (autosave === undefined) {
      return;
    }
    return attachAutosave(store, autosave, (message) => toast(message));
  }, [store, autosave]);
  useEffect(() => {
    if (restoreMessage !== undefined) {
      // A fixed id keeps StrictMode's second effect run from showing it twice.
      toast(restoreMessage, { id: restoreMessage });
    }
  }, [restoreMessage]);
}
