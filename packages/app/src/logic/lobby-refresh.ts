/** How often a visible games page asks the server again; the spec's 6 seconds are these and the answer. */
export const LOBBY_REFRESH_MS = 5000;
export const SERVER_RETRYING_MESSAGE = "Can't reach the server. Trying again…";
/** For a query that isn't asked again by itself: the player tries again. */
export const SERVER_UNREACHABLE_MESSAGE = "Can't reach the server.";
export const TRY_AGAIN = "Try again";
