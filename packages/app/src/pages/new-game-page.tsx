import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GAME_CATALOGUE, type GameId } from "@wargaming/core/model/game-id.ts";
import { onlineSeats } from "@wargaming/core/model/lobby.ts";
import { type FormEvent, useId, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import { Label } from "#/components/ui/label.tsx";
import { RadioGroup, RadioGroupItem } from "#/components/ui/radio-group.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select.tsx";
import type { FieldErrors } from "#/logic/form.ts";
import {
  type CreateGameFields,
  createFailureMessage,
  type GameAccess,
  NEW_GAME_DEFAULTS,
  type NewGameFields,
  nameHintOf,
  readNewGameForm,
  seatsFor,
} from "#/logic/new-game-form.ts";
import { PACK_ORDER } from "#/logic/packs/index.ts";
import { useSessionStatus } from "./auth-context.tsx";
import { FormField, FormMessage } from "./form-field.tsx";
import { PageLayout } from "./page-layout.tsx";
import { useTrpc } from "./trpc-client.ts";
import { trpcRequest, useSingleRequest } from "./use-request.ts";

type Change = (fields: Partial<NewGameFields>) => void;

const ACCESS_CHOICES: { value: GameAccess; label: string }[] = [
  { value: "public", label: "Public" },
  { value: "private", label: "Private" },
];

function useUsername(): string {
  const status = useSessionStatus();
  return status.kind === "signed-in" ? (status.user.username ?? "") : "";
}

// req: lobby.create
function GameField({ game, onChange }: { game: GameId; onChange: Change }) {
  const id = useId();
  return (
    <div className="grid gap-2 text-left">
      <Label htmlFor={id}>Game</Label>
      <Select value={game} onValueChange={(next) => onChange({ game: next as GameId })}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PACK_ORDER.map((pack) => (
            <SelectItem key={pack} value={pack}>
              {GAME_CATALOGUE[pack].name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

// req: lobby.create-players
function PlayersField({ fields, onChange }: { fields: NewGameFields; onChange: Change }) {
  const id = useId();
  const choices = onlineSeats(fields.game);
  if (choices.length <= 1) {
    return null;
  }
  return (
    <div className="grid gap-2 text-left">
      <Label htmlFor={id}>Players</Label>
      <Select
        value={String(seatsFor(fields.game, fields.seats))}
        onValueChange={(next) => onChange({ seats: Number(next) })}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {choices.map((seats) => (
            <SelectItem key={seats} value={String(seats)}>
              {seats}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

// req: lobby.private
function AccessField({ access, onChange }: { access: GameAccess; onChange: Change }) {
  const id = useId();
  return (
    <RadioGroup
      aria-label="Public or private"
      className="flex gap-4"
      value={access}
      onValueChange={(chosen) => {
        const found = ACCESS_CHOICES.find((choice) => choice.value === chosen);
        if (found !== undefined) {
          onChange({ access: found.value });
        }
      }}
    >
      {ACCESS_CHOICES.map((choice) => (
        <Label key={choice.value} htmlFor={`${id}-${choice.value}`} className="font-normal">
          <RadioGroupItem id={`${id}-${choice.value}`} value={choice.value} />
          {choice.label}
        </Label>
      ))}
    </RadioGroup>
  );
}

// req: lobby.private
/** The game's own password: the browser mustn't offer or save the account's here. */
function PasswordField(props: { value: string; error: string | undefined; onChange: Change }) {
  return (
    <FormField
      label="Password"
      name="gamePassword"
      type="password"
      autoComplete="off"
      data-1p-ignore
      data-lpignore="true"
      data-bwignore
      value={props.value}
      error={props.error}
      onChange={(event) => props.onChange({ password: event.target.value })}
    />
  );
}

function useCreateGame() {
  const trpc = useTrpc();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const create = useMutation(trpc.lobby.create.mutationOptions());
  const { pending, run } = useSingleRequest();
  const [errors, setErrors] = useState<FieldErrors<CreateGameFields>>({});
  const [message, setMessage] = useState<string | null>(null);

  const submit = async (fields: NewGameFields) => {
    const form = readNewGameForm(fields);
    setErrors(form.errors);
    setMessage(null);
    const input = form.value;
    if (input === null) {
      return;
    }
    let id = "";
    const failure = await run(() =>
      trpcRequest(async () => {
        id = (await create.mutateAsync(input)).id;
      }),
    );
    if (failure === null) {
      void queryClient.invalidateQueries({ queryKey: trpc.lobby.pathKey() });
      // Back from the new game's page mustn't return to a form that would create it again.
      await navigate(`/games/${encodeURIComponent(id)}`, { replace: true });
    } else if (failure !== "busy") {
      setMessage(createFailureMessage(failure));
    }
  };
  return { pending, errors, message, submit };
}

// req: lobby.create
// req: lobby.create-players
// req: lobby.name
// req: lobby.private
function NewGameForm() {
  const [fields, setFields] = useState(NEW_GAME_DEFAULTS);
  const { pending, errors, message, submit } = useCreateGame();
  const username = useUsername();
  const change: Change = (changed) => setFields((current) => ({ ...current, ...changed }));
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit(fields);
  };
  return (
    <form noValidate className="grid w-full max-w-sm gap-4" onSubmit={onSubmit}>
      <GameField game={fields.game} onChange={change} />
      <FormField
        label="Name"
        name="name"
        autoComplete="off"
        placeholder={nameHintOf(username)}
        value={fields.name}
        error={errors.name}
        onChange={(event) => change({ name: event.target.value })}
      />
      <PlayersField fields={fields} onChange={change} />
      <AccessField access={fields.access} onChange={change} />
      {fields.access === "private" && (
        <PasswordField value={fields.password} error={errors.password} onChange={change} />
      )}
      <FormMessage message={message} />
      <Button type="submit" disabled={pending}>
        Create game
      </Button>
    </form>
  );
}

// req: lobby.create
// req: lobby.access
export function NewGamePage() {
  return (
    <PageLayout>
      <h1 className="text-2xl font-semibold">New online game</h1>
      <NewGameForm />
    </PageLayout>
  );
}
