import { useMutation, useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { Link } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import { accountGoogleMessage } from "#/logic/google-error.ts";
import { GOOGLE_CONNECT_START } from "#/logic/google-sign-in.ts";
import {
  disconnectFailureMessage,
  type GoogleAction,
  SET_PASSWORD_FIRST,
  waysToSignIn,
} from "#/logic/ways-to-sign-in.ts";
import { useAuthClient } from "./auth-context.tsx";
import { GoogleButton, useGoogleMessage } from "./google-sign-in.tsx";
import { useTrpc } from "./trpc-client.ts";
import { trpcRequest, useSingleRequest } from "./use-request.ts";

type OnMessage = (message: string | null) => void;

// req: account.google-disconnect
function DisconnectGoogle({
  disabled,
  onDisconnected,
  onMessage,
}: {
  disabled: boolean;
  onDisconnected: () => Promise<unknown>;
  onMessage: OnMessage;
}) {
  const disconnect = useMutation(useTrpc().account.disconnectGoogle.mutationOptions());
  const { pending, run } = useSingleRequest();
  const reasonId = useId();

  const click = async () => {
    onMessage(null);
    const failure = await run(async () => {
      const sent = await trpcRequest(() => disconnect.mutateAsync());
      if (sent === null) {
        await onDisconnected();
      }
      return sent;
    });
    if (failure !== null && failure !== "busy") {
      onMessage(disconnectFailureMessage(failure));
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        variant="outline"
        disabled={disabled || pending}
        aria-describedby={disabled ? reasonId : undefined}
        onClick={() => void click()}
      >
        Disconnect Google
      </Button>
      {disabled && (
        <p id={reasonId} className="text-muted-foreground text-sm">
          {SET_PASSWORD_FIRST}
        </p>
      )}
    </div>
  );
}

// req: account.google-connect
function ConnectGoogle({ onMessage }: { onMessage: OnMessage }) {
  const client = useAuthClient();
  const link = () =>
    client.linkSocial({ provider: "google", ...GOOGLE_CONNECT_START, disableRedirect: true });
  return <GoogleButton label="Connect Google" send={link} onMessage={onMessage} />;
}

function GoogleAccess({
  action,
  onDisconnected,
  onMessage,
}: {
  action: GoogleAction;
  onDisconnected: () => Promise<unknown>;
  onMessage: OnMessage;
}) {
  if (action === null) {
    return null;
  }
  if (action === "connect") {
    return <ConnectGoogle onMessage={onMessage} />;
  }
  return (
    <DisconnectGoogle
      disabled={action === "disconnect-disabled"}
      onDisconnected={onDisconnected}
      onMessage={onMessage}
    />
  );
}

// req: account.page
// req: account.google-connect
// req: account.google-disconnect
// req: server.google
/** The password link and, once the server says it offers Google sign-in, the button to connect or disconnect Google. */
export function WaysToSignIn() {
  const trpc = useTrpc();
  const options = useQuery(trpc.account.signInOptions.queryOptions());
  const methods = useQuery(trpc.account.signInMethods.queryOptions());
  const [message, setMessage] = useGoogleMessage(accountGoogleMessage);
  const ways = waysToSignIn({
    offersGoogle: options.data?.google,
    methods: methods.data,
    methodsFailed: methods.isError,
  });

  return (
    <section aria-labelledby="ways-to-sign-in" className="grid gap-2">
      <h2 id="ways-to-sign-in" className="font-medium text-sm">
        Ways to sign in
      </h2>
      {message !== null && (
        <p role="alert" className="text-destructive text-sm">
          {message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {ways.passwordLink !== null && (
          <Button asChild variant="outline">
            <Link to="/forgot-password">{ways.passwordLink}</Link>
          </Button>
        )}
        <GoogleAccess
          action={ways.google}
          onDisconnected={() => methods.refetch()}
          onMessage={setMessage}
        />
      </div>
    </section>
  );
}
