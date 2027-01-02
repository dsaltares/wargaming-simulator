import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import { canOfferFinish } from "#/logic/finish-game.ts";
import { type FinishedGame, isFinishedToPlayer } from "#/logic/finished-game.ts";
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
import { FinishGameDialog } from "./finish-game-dialog.tsx";
import { type FinishedDialog, FinishedGameShown } from "./finished-game.tsx";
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

type PlayerActionsProps = {
  game: ShownGame;
  inviteToken: string;
  /** Opens "Finish game" with the players shown now. */
  onFinish: (players: readonly string[]) => void;
};

// req: lobby.game-page
// req: online.open
// req: result.finish
function PlayerActions({ game, inviteToken, onFinish }: PlayerActionsProps) {
  return (
    <div className="flex flex-wrap items-start justify-center gap-3">
      <Button asChild>
        <Link to={tablePathOf(game.id)}>Open table</Link>
      </Button>
      {canOfferFinish(game.players) && (
        <Button variant="outline" onClick={() => onFinish(game.players)}>
          Finish game…
        </Button>
      )}
      <LeaveGameDialog game={game} />
      {hasFreeSeat(game) && <CopyInviteLink game={game} inviteToken={inviteToken} />}
    </div>
  );
}

// req: lobby.game-page
// req: lobby.join
type GameShownProps = {
  game: Exclude<GameView, { finished: true } | FinishedGame>;
  status: ReactNode;
  invite: string | undefined;
  onFinish: (players: readonly string[]) => void;
};

function GameShown({ game, status, invite, onFinish }: GameShownProps) {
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
      {game.role === "player" && (
        <PlayerActions game={game} inviteToken={game.inviteToken} onFinish={onFinish} />
      )}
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

// req: result.page
// req: result.reopen
// req: result.remove
/**
 * While one of a finished game's dialogs is open, the page keeps showing the game as it was when the dialog opened,
 * though it is asked again every 5 seconds: another player reopening it doesn't take the dialog away.
 */
function useHeldWhileDialogOpen(data: GameView | null | undefined) {
  const [held, setHeld] = useState<{ game: FinishedGame; dialog: FinishedDialog } | null>(null);
  const changeDialog = (game: FinishedGame, dialog: FinishedDialog) =>
    setHeld(dialog === null ? null : { game, dialog });
  return { shown: held?.game ?? data, dialog: held?.dialog ?? null, changeDialog };
}

// req: result.finish
// req: result.server
/**
 * "Finish game" keeps the players it opened with, and stays open while the page behind it is asked again every 5
 * seconds, even if that shows other players or the game finished by someone else.
 */
function useFinishing() {
  const [players, setPlayers] = useState<readonly string[] | null>(null);
  return {
    players: players ?? [],
    open: players !== null,
    start: (shown: readonly string[]) => setPlayers([...shown]),
    onOpenChange: (open: boolean) => {
      if (!open) {
        setPlayers(null);
      }
    },
  };
}

// req: lobby.game-page
// req: lobby.access
// req: lobby.refresh
// req: result.private
// req: result.page
// req: result.finish
export function GamePage() {
  const id = useParams().id ?? "";
  const invite = useSearchParams()[0].get("invite") ?? undefined;
  const { data, error } = useQuery(
    useTrpc().lobby.game.queryOptions({ id, invite }, LOBBY_QUERY_OPTIONS),
  );
  const { shown, dialog, changeDialog } = useHeldWhileDialogOpen(data);
  const finishing = useFinishing();
  const status = <LobbyQueryStatus error={error} />;
  return (
    <PageLayout>
      {shown === undefined && status}
      {shown === null && <GameNotShown title={GAME_NOT_FOUND} status={status} />}
      {shown && isFinishedToVisitor(shown) && (
        <GameNotShown title={GAME_FINISHED} status={status} />
      )}
      {shown && isFinishedToPlayer(shown) && (
        <FinishedGameShown
          game={shown}
          status={status}
          dialog={dialog}
          onDialogChange={(next) => changeDialog(shown, next)}
        />
      )}
      {shown && !isFinishedToVisitor(shown) && !isFinishedToPlayer(shown) && (
        <GameShown game={shown} status={status} invite={invite} onFinish={finishing.start} />
      )}
      <FinishGameDialog
        id={id}
        players={finishing.players}
        open={finishing.open}
        onOpenChange={finishing.onOpenChange}
      />
    </PageLayout>
  );
}
