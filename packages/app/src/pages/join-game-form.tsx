import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GAME_LIMIT_MESSAGE } from "@wargaming/core/model/lobby.ts";
import { type FormEvent, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import { TOO_MANY_MESSAGE } from "#/logic/form.ts";
import {
  GAME_FINISHED,
  GAME_FULL,
  GAME_NOT_FOUND,
  gameRequestFailureMessage,
  hasFreeSeat,
  type ShownGame,
  WRONG_PASSWORD,
} from "#/logic/game-page.ts";
import { FormField, FormMessage } from "./form-field.tsx";
import { type JoinResult, useTrpc } from "./trpc-client.ts";
import { trpcRequest, useSingleRequest } from "./use-request.ts";

type JoinMessages = { password?: string; form: string | null };

const NO_MESSAGES: JoinMessages = { form: null };

type JoinRefusal = Exclude<JoinResult, "joined">;

// req: lobby.join
// req: lobby.join-private
// req: lobby.guesses
// req: lobby.limit
// req: result.private
const JOIN_MESSAGES: Record<JoinRefusal, string> = {
  full: GAME_FULL,
  "wrong-password": WRONG_PASSWORD,
  "too-many-games": GAME_LIMIT_MESSAGE,
  "too-many-attempts": TOO_MANY_MESSAGE,
  "not-found": GAME_NOT_FOUND,
  finished: GAME_FINISHED,
};

/** The message for a "Join" that put nobody in the game: a wrong password's goes under the field. */
function messagesOf(
  result: JoinRefusal,
  { asksPassword }: { asksPassword: boolean },
): JoinMessages {
  const message = JOIN_MESSAGES[result];
  return asksPassword && result === "wrong-password"
    ? { password: message, form: null }
    : { form: message };
}

function useJoinGame(id: string, invite: string | undefined) {
  const trpc = useTrpc();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const join = useMutation(trpc.lobby.join.mutationOptions());
  const { pending, run } = useSingleRequest();
  const [messages, setMessages] = useState<JoinMessages>(NO_MESSAGES);

  const submit = async (password: string | undefined) => {
    setMessages(NO_MESSAGES);
    const answer: { result?: JoinResult } = {};
    const failure = await run(() =>
      trpcRequest(async () => {
        answer.result = (await join.mutateAsync({ id, password, invite })).result;
      }),
    );
    if (failure === "busy") {
      return;
    }
    if (failure !== null || answer.result === undefined) {
      setMessages({ form: gameRequestFailureMessage(failure ?? { kind: "unreachable" }) });
      return;
    }
    const { result } = answer;
    if (result === "joined") {
      // req: lobby.invite
      // Replaced, so that neither the address nor Back holds the invite's secret.
      await navigate(`/games/${encodeURIComponent(id)}`, { replace: true });
    } else {
      setMessages(messagesOf(result, { asksPassword: password !== undefined }));
    }
    void queryClient.invalidateQueries({ queryKey: trpc.lobby.pathKey() });
  };
  return { pending, messages, submit };
}

type JoinGameFormProps = { game: ShownGame; needsPassword: boolean; invite: string | undefined };

// req: lobby.join
// req: lobby.join-private
// req: lobby.invite
export function JoinGameForm({ game, needsPassword, invite }: JoinGameFormProps) {
  const { pending, messages, submit } = useJoinGame(game.id, invite);
  if (!hasFreeSeat(game)) {
    return <p className="font-medium">{GAME_FULL}</p>;
  }
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get("password");
    void submit(needsPassword ? String(password ?? "") : undefined);
  };
  return (
    <form noValidate className="grid w-full max-w-sm gap-4" onSubmit={onSubmit}>
      {needsPassword && (
        // A game's password, not the account's: the browser mustn't offer or save it.
        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="off"
          data-1p-ignore
          data-lpignore="true"
          error={messages.password}
        />
      )}
      <FormMessage message={messages.form} />
      <Button type="submit" disabled={pending}>
        Join
      </Button>
    </form>
  );
}
