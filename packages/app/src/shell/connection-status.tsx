import { Button } from "#/components/ui/button.tsx";
import { connectionMessage } from "#/logic/connection-message.ts";
import { type OnlineTable, useConnection, useResult } from "./online-table.ts";

type ConnectionStatusProps = {
  online: OnlineTable;
  /** What "Reload" does; the page's own reload by default. */
  onReload?: () => void;
};

// req: online.disconnected
// req: online.hash
// req: result.table
/**
 * The message about the connection, or that the game is finished. The live region stays mounted
 * while connected, so that a screen reader hears each message as it arrives.
 */
export function ConnectionStatus({ online, onReload }: ConnectionStatusProps) {
  const message = connectionMessage(useConnection(online), useResult(online));
  return (
    <div
      role="status"
      aria-label="Connection"
      className={
        message === null
          ? "sr-only"
          : "pointer-events-auto flex max-w-[min(100%,28rem)] flex-wrap items-center gap-2 rounded-md border bg-background p-3 text-sm shadow-lg"
      }
    >
      {message === null ? null : <p>{message.text}</p>}
      {message?.reload ? (
        <Button size="sm" onClick={onReload ?? (() => window.location.reload())}>
          Reload
        </Button>
      ) : null}
    </div>
  );
}
