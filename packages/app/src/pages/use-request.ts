import { TRPCClientError } from "@trpc/client";
import { useRef, useState } from "react";
import type { RequestFailure } from "#/logic/form.ts";

type AuthAnswer = { error: { status: number } | null };

/** Sends one of the auth client's requests, and says why it failed when the server refuses or doesn't answer. */
export async function authRequest(send: () => Promise<AuthAnswer>): Promise<RequestFailure | null> {
  try {
    const { error } = await send();
    return error === null ? null : { kind: "status", status: error.status };
  } catch {
    return { kind: "unreachable" };
  }
}

/** Sends a tRPC request, and says why it failed when the server refuses or doesn't answer. */
export async function trpcRequest(send: () => Promise<unknown>): Promise<RequestFailure | null> {
  try {
    await send();
    return null;
  } catch (error) {
    const status = error instanceof TRPCClientError ? statusOf(error.data) : undefined;
    return status === undefined ? { kind: "unreachable" } : { kind: "status", status };
  }
}

export function isUnauthorized(error: unknown): boolean {
  return error instanceof TRPCClientError && statusOf(error.data) === 401;
}

function statusOf(data: unknown): number | undefined {
  if (typeof data === "object" && data !== null && "httpStatus" in data) {
    return typeof data.httpStatus === "number" ? data.httpStatus : undefined;
  }
  return undefined;
}

export type SingleRequest = {
  pending: boolean;
  /** Runs `send` unless a request is already pending; then it answers `"busy"` and sends nothing. */
  run: (send: () => Promise<RequestFailure | null>) => Promise<RequestFailure | null | "busy">;
};

/** One request at a time, for a form that mustn't be sent twice at once. */
export function useSingleRequest(): SingleRequest {
  const [pending, setPending] = useState(false);
  // A second Enter can arrive before React re-renders the disabled button.
  const inFlight = useRef(false);
  const run: SingleRequest["run"] = async (send) => {
    if (inFlight.current) {
      return "busy";
    }
    inFlight.current = true;
    setPending(true);
    const failure = await send();
    inFlight.current = false;
    setPending(false);
    return failure;
  };
  return { pending, run };
}
