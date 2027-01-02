import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import { canOfferConcede } from "#/logic/concede.ts";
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
import { ConcedeDialog } from "./concede-dialog.tsx";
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

/** The game's result dialogs, each opened with the players shown then. */
type ResultDialog = "finish" | "concede";

type OpenResultDialog = (dialog: ResultDialog, players: readonly string[]) => void;

type PlayerActionsProps = { game: ShownGame; inviteToken: string; onOpen: OpenResultDialog };

// req: lobby.game-page
// req: online.open
// req: result.finish
// req: result.concede
function PlayerActions({ game, inviteToken, onOpen }: PlayerActionsProps) {
  return (
    <div className="flex flex-wrap items-start justify-center gap-3">
      <Button asChild>
        <Link to={tablePathOf(game.id)}>Open table</Link>
      </Button>
      {canOfferFinish(game.players) && (
        <Button variant="outline" onClick={() => onOpen("finish", game.players)}>
          Finish game…
        </Button>
      )}
      {canOfferConcede(game.players) && (
        <Button variant="outline" onClick={() => onOpen("concede", game.players)}>
          Concede…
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
  onOpen: OpenResultDialog;
};

function GameShown({ game, status, invite, onOpen }: GameShownProps) {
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
        <PlayerActions game={game} inviteToken={game.inviteToken} onOpen={onOpen} />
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
// req: result.concede
// req: result.server
/**
 * "Finish game" and "Concede" keep the players they opened with, and stay open while the page behind is asked again
 * every 5 seconds, even if that shows other players or the game finished by someone else.
 */
function useResultDialog() {
  const [opened, setOpened] = useState<ResultDialog | null>(null);
  // Kept after closing, so the dialog doesn't change while it fades out.
  const [players, setPlayers] = useState<readonly string[]>([]);
  const propsOf = (dialog: ResultDialog) => ({
    players,
    open: opened === dialog,
    onOpenChange: (open: boolean) => {
      if (!open) {
        setOpened(null);
      }
    },
  });
  const start: OpenResultDialog = (dialog, shown) => {
    setPlayers([...shown]);
    setOpened(dialog);
  };
  return { start, propsOf };
}

// req: lobby.game-page
// req: lobby.access
// req: lobby.refresh
// req: result.private
// req: result.page
// req: result.finish
// req: result.concede
export function GamePage() {
  const id = useParams().id ?? "";
  const invite = useSearchParams()[0].get("invite") ?? undefined;
  const { data, error } = useQuery(
    useTrpc().lobby.game.queryOptions({ id, invite }, LOBBY_QUERY_OPTIONS),
  );
  const { shown, dialog, changeDialog } = useHeldWhileDialogOpen(data);
  const results = useResultDialog();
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
        <GameShown game={shown} status={status} invite={invite} onOpen={results.start} />
      )}
      <FinishGameDialog id={id} {...results.propsOf("finish")} />
      <ConcedeDialog id={id} {...results.propsOf("concede")} />
    </PageLayout>
  );
}
