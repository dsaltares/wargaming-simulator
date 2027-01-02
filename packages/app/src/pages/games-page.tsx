import { useQuery } from "@tanstack/react-query";
import { LockIcon } from "lucide-react";
import { useId } from "react";
import { Link } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import { type GameList, type GameRow, gameListsOf } from "#/logic/game-lists.ts";
import { LOBBY_QUERY_OPTIONS, LobbyQueryStatus } from "./lobby-query.tsx";
import { PageLayout } from "./page-layout.tsx";
import { useTrpc } from "./trpc-client.ts";

// req: lobby.open-games
// req: lobby.my-games
function GameRowLink({ row }: { row: GameRow }) {
  return (
    <li>
      <Link
        to={row.path}
        className="grid gap-1 rounded-md border p-3 wrap-anywhere hover:bg-accent"
      >
        <span className="flex items-start gap-2 font-medium">
          <span className="min-w-0">{row.name}</span>
          {row.isPrivate && (
            <span className="mt-1 shrink-0">
              <LockIcon aria-hidden className="size-4" />
              <span className="sr-only">Private</span>
            </span>
          )}
        </span>
        <span className="text-muted-foreground text-sm">{row.details}</span>
        <span className="text-sm">{row.players}</span>
      </Link>
    </li>
  );
}

function GameListSection({ list }: { list: GameList }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="grid gap-3">
      <h2 id={headingId} className="font-semibold text-lg">
        {list.title}
      </h2>
      {list.empty !== null && <p className="text-muted-foreground">{list.empty}</p>}
      {list.rows.length > 0 && (
        <ul className="grid gap-2">
          {list.rows.map((row) => (
            <GameRowLink key={row.id} row={row} />
          ))}
        </ul>
      )}
    </section>
  );
}

// req: lobby.access
// req: lobby.my-games
// req: lobby.open-games
// req: lobby.create
// req: lobby.refresh
// req: past.list
export function GamesPage() {
  const { data, error } = useQuery(
    useTrpc().lobby.list.queryOptions(undefined, LOBBY_QUERY_OPTIONS),
  );
  return (
    <PageLayout>
      <h1 className="text-2xl font-semibold">Online games</h1>
      <LobbyQueryStatus error={error} />
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild>
          <Link to="/games/new">New game</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/games/past">Past games</Link>
        </Button>
      </div>
      <div className="grid w-full max-w-xl gap-8 text-left">
        {gameListsOf(data).map((list) => (
          <GameListSection key={list.title} list={list} />
        ))}
      </div>
    </PageLayout>
  );
}
