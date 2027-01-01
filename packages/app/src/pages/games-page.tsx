import { useQuery } from "@tanstack/react-query";
import { GAME_CATALOGUE } from "@wargaming/core/model/game-id.ts";
import { LockIcon } from "lucide-react";
import { useId } from "react";
import { Link } from "react-router";
import { PageLayout } from "./page-layout.tsx";
import { type GameSummary, useTrpc } from "./trpc-client.ts";

const NO_GAMES_OF_MINE = "You aren't in any games yet.";
const NO_OPEN_GAMES = "No open games. Create one and invite a friend.";

// req: lobby.open-games
// req: lobby.my-games
function GameRow({ game }: { game: GameSummary }) {
  return (
    <li>
      <Link
        to={`/games/${game.id}`}
        className="grid gap-1 rounded-md border p-3 wrap-anywhere hover:bg-accent"
      >
        <span className="flex items-start gap-2 font-medium">
          <span className="min-w-0">{game.name}</span>
          {game.isPrivate && (
            <span className="mt-1 shrink-0">
              <LockIcon aria-hidden className="size-4" />
              <span className="sr-only">Private</span>
            </span>
          )}
        </span>
        <span className="text-muted-foreground text-sm">
          {`${GAME_CATALOGUE[game.game].name} · ${game.players.length} of ${game.seats} players`}
        </span>
        <span className="text-sm">{game.players.join(", ")}</span>
      </Link>
    </li>
  );
}

function GameRows({ games, empty }: { games: GameSummary[]; empty: string }) {
  if (games.length === 0) {
    return <p className="text-muted-foreground">{empty}</p>;
  }
  return (
    <ul className="grid gap-2">
      {games.map((game) => (
        <GameRow key={game.id} game={game} />
      ))}
    </ul>
  );
}

/** One of the lists; its rows, or what it reads when empty, only once they have loaded. */
function GameList({
  title,
  games,
  empty,
}: {
  title: string;
  games: GameSummary[] | undefined;
  empty: string;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="grid gap-3">
      <h2 id={headingId} className="font-semibold text-lg">
        {title}
      </h2>
      {games === undefined ? null : <GameRows games={games} empty={empty} />}
    </section>
  );
}

// req: lobby.access
// req: lobby.my-games
// req: lobby.open-games
export function GamesPage() {
  const { data } = useQuery(useTrpc().lobby.list.queryOptions());
  return (
    <PageLayout>
      <h1 className="text-2xl font-semibold">Online games</h1>
      <div className="grid w-full max-w-xl gap-8 text-left">
        <GameList title="My games" games={data?.myGames} empty={NO_GAMES_OF_MINE} />
        <GameList title="Open games" games={data?.openGames} empty={NO_OPEN_GAMES} />
      </div>
    </PageLayout>
  );
}
