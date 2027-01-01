import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import {
  COPIED,
  COPY_REFUSED,
  GAME_NOT_FOUND,
  gameDetailsOf,
  hasFreeSeat,
  inviteLinkOf,
  NOT_AVAILABLE_YET,
  type ShownGame,
} from "#/logic/game-page.ts";
import { LeaveGameDialog } from "./leave-game-dialog.tsx";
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
function PlayerActions({ game, inviteToken }: { game: ShownGame; inviteToken: string }) {
  return (
    <>
      <p className="text-muted-foreground">{NOT_AVAILABLE_YET}</p>
      <div className="flex flex-wrap items-start justify-center gap-3">
        <LeaveGameDialog game={game} />
        {hasFreeSeat(game) && <CopyInviteLink game={game} inviteToken={inviteToken} />}
      </div>
    </>
  );
}

// req: lobby.game-page
function GameShown({ game }: { game: GameView }) {
  const { name, details, players } = gameDetailsOf(game);
  return (
    <>
      <h1 className="text-2xl font-semibold wrap-anywhere">{name}</h1>
      <p className="text-muted-foreground">{details}</p>
      <ul aria-label="Players" className="grid gap-1 wrap-anywhere">
        {players.map((player) => (
          <li key={player}>{player}</li>
        ))}
      </ul>
      {game.role === "player" && <PlayerActions game={game} inviteToken={game.inviteToken} />}
    </>
  );
}

// req: lobby.game-page
function GameNotFound() {
  return (
    <>
      <h1 className="text-2xl font-semibold">{GAME_NOT_FOUND}</h1>
      <Link to="/games" className="underline underline-offset-4">
        Go to the online games
      </Link>
    </>
  );
}

// req: lobby.game-page
// req: lobby.access
export function GamePage() {
  const id = useParams().id ?? "";
  const invite = useSearchParams()[0].get("invite") ?? undefined;
  const { data } = useQuery(useTrpc().lobby.game.queryOptions({ id, invite }));
  return (
    <PageLayout>
      {data === null && <GameNotFound />}
      {data !== null && data !== undefined && <GameShown game={data} />}
    </PageLayout>
  );
}
