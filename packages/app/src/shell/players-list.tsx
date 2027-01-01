import { useId, useSyncExternalStore } from "react";
import { PLAYERS_LIST_LABEL, type PlayerRow, playerRows } from "#/logic/players-list.ts";
import type { OnlineTable } from "./online-table.ts";

function Mark({ mark }: Pick<PlayerRow, "mark">) {
  return (
    <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
      <span
        aria-hidden="true"
        className={
          mark === "connected"
            ? "size-2 rounded-full bg-foreground"
            : "size-2 rounded-full border border-muted-foreground"
        }
      />
      {mark}
    </span>
  );
}

// req: online.presence
/** "Players in this game", at the bottom left of the 3D view; it lets every pointer through to the table. */
export function PlayersList({ online }: { online: OnlineTable }) {
  const id = useId();
  const presence = useSyncExternalStore(online.subscribe, online.getPresence);
  const connection = useSyncExternalStore(online.subscribe, online.getConnection);
  const rows = playerRows(presence, { me: online.me, connected: connection === "connected" });
  return (
    <section
      aria-labelledby={id}
      className="pointer-events-none absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] flex-col gap-1 rounded-md border bg-background p-2 text-xs shadow-lg"
    >
      <h2 id={id} className="font-semibold">
        {PLAYERS_LIST_LABEL}
      </h2>
      <ul aria-labelledby={id} className="grid gap-0.5">
        {rows.map(({ username, name, mark }) => (
          <li key={username} className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 flex-1 truncate">{name}</span> <Mark mark={mark} />
          </li>
        ))}
      </ul>
    </section>
  );
}
