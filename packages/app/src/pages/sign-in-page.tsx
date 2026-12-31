import { type FormEvent, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import { type FieldErrors, type RequestFailure, readForm } from "#/logic/form.ts";
import { nextPathOf } from "#/logic/next-path.ts";
import {
  type SignIn,
  type SignInFields,
  SignInFormSchema,
  signInFailureMessage,
} from "#/logic/sign-in-form.ts";
import type { AppAuthClient } from "./auth-client.ts";
import { useAuthClient } from "./auth-context.tsx";
import { FormField, FormMessage } from "./form-field.tsx";
import { PageLayout } from "./page-layout.tsx";

/** Signs in, and says why not when the server refuses or doesn't answer. */
async function signIn(client: AppAuthClient, value: SignIn): Promise<RequestFailure | null> {
  try {
    const { error } = await client.signIn.email(value);
    return error === null ? null : { kind: "status", status: error.status };
  } catch {
    return { kind: "unreachable" };
  }
}

function fieldsOf(form: HTMLFormElement): SignInFields {
  const data = new FormData(form);
  return { email: String(data.get("email") ?? ""), password: String(data.get("password") ?? "") };
}

// req: account.sign-in
// req: account.return
export function SignInPage() {
  const client = useAuthClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [errors, setErrors] = useState<FieldErrors<SignInFields>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // A second Enter can arrive before React re-renders the disabled button.
  const inFlight = useRef(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlight.current) {
      return;
    }
    const { errors: found, value } = readForm(SignInFormSchema, fieldsOf(event.currentTarget));
    setErrors(found);
    setMessage(null);
    if (value === null) {
      return;
    }
    inFlight.current = true;
    setSubmitting(true);
    const failure = await signIn(client, value);
    inFlight.current = false;
    setSubmitting(false);
    if (failure === null) {
      await navigate(nextPathOf(searchParams.get("next")), { replace: true });
      return;
    }
    setMessage(signInFailureMessage(failure));
  };

  return (
    <PageLayout>
      <h1 className="text-2xl font-semibold">Sign in</h1>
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
        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          error={errors.password}
        />
        <FormMessage message={message} />
        <Button type="submit" disabled={submitting}>
          Sign in
        </Button>
      </form>
      <p className="flex gap-4 text-sm">
        <Link to="/sign-up" className="underline underline-offset-4">
          Create an account
        </Link>
        <Link to="/forgot-password" className="underline underline-offset-4">
          Forgot your password?
        </Link>
      </p>
    </PageLayout>
  );
}
