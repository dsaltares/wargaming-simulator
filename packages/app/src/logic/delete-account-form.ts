import { WRONG_USERNAME_MESSAGE } from "@wargaming/core/model/username.ts";
import { z } from "zod";
import {
  FAILED_MESSAGE,
  type RequestFailure,
  TOO_MANY_MESSAGE,
  UNREACHABLE_MESSAGE,
} from "./form.ts";

export const ACCOUNT_DELETED_MESSAGE = "Your account was deleted";

// req: account.delete
/** "Delete account" is enabled only while the field holds exactly the username, case included. */
export function canDeleteAccount(typed: string, username: string): boolean {
  return typed === username;
}

// req: account.delete
/** The dialog's message for a deletion the server refused, or a request it didn't answer. */
export function deleteFailureMessage(failure: RequestFailure): string {
  if (failure.kind === "unreachable") {
    return UNREACHABLE_MESSAGE;
  }
  switch (failure.status) {
    case 400:
      return WRONG_USERNAME_MESSAGE;
    case 429:
      return TOO_MANY_MESSAGE;
    default:
      return FAILED_MESSAGE;
  }
}

/** What the home page is told when it is opened after a deletion, in the history entry's state. */
export const ACCOUNT_DELETED_STATE = { notice: "account-deleted" } as const;

const AccountDeletedStateSchema = z.object({ notice: z.literal(ACCOUNT_DELETED_STATE.notice) });

// req: account.delete
/** The home page's notice for a history entry's state; any other state says nothing. */
export function homeNoticeOf(state: unknown): string | null {
  return AccountDeletedStateSchema.safeParse(state).success ? ACCOUNT_DELETED_MESSAGE : null;
}
