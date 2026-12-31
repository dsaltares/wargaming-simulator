import { type FormEvent, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import { type FieldErrors, readForm } from "#/logic/form.ts";
import {
  LINK_EXPIRED_MESSAGE,
  type ResetPasswordFields,
  ResetPasswordFormSchema,
  resetOutcomeOf,
  resetTokenOf,
} from "#/logic/reset-password-form.ts";
import { PASSWORD_CHANGED_NOTICE } from "#/logic/sign-in-form.ts";
import { useAuthClient } from "./auth-context.tsx";
import { FormMessage, NewPasswordFields } from "./form-field.tsx";
import { PageLayout } from "./page-layout.tsx";
import { authRequest, useSingleRequest } from "./use-request.ts";

function fieldsOf(form: HTMLFormElement): ResetPasswordFields {
  const data = new FormData(form);
  return {
    password: String(data.get("password") ?? ""),
    repeatPassword: String(data.get("repeatPassword") ?? ""),
  };
}

// req: account.reset
function LinkExpired() {
  return (
    <>
      <p role="alert">{LINK_EXPIRED_MESSAGE}</p>
      <Link to="/forgot-password" className="text-sm underline underline-offset-4">
        Ask for a new link
      </Link>
    </>
  );
}

// req: account.reset
function ResetPasswordForm({ token, onExpired }: { token: string; onExpired: () => void }) {
  const client = useAuthClient();
  const { refetch } = client.useSession();
  const navigate = useNavigate();
  const { pending, run } = useSingleRequest();
  const [errors, setErrors] = useState<FieldErrors<ResetPasswordFields>>({});
  const [message, setMessage] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { errors: found, value } = readForm(
      ResetPasswordFormSchema,
      fieldsOf(event.currentTarget),
    );
    setErrors(found);
    setMessage(null);
    if (value === null) {
      return;
    }
    const failure = await run(() =>
      authRequest(() => client.resetPassword({ newPassword: value.password, token })),
    );
    if (failure === "busy") {
      return;
    }
    const outcome = resetOutcomeOf(failure);
    if (outcome.kind === "set") {
      // Every session of the account just ended, this browser's too.
      await refetch();
      await navigate(`/sign-in?notice=${PASSWORD_CHANGED_NOTICE}`, { replace: true });
    } else if (outcome.kind === "link-expired") {
      onExpired();
    } else {
      setMessage(outcome.message);
    }
  };

  return (
    <form
      noValidate
      className="grid w-full max-w-sm gap-4"
      onSubmit={(event) => void submit(event)}
    >
      <NewPasswordFields label="New password" errors={errors} />
      <FormMessage message={message} />
      <Button type="submit" disabled={pending}>
        Set password
      </Button>
    </form>
  );
}

// req: account.reset
export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const [expired, setExpired] = useState(false);
  const token = resetTokenOf(searchParams);

  return (
    <PageLayout>
      {/* The address holds the token: no request to another site may carry it as the referrer. */}
      <meta name="referrer" content="no-referrer" />
      <h1 className="text-2xl font-semibold">Choose a new password</h1>
      {token === null || expired ? (
        <LinkExpired />
      ) : (
        <ResetPasswordForm token={token} onExpired={() => setExpired(true)} />
      )}
    </PageLayout>
  );
}
