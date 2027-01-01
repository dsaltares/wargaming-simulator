import { createContext, useContext } from "react";
import type { OpenTable } from "#/logic/table-access.ts";

/** Browser tests connect shared tables to a fake server; the page opens a WebSocket without one. */
export const OpenTableContext = createContext<OpenTable | undefined>(undefined);

export function useOpenTable(): OpenTable | undefined {
  return useContext(OpenTableContext);
}
