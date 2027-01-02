import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { Button } from "#/components/ui/button.tsx";
import { Checkbox } from "#/components/ui/checkbox.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "#/components/ui/dialog.tsx";
import { Label } from "#/components/ui/label.tsx";
import { RadioGroup, RadioGroupItem } from "#/components/ui/radio-group.tsx";
import {
  canFinish,
  choiceOf,
  EMPTY_DRAFT,
  FINISH_EXPLAINED,
  FINISH_TITLE,
  type FinishAnswer,
  type FinishDraft,
  finishMessageOf,
  finishOptionsOf,
  RESULT_GROUP,
  showsWinners,
  tickWinner,
  WINNERS_GROUP,
} from "#/logic/finish-game.ts";
import { gameRequestFailureMessage } from "#/logic/game-page.ts";
import { FormMessage } from "./form-field.tsx";
import { useTrpc } from "./trpc-client.ts";
import { trpcRequest, useSingleRequest } from "./use-request.ts";

// req: result.finish
// req: result.server
function useFinishGame(id: string, players: readonly string[], close: () => void) {
  const trpc = useTrpc();
  const queryClient = useQueryClient();
  const finish = useMutation(trpc.lobby.finish.mutationOptions());
  const { pending, run } = useSingleRequest();
  const [message, setMessage] = useState<string | null>(null);

  const confirm = async (draft: FinishDraft) => {
    const result = choiceOf(players, draft);
    if (result === null) {
      return;
    }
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

type WinnersProps = {
  players: readonly string[];
  draft: FinishDraft;
  onChange: (draft: FinishDraft) => void;
};

// req: result.choices
function WinnerBoxes({ players, draft, onChange }: WinnersProps) {
  const id = useId();
  return (
    <fieldset aria-label={WINNERS_GROUP} className="grid min-w-0 gap-2 ps-6">
      {players.map((player, position) => (
        <div key={player} className="flex items-center gap-2">
          <Checkbox
            id={`${id}-${position}`}
            checked={draft.ticked.includes(player)}
            onCheckedChange={(state) =>
              onChange(tickWinner(draft, { player, ticked: state === true }))
            }
          />
          <Label htmlFor={`${id}-${position}`} className="wrap-anywhere">
            {player}
          </Label>
        </div>
      ))}
    </fieldset>
  );
}

// req: result.choices
function ResultChoices({ players, draft, onChange }: WinnersProps) {
  const id = useId();
  return (
    <RadioGroup
      aria-label={RESULT_GROUP}
      value={draft.option ?? ""}
      onValueChange={(option) => onChange({ ...draft, option })}
    >
      {finishOptionsOf(players).map((option) => (
        <div key={option.value} className="grid gap-2">
          <div className="flex items-center gap-2">
            <RadioGroupItem id={`${id}-${option.value}`} value={option.value} />
            <Label htmlFor={`${id}-${option.value}`} className="wrap-anywhere">
              {option.label}
            </Label>
          </div>
          {option.value === draft.option && showsWinners(draft) && (
            <WinnerBoxes players={players} draft={draft} onChange={onChange} />
          )}
        </div>
      ))}
    </RadioGroup>
  );
}

type FormProps = { id: string; players: readonly string[]; close: () => void };

// req: result.finish
// req: result.choices
/** Inside the dialog's content, so that it starts with nothing chosen each time the dialog opens. */
function FinishGameForm({ id, players, close }: FormProps) {
  const [draft, setDraft] = useState<FinishDraft>(EMPTY_DRAFT);
  const { pending, message, confirm } = useFinishGame(id, players, close);
  return (
    <>
      <ResultChoices players={players} draft={draft} onChange={setDraft} />
      <FormMessage message={message} />
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button
          type="button"
          disabled={!canFinish(players, draft)}
          // Not disabled while sending: a focused button that is disabled drops the focus to the page.
          aria-disabled={pending}
          onClick={() => void confirm(draft)}
        >
          Finish
        </Button>
      </DialogFooter>
    </>
  );
}

type FinishGameDialogProps = {
  id: string;
  /** The usernames when the dialog opened, in the order they joined; the server compares them with its own. */
  players: readonly string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

// req: result.finish
// req: result.choices
// req: result.server
/** Opened by the game's page or the table's menu; gives the focus back to whatever had it when it opened. */
export function FinishGameDialog({ id, players, open, onOpenChange }: FinishGameDialogProps) {
  const opener = useRef<HTMLElement | null>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        onOpenAutoFocus={() => {
          opener.current =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
        }}
        onCloseAutoFocus={(event) => {
          if (opener.current?.isConnected) {
            event.preventDefault();
            opener.current.focus();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{FINISH_TITLE}</DialogTitle>
          <DialogDescription>{FINISH_EXPLAINED}</DialogDescription>
        </DialogHeader>
        <FinishGameForm id={id} players={players} close={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
