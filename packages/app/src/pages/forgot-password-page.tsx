import { type FormEvent, useState } from "react";
import { Button } from "#/components/ui/button.tsx";
import {
  type ForgotPasswordFields,
  ForgotPasswordFormSchema,
  LINK_SENT_MESSAGE,
} from "#/logic/forgot-password-form.ts";
import { type FieldErrors, readForm } from "#/logic/form.ts";
import { requestFailureMessage } from "#/logic/sign-up-form.ts";
import { useAuthClient } from "./auth-context.tsx";
import { FormField, FormMessage } from "./form-field.tsx";
import { PageLayout } from "./page-layout.tsx";
import { authRequest, useSingleRequest } from "./use-request.ts";

function fieldsOf(form: HTMLFormElement): ForgotPasswordFields {
  return { email: String(new FormData(form).get("email") ?? "") };
}

// req: account.forgot
export function ForgotPasswordPage() {
  const client = useAuthClient();
  const { pending, run } = useSingleRequest();
  const [errors, setErrors] = useState<FieldErrors<ForgotPasswordFields>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { errors: found, value } = readForm(
      ForgotPasswordFormSchema,
      fieldsOf(event.currentTarget),
    );
    setErrors(found);
    setMessage(null);
    if (value === null) {
      return;
    }
    const failure = await run(() => authRequest(() => client.requestPasswordReset(value)));
    if (failure === null) {
      setSent(true);
    } else if (failure !== "busy") {
      setMessage(requestFailureMessage(failure));
    }
  };

  return (
    <PageLayout>
      <h1 className="text-2xl font-semibold">Forgot your password?</h1>
      {sent ? (
        <p role="status" className="max-w-sm">
          {LINK_SENT_MESSAGE}
        </p>
      ) : (
        <form
          noValidate
          className="grid w-full max-w-sm gap-4"
          onSubmit={(event) => void submit(event)}
        >
          <FormField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            error={errors.email}
          />
          <FormMessage message={message} />
          <Button type="submit" disabled={pending}>
            Email me a link
          </Button>
        </form>
      )}
    </PageLayout>
  );
}
