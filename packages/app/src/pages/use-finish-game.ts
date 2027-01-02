import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { FinishChoice } from "@wargaming/core/model/game-result.ts";
import { useRef, useState } from "react";
import { type FinishAnswer, finishMessageOf } from "#/logic/finish-game.ts";
import { gameRequestFailureMessage } from "#/logic/game-page.ts";
import { useTrpc } from "./trpc-client.ts";
import { trpcRequest, useSingleRequest } from "./use-request.ts";

// req: result.finish
// req: result.concede
// req: result.server
/** Sends `lobby.finish` one at a time, and closes on success or keeps the message the answer shows. */
export function useFinishGame(id: string, players: readonly string[], close: () => void) {
  const trpc = useTrpc();
  const queryClient = useQueryClient();
  const finish = useMutation(trpc.lobby.finish.mutationOptions());
  const { pending, run } = useSingleRequest();
  const [message, setMessage] = useState<string | null>(null);

  const confirm = async (result: FinishChoice) => {
    setMessage(null);
    const sent: { answer?: FinishAnswer } = {};
    const failure = await run(() =>
      trpcRequest(async () => {
        sent.answer = (await finish.mutateAsync({ id, players: [...players], result })).result;
        if (finishMessageOf(sent.answer) === null) {
          // Before closing, so the page, "My games" and "Past games" show the result at once.
          await queryClient.invalidateQueries({ queryKey: trpc.lobby.pathKey() });
        }
      }),
    );
    if (failure === "busy") {
      return;
    }
    const shown =
      failure === null ? finishMessageOf(sent.answer) : gameRequestFailureMessage(failure);
    if (shown === null) {
      close();
    }
    setMessage(shown);
  };
  return { pending, message, confirm };
}

/** A dialog's focus handlers that give the focus back to whatever had it when it opened, the page or the table. */
export function useReturnFocus() {
  const opener = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus: () => {
      opener.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    },
    onCloseAutoFocus: (event: Event) => {
      if (opener.current?.isConnected) {
        event.preventDefault();
        opener.current.focus();
      }
    },
  };
}
