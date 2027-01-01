import { type FormEvent, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import { type FieldErrors, readForm } from "#/logic/form.ts";
import { nextPathOf } from "#/logic/next-path.ts";
import {
  isUnconfirmed,
  type SignInFields,
  SignInFormSchema,
  signInFailureMessage,
  signInNoticeOf,
} from "#/logic/sign-in-form.ts";
import { useAuthClient } from "./auth-context.tsx";
import { CheckEmail } from "./check-email.tsx";
import { FormField, FormMessage } from "./form-field.tsx";
import { GoogleSignIn } from "./google-sign-in.tsx";
import { PageLayout } from "./page-layout.tsx";
import { authRequest, useSingleRequest } from "./use-request.ts";

function fieldsOf(form: HTMLFormElement): SignInFields {
  const data = new FormData(form);
  return { email: String(data.get("email") ?? ""), password: String(data.get("password") ?? "") };
}

// req: account.sign-in
// req: account.return
// req: account.reset
// req: page.privacy-google
// req: account.google
export function SignInPage() {
  const client = useAuthClient();
  const { refetch } = client.useSession();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [errors, setErrors] = useState<FieldErrors<SignInFields>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  const { pending, run } = useSingleRequest();
  const notice = signInNoticeOf(searchParams.get("notice"));

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { errors: found, value } = readForm(SignInFormSchema, fieldsOf(event.currentTarget));
    setErrors(found);
    setMessage(null);
    if (value === null) {
      return;
    }
    const failure = await run(() => authRequest(() => client.signIn.email(value)));
    if (failure === null) {
      // A page that needs an account must see the new session, or it sends the player back here.
      await refetch();
      await navigate(nextPathOf(searchParams.get("next")), { replace: true });
    } else if (isUnconfirmed(failure)) {
      setUnconfirmed(value.email);
    } else if (failure !== "busy") {
      setMessage(signInFailureMessage(failure));
    }
  };

  if (unconfirmed !== null) {
    return (
      <PageLayout>
        <CheckEmail email={unconfirmed} />
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <h1 className="text-2xl font-semibold">Sign in</h1>
      {notice !== null && <p role="status">{notice}</p>}
      <GoogleSignIn next={searchParams.get("next")} />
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
        <Button type="submit" disabled={pending}>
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
        <Link to="/privacy" className="underline underline-offset-4">
          Privacy
        </Link>
      </p>
    </PageLayout>
  );
}
