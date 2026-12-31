import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import { readForm } from "#/logic/form.ts";
import { UsernameFormSchema, usernameFailure } from "#/logic/username-form.ts";
import { type SignedInUser, useAuthClient, useSessionStatus } from "./auth-context.tsx";
import { DeleteAccountDialog } from "./delete-account-dialog.tsx";
import { FormField, FormMessage } from "./form-field.tsx";
import { PageLayout } from "./page-layout.tsx";
import { useTrpc } from "./trpc-client.ts";
import { trpcRequest, useSingleRequest } from "./use-request.ts";
import { useSignOut } from "./use-sign-out.ts";
import { usernameFieldsOf } from "./username-page.tsx";

const SAVED_MESSAGE = "Saved";

// req: account.rename
function RenameForm({ username }: { username: string }) {
  const { refetch } = useAuthClient().useSession();
  const setUsername = useMutation(useTrpc().account.setUsername.mutationOptions());
  const { pending, run } = useSingleRequest();
  const [error, setError] = useState<string | undefined>(undefined);
  const [message, setMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { errors, value } = readForm(UsernameFormSchema, usernameFieldsOf(event.currentTarget));
    setError(errors.username);
    setMessage(null);
    setSaved(false);
    if (value === null) {
      return;
    }
    const failure = await run(() => trpcRequest(() => setUsername.mutateAsync(value)));
    if (failure === null) {
      setSaved(true);
      // The header reads the username from the session, so it shows the new one without a reload.
      await refetch();
    } else if (failure !== "busy") {
      const shown = usernameFailure(failure);
      setError(shown.field);
      setMessage(shown.form);
    }
  };

  return (
    <form
      noValidate
      className="grid w-full gap-4"
      onSubmit={(event) => void submit(event)}
      onChange={() => setSaved(false)}
    >
      <FormField
        label="Username"
        name="username"
        autoComplete="username"
        defaultValue={username}
        error={error}
      />
      <FormMessage message={message} />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          Save
        </Button>
        <p role="status" className="text-muted-foreground text-sm">
          {saved ? SAVED_MESSAGE : null}
        </p>
      </div>
    </form>
  );
}

// req: account.page
function AccountDetails({ user }: { user: SignedInUser }) {
  const signOut = useSignOut();
  return (
    <div className="grid w-full max-w-sm gap-6 text-left">
      <section aria-label="Email" className="grid gap-1">
        <h2 className="font-medium text-sm">Email</h2>
        <p>{user.email}</p>
      </section>
      <RenameForm username={user.username ?? ""} />
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link to="/forgot-password">Change password</Link>
        </Button>
        <Button variant="outline" onClick={() => void signOut()}>
          Sign out
        </Button>
        <DeleteAccountDialog username={user.username ?? ""} />
      </div>
    </div>
  );
}

// req: account.page
export function AccountPage() {
  const status = useSessionStatus();
  return (
    <PageLayout>
      <h1 className="text-2xl font-semibold">Account</h1>
      {status.kind === "signed-in" ? <AccountDetails user={status.user} /> : null}
    </PageLayout>
  );
}
