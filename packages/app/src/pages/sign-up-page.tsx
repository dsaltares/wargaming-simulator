import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import { type FieldErrors, readForm } from "#/logic/form.ts";
import {
  requestFailureMessage,
  type SignUpFields,
  SignUpFormSchema,
} from "#/logic/sign-up-form.ts";
import { useAuthClient } from "./auth-context.tsx";
import { CheckEmail } from "./check-email.tsx";
import { FormField, FormMessage } from "./form-field.tsx";
import { PageLayout } from "./page-layout.tsx";
import { authRequest, useSingleRequest } from "./use-request.ts";

function fieldsOf(form: HTMLFormElement): SignUpFields {
  const data = new FormData(form);
  const field = (name: keyof SignUpFields) => String(data.get(name) ?? "");
  return {
    email: field("email"),
    password: field("password"),
    repeatPassword: field("repeatPassword"),
  };
}

// req: account.sign-up
function SignUpForm({ onSent }: { onSent: (email: string) => void }) {
  const client = useAuthClient();
  const { pending, run } = useSingleRequest();
  const [errors, setErrors] = useState<FieldErrors<SignUpFields>>({});
  const [message, setMessage] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { errors: found, value } = readForm(SignUpFormSchema, fieldsOf(event.currentTarget));
    setErrors(found);
    setMessage(null);
    if (value === null) {
      return;
    }
    const { email, password } = value;
    // Better Auth requires a name; the username is chosen after confirming (design §2).
    const failure = await run(() =>
      authRequest(() => client.signUp.email({ name: "", email, password })),
    );
    if (failure === null) {
      onSent(email);
    } else if (failure !== "busy") {
      setMessage(requestFailureMessage(failure));
    }
  };

  return (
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
        autoComplete="new-password"
        error={errors.password}
      />
      <FormField
        label="Repeat password"
        name="repeatPassword"
        type="password"
        autoComplete="new-password"
        error={errors.repeatPassword}
      />
      <FormMessage message={message} />
      <Button type="submit" disabled={pending}>
        Create account
      </Button>
    </form>
  );
}

// req: account.sign-up
// req: page.privacy
export function SignUpPage() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  if (sentTo !== null) {
    return (
      <PageLayout>
        <CheckEmail email={sentTo} />
      </PageLayout>
    );
  }
  return (
    <PageLayout>
      <h1 className="text-2xl font-semibold">Sign up</h1>
      <SignUpForm onSent={setSentTo} />
      <p className="max-w-sm text-muted-foreground text-sm">
        Read what we store about you on the{" "}
        <Link to="/privacy" className="underline underline-offset-4">
          privacy page
        </Link>
        .
      </p>
      <p className="text-sm">
        <Link to="/sign-in" className="underline underline-offset-4">
          Already have an account? Sign in
        </Link>
      </p>
    </PageLayout>
  );
}
