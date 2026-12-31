import { useState } from "react";
import { Button } from "#/components/ui/button.tsx";
import { requestFailureMessage } from "#/logic/sign-up-form.ts";
import { useAuthClient } from "./auth-context.tsx";
import { FormMessage } from "./form-field.tsx";
import { authRequest, useSingleRequest } from "./use-request.ts";

// req: account.sign-up
// req: account.resend
// req: account.sign-in
/**
 * After signing up, or signing in to an address not yet confirmed. It reads the same whether or not
 * the address has an account to confirm.
 */
export function CheckEmail({ email }: { email: string }) {
  const client = useAuthClient();
  const { pending, run } = useSingleRequest();
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const sendAgain = async () => {
    setMessage(null);
    const failure = await run(() => authRequest(() => client.sendVerificationEmail({ email })));
    if (failure === "busy") {
      return;
    }
    setSent(failure === null);
    setMessage(failure === null ? null : requestFailureMessage(failure));
  };

  return (
    <>
      <h1 className="text-2xl font-semibold">Check your email</h1>
      <p className="max-w-sm">
        To confirm <strong>{email}</strong>, open the link in the email we sent to it. The link
        works for 1 hour.
      </p>
      <p className="max-w-sm text-muted-foreground text-sm">
        No email? Check your spam folder, or have it sent again.
      </p>
      <FormMessage message={message} />
      <Button variant="outline" disabled={pending} onClick={() => void sendAgain()}>
        {sent ? "Sent" : "Send it again"}
      </Button>
    </>
  );
}
