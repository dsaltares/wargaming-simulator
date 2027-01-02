import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "#/components/ui/dialog.tsx";
import { gameRequestFailureMessage, leaveWarningOf, type ShownGame } from "#/logic/game-page.ts";
import { ConfirmFooter } from "./confirm-footer.tsx";
import { useTrpc } from "./trpc-client.ts";
import { trpcRequest, useSingleRequest } from "./use-request.ts";

// req: lobby.leave
// req: result.remove
/** Leaves the game, then opens `then`: removing a past game is leaving it. */
export function useLeaveGame(id: string, then: string) {
  const trpc = useTrpc();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const leave = useMutation(trpc.lobby.leave.mutationOptions());
  const { pending, run } = useSingleRequest();
  const [message, setMessage] = useState<string | null>(null);

  const confirm = async () => {
    setMessage(null);
    const failure = await run(() => trpcRequest(() => leave.mutateAsync({ id })));
    if (failure === null) {
      // Away first, so the page doesn't refetch a game its player has just left.
      await navigate(then);
      void queryClient.invalidateQueries({ queryKey: trpc.lobby.pathKey() });
    } else if (failure !== "busy") {
      setMessage(gameRequestFailureMessage(failure));
    }
  };
  return { pending, message, confirm, clearMessage: () => setMessage(null) };
}

// req: lobby.leave
// req: result.leave-hint
export function LeaveGameDialog({ game }: { game: ShownGame }) {
  const { pending, message, confirm, clearMessage } = useLeaveGame(game.id, "/games");
  return (
    <Dialog onOpenChange={clearMessage}>
      <DialogTrigger asChild>
        <Button variant="outline">Leave</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Leave this game?</DialogTitle>
          <DialogDescription>{leaveWarningOf(game)}</DialogDescription>
        </DialogHeader>
        <ConfirmFooter
          message={message}
          pending={pending}
          label="Leave"
          onConfirm={() => void confirm()}
        />
      </DialogContent>
    </Dialog>
  );
}
