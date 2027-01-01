import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Navigate, Outlet, useNavigate, useSearchParams } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import { readForm } from "#/logic/form.ts";
import { nextPathOf } from "#/logic/next-path.ts";
import { hasUsername } from "#/logic/page-access.ts";
import { LINK_FAILED_NOTICE } from "#/logic/sign-in-form.ts";
import { type UsernameFields, UsernameFormSchema, usernameFailure } from "#/logic/username-form.ts";
import { useAuthClient, useSessionStatus } from "./auth-context.tsx";
import { FormField, FormMessage } from "./form-field.tsx";
import { PageLayout } from "./page-layout.tsx";
import { useTrpc } from "./trpc-client.ts";
import { trpcRequest, useSingleRequest } from "./use-request.ts";

// req: account.confirm
/** A confirmation link that failed comes back as `/username?error=…`, and goes on to `/sign-in` (design §2). */
export function FailedConfirmation() {
  const [searchParams] = useSearchParams();
  return searchParams.has("error") ? (
    <Navigate to={`/sign-in?notice=${LINK_FAILED_NOTICE}`} replace />
  ) : (
    <Outlet />
  );
}

export function usernameFieldsOf(form: HTMLFormElement): UsernameFields {
  return { username: String(new FormData(form).get("username") ?? "") };
}

// req: account.username-choose
function UsernameForm({ onChosen }: { onChosen: () => void }) {
  const { refetch } = useAuthClient().useSession();
  const setUsername = useMutation(useTrpc().account.setUsername.mutationOptions());
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { pending, run } = useSingleRequest();
  const [error, setError] = useState<string | undefined>(undefined);
  const [message, setMessage] = useState<string | null>(null);

  const chosen = async () => {
    onChosen();
    // The header reads the username from the session, so it shows it without a reload.
    await refetch();
    await navigate(nextPathOf(searchParams.get("next")), { replace: true });
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { errors, value } = readForm(UsernameFormSchema, usernameFieldsOf(event.currentTarget));
    setError(errors.username);
    setMessage(null);
    if (value === null) {
      return;
    }
    const failure = await run(() => trpcRequest(() => setUsername.mutateAsync(value)));
    if (failure === null) {
      await chosen();
    } else if (failure !== "busy") {
      const shown = usernameFailure(failure);
      setError(shown.field);
      setMessage(shown.form);
    }
  };

  return (
    <form
      noValidate
      className="grid w-full max-w-sm gap-4"
      onSubmit={(event) => void submit(event)}
    >
      <FormField label="Username" name="username" autoComplete="username" error={error} />
      <FormMessage message={message} />
      <Button type="submit" disabled={pending}>
        Continue
      </Button>
    </form>
  );
}

// req: account.username-choose
export function UsernamePage() {
  const status = useSessionStatus();
  // Once saved, the refreshed session must not send the player on to /account.
  const [chosen, setChosen] = useState(false);
  if (status.kind === "signed-in" && hasUsername(status.user) && !chosen) {
    return <Navigate to="/account" replace />;
  }
  return (
    <PageLayout>
      <h1 className="text-2xl font-semibold">Choose a username</h1>
      <p className="max-w-sm text-muted-foreground">
        Other players will see it. Use 3 to 20 letters, digits, _ or -.
      </p>
      <UsernameForm onChosen={() => setChosen(true)} />
    </PageLayout>
  );
}
