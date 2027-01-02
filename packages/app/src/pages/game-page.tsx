import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import {
  COPIED,
  COPY_REFUSED,
  GAME_FINISHED,
  GAME_NOT_FOUND,
  gameDetailsOf,
  hasFreeSeat,
  inviteLinkOf,
  isFinishedToVisitor,
  type ShownGame,
} from "#/logic/game-page.ts";
import { tablePathOf } from "#/logic/table-access.ts";
import { JoinGameForm } from "./join-game-form.tsx";
import { LeaveGameDialog } from "./leave-game-dialog.tsx";
import { LOBBY_QUERY_OPTIONS, LobbyQueryStatus } from "./lobby-query.tsx";
import { PageLayout } from "./page-layout.tsx";
import { type GameView, useTrpc } from "./trpc-client.ts";

type CopyState = "idle" | "copied" | "refused";

// req: lobby.invite
function CopyInviteLink({ game, inviteToken }: { game: ShownGame; inviteToken: string }) {
  const [state, setState] = useState<CopyState>("idle");
  const link = inviteLinkOf(window.location.origin, game.id, inviteToken);
  const copy = async () => {
    setState("idle");
    try {
      // Outside a secure context `navigator.clipboard` is undefined, so this throws too.
      await navigator.clipboard.writeText(link);
      setState("copied");
    } catch {
      setState("refused");
    }
  };
  return (
    <div className="grid justify-items-center gap-2">
      <Button variant="outline" onClick={() => void copy()}>
        Copy invite link
      </Button>
      <p role="status" className="min-h-5 text-sm wrap-anywhere">
        {state === "copied" && COPIED}
        {state === "refused" && (
          <>
            {COPY_REFUSED} <span className="select-all font-mono">{link}</span>
          </>
        )}
      </p>
    </div>
  );
}

// req: lobby.game-page
// req: online.open
function PlayerActions({ game, inviteToken }: { game: ShownGame; inviteToken: string }) {
  return (
    <div className="flex flex-wrap items-start justify-center gap-3">
      <Button asChild>
        <Link to={tablePathOf(game.id)}>Open table</Link>
      </Button>
      <LeaveGameDialog game={game} />
      {hasFreeSeat(game) && <CopyInviteLink game={game} inviteToken={inviteToken} />}
    </div>
  );
}

// req: lobby.game-page
// req: lobby.join
type GameShownProps = {
  game: Exclude<GameView, { finished: true }>;
  status: ReactNode;
  invite: string | undefined;
};

function GameShown({ game, status, invite }: GameShownProps) {
  const { name, details, players } = gameDetailsOf(game);
  return (
    <>
      <h1 className="text-2xl font-semibold wrap-anywhere">{name}</h1>
      {status}
      <p className="text-muted-foreground">{details}</p>
      <ul aria-label="Players" className="grid gap-1 wrap-anywhere">
        {players.map((player) => (
          <li key={player}>{player}</li>
        ))}
      </ul>
      {game.role === "player" && <PlayerActions game={game} inviteToken={game.inviteToken} />}
      {game.role === "visitor" && (
        <JoinGameForm game={game} needsPassword={game.needsPassword} invite={invite} />
      )}
    </>
  );
}

// req: lobby.game-page
// req: result.private
function GameNotShown({ title, status }: { title: string; status: ReactNode }) {
  return (
    <>
      <h1 className="text-2xl font-semibold">{title}</h1>
      {status}
      <Link to="/games" className="underline underline-offset-4">
        Go to the online games
      </Link>
    </>
  );
}

// req: lobby.game-page
// req: lobby.access
// req: lobby.refresh
// req: result.private
export function GamePage() {
  const id = useParams().id ?? "";
  const invite = useSearchParams()[0].get("invite") ?? undefined;
  const { data, error } = useQuery(
    useTrpc().lobby.game.queryOptions({ id, invite }, LOBBY_QUERY_OPTIONS),
  );
  const status = <LobbyQueryStatus error={error} />;
  return (
    <PageLayout>
      {data === undefined && status}
      {data === null && <GameNotShown title={GAME_NOT_FOUND} status={status} />}
      {data && isFinishedToVisitor(data) && <GameNotShown title={GAME_FINISHED} status={status} />}
      {data && !isFinishedToVisitor(data) && (
        <GameShown game={data} status={status} invite={invite} />
      )}
    </PageLayout>
  );
}
