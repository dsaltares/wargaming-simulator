import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "#/components/ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "#/components/ui/dialog.tsx";
import {
  REOPEN_EXPLAINED,
  REOPEN_QUESTION,
  type ReopenAnswer,
  reopenMessageOf,
} from "#/logic/finished-game.ts";
import { gameRequestFailureMessage } from "#/logic/game-page.ts";
import { FormMessage } from "./form-field.tsx";
import { useTrpc } from "./trpc-client.ts";
import { trpcRequest, useSingleRequest } from "./use-request.ts";

function useReopenGame(id: string, close: () => void) {
  const trpc = useTrpc();
  const queryClient = useQueryClient();
  const reopen = useMutation(trpc.lobby.reopen.mutationOptions());
  const { pending, run } = useSingleRequest();
  const [message, setMessage] = useState<string | null>(null);

  const confirm = async () => {
    setMessage(null);
    const sent: { answer?: ReopenAnswer } = {};
    const failure = await run(() =>
      trpcRequest(async () => {
        sent.answer = (await reopen.mutateAsync({ id })).result;
        if (reopenMessageOf(sent.answer) === null) {
          // Before closing, so the page behind never shows the old answer without the dialog.
          await queryClient.invalidateQueries({ queryKey: trpc.lobby.pathKey() });
        }
      }),
    );
    if (failure === "busy") {
      return;
    }
    const shown =
      failure === null ? reopenMessageOf(sent.answer) : gameRequestFailureMessage(failure);
    if (shown === null) {
      close();
    }
    setMessage(shown);
  };
  return { pending, message, confirm, clearMessage: () => setMessage(null) };
}

type DialogProps = { id: string; open: boolean; onOpenChange: (open: boolean) => void };

// req: result.reopen
export function ReopenGameDialog({ id, open, onOpenChange }: DialogProps) {
  const { pending, message, confirm, clearMessage } = useReopenGame(id, () => onOpenChange(false));
  const changeOpen = (next: boolean) => {
    clearMessage();
    onOpenChange(next);
  };
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">Reopen game</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{REOPEN_QUESTION}</DialogTitle>
          <DialogDescription>{REOPEN_EXPLAINED}</DialogDescription>
        </DialogHeader>
        <FormMessage message={message} />
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </DialogClose>
          <Button
            type="button" // Not disabled: a focused button that is disabled drops the focus to the page.
            aria-disabled={pending}
            onClick={() => void confirm()}
          >
            Reopen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
