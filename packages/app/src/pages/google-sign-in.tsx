import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { Button } from "#/components/ui/button.tsx";
import { FAILED_MESSAGE, requestFailureMessage } from "#/logic/form.ts";
import { hasGoogleError, signInGoogleMessage, withoutGoogleError } from "#/logic/google-error.ts";
import { googleStartOf } from "#/logic/google-sign-in.ts";
import { useAuthClient } from "./auth-context.tsx";
import { useOpenAddress } from "./open-address-context.tsx";
import { useTrpc } from "./trpc-client.ts";
import { authRequest, useSingleRequest } from "./use-request.ts";

/** Google's "G", as its branding rules draw it. */
function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="size-4">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

type GoogleAnswer = { data: { url?: string | undefined } | null; error: { status: number } | null };

// req: account.google
// req: account.google-limits
// req: account.google-connect
/** Starts one Google sign-in or connection at a time and leaves for Google; says why when it can't start. */
export function GoogleButton({
  label,
  send,
  onMessage,
}: {
  label: string;
  send: () => Promise<GoogleAnswer>;
  onMessage: (message: string | null) => void;
}) {
  const openAddress = useOpenAddress();
  const { pending, run } = useSingleRequest();
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    // Back from Google can bring the page back from the back/forward cache, state and all.
    const shown = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setLeaving(false);
      }
    };
    window.addEventListener("pageshow", shown);
    return () => window.removeEventListener("pageshow", shown);
  }, []);

  const leave = async () => {
    let url: string | undefined;
    const start = async () => {
      const answer = await send();
      url = answer.data?.url;
      return answer;
    };
    const failure = await run(() => authRequest(start));
    if (failure === "busy") {
      return;
    }
    if (failure !== null || url === undefined) {
      onMessage(failure === null ? FAILED_MESSAGE : requestFailureMessage(failure));
      return;
    }
    onMessage(null);
    setLeaving(true);
    openAddress(url);
  };

  return (
    <Button variant="outline" disabled={pending || leaving} onClick={() => void leave()}>
      <GoogleLogo />
      {label}
    </Button>
  );
}

// req: account.google-failed
/** Reads Google's `error` once, then drops it from the address, so the message stays until a reload. */
export function useGoogleMessage(messageOf: (search: string) => string | null) {
  const { search } = useLocation();
  const navigate = useNavigate();
  const state = useState(() => messageOf(search));
  useEffect(() => {
    if (hasGoogleError(search)) {
      void navigate({ search: withoutGoogleError(search) }, { replace: true });
    }
  }, [search, navigate]);
  return state;
}

// req: account.google
// req: account.google-failed
// req: server.google
/**
 * "Continue with Google" above a page's form, with "or" between them, once the server says it offers Google
 * sign-in; and the message of a Google sign-in that didn't work.
 */
export function GoogleSignIn({ next }: { next: string | null }) {
  const client = useAuthClient();
  const options = useQuery(useTrpc().account.signInOptions.queryOptions());
  const [message, setMessage] = useGoogleMessage(signInGoogleMessage);
  const signIn = () =>
    client.signIn.social({ provider: "google", ...googleStartOf(next), disableRedirect: true });
  const offered = options.data?.google === true;
  if (message === null && !offered) {
    return null;
  }
  return (
    <div className="grid w-full max-w-sm gap-4">
      {message !== null && (
        <p role="alert" className="text-destructive text-sm">
          {message}
        </p>
      )}
      {offered && (
        <>
          <GoogleButton label="Continue with Google" send={signIn} onMessage={setMessage} />
          <div className="flex items-center gap-3 text-muted-foreground text-sm">
            <span className="h-px flex-1 bg-border" />
            or
            <span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}
    </div>
  );
}
