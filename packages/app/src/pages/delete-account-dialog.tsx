import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { useNavigate } from "react-router";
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
  ACCOUNT_DELETED_STATE,
  canDeleteAccount,
  deleteFailureMessage,
} from "#/logic/delete-account-form.ts";
import { useAuthClient } from "./auth-context.tsx";
import { FormField, FormMessage } from "./form-field.tsx";
import { useTrpc } from "./trpc-client.ts";
import { trpcRequest, useSingleRequest } from "./use-request.ts";

function DeleteAccountForm({ username }: { username: string }) {
  const { refetch } = useAuthClient().useSession();
  const navigate = useNavigate();
  const deleteAccount = useMutation(useTrpc().account.delete.mutationOptions());
  const { pending, run } = useSingleRequest();
  const [typed, setTyped] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canDeleteAccount(typed, username)) {
      return;
    }
    setMessage(null);
    const failure = await run(() => trpcRequest(() => deleteAccount.mutateAsync({ username })));
    if (failure === null) {
      // Leave first: /account would send a signed-out player to /sign-in.
      await navigate("/", { replace: true, state: ACCOUNT_DELETED_STATE });
      await refetch();
    } else if (failure !== "busy") {
      setMessage(deleteFailureMessage(failure));
    }
  };

  return (
    <form noValidate className="grid gap-4" onSubmit={(event) => void submit(event)}>
      <FormField
        label="Username"
        name="username"
        autoComplete="off"
        value={typed}
        onChange={(event) => setTyped(event.currentTarget.value)}
        error={undefined}
      />
      <FormMessage message={message} />
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button
          type="submit"
          variant="destructive"
          disabled={pending || !canDeleteAccount(typed, username)}
        >
          Delete account
        </Button>
      </DialogFooter>
    </form>
  );
}

// req: account.delete
export function DeleteAccountDialog({ username }: { username: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" className="text-destructive">
          Delete account…
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete account</DialogTitle>
          <DialogDescription>
            Deleting your account is immediate and can't be undone. Type your username,{" "}
            <strong className="text-foreground">{username}</strong>, to confirm.
          </DialogDescription>
        </DialogHeader>
        <DeleteAccountForm username={username} />
      </DialogContent>
    </Dialog>
  );
}
