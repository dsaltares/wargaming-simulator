# Design

## Context

Builds on `docs/architecture.md` (server, pages) and the archived `accounts` design. See proposal.md for why. Better Auth
has a Google provider, and the `accounts` table already has the columns it needs.

A spike on 2027-01-01 ran the installed Better Auth 1.7.32 on our own migrations, with Google's token address faked:

| Question | Found |
|---|---|
| What happens with an account that was never confirmed? | By default it refuses (`account not linked`). With `requireLocalEmailVerified: false` it connects and confirms, **but keeps the old password**, so we remove it |
| What does it store? | Name, picture, access token and ID token. Connecting a Google account that is already connected stores tokens through the **update** path, so a create hook alone isn't enough |
| Can it disconnect? | **Not with our sessions:** `/unlink-account` answers 403 `SESSION_NOT_FRESH` once a session is a day old. `/link-social` has no such rule |
| Is an address Google hasn't verified refused? | Not for a new account, unless `user.validateUserInfo` refuses it |
| Does a reset link give a password to an account without one? | Yes |
| Where do failures go? | To `errorCallbackURL` with `error=…` added. When the state is unknown, to `onAPIError.errorURL` |
| Can Google be faked without code in the product? | Yes: replacing `globalThis.fetch` is enough |

## Goals / Non-Goals

**Goals:**
- Everything Better Auth does by default that the specs don't allow is switched off in one place, `src/auth/`.
- Tests need no Google client and no network.

**Non-Goals:**
- A general list of providers. Only the names `google` and `credential` appear in code.

## Decisions

### 1. The provider (`account.google`, `account.google-match`, `account.google-unconfirmed`, `account.google-stored`)

`src/auth/google.ts` holds these options, which `auth.ts` spreads in when Google is configured:

- `socialProviders.google`: `prompt: "select_account"`, `disableIdTokenSignIn: true` (we only use redirects), and
  `mapProfileToUser` returning `name: ""` and no image. The default scopes are `openid email profile`.
- `account.accountLinking`: `requireLocalEmailVerified: false`, and the defaults for the rest: different addresses and
  unverified ones are refused, and no provider is trusted by name.
- `account.updateAccountOnSignIn: false`.
- `user.validateUserInfo` refuses an unverified Google address when the action is `create-user` or `link-account`. It
  lets a known Google account sign in, and never touches email sign-ups.
- `databaseHooks.account`: `create.before` and `update.before` set the token and scope columns to null for Google rows.
  `create.before` also deletes the `credential` row of a user whose address isn't confirmed. Better Auth confirms
  the address after that hook.
- `disabledPaths: ["/unlink-account"]`, since disconnecting is ours (§3).

*Alternatives:* Better Auth's generic OAuth plugin (its addresses can be configured, which would help tests, but it loses the
Google provider's rules); Google's own button script or One Tap (loads Google's code on our pages).

### 2. One connection per Google account (`account.google-match#race`)

The next free migration adds a unique index on `accounts (providerId, accountId)`, with a `down` that drops it. Without it,
two answers at once could store a Google account twice, and Better Auth then refuses every later sign-in with it
("Multiple accounts match"). No row can break the index today. `shared-table` takes `003`, so use the next number free
when the ticket is built.

The roadmap asked to copy the production database before this release. That is dropped: an index loses no data, and
production has none worth a copy yet.

### 3. Our API (`account.google-disconnect`, `server.google`, `account.page`)

Three tRPC procedures in the `account` router:

- `signInOptions`, public: `{ google: boolean }`, from the configuration in the context.
- `signInMethods`, signed in: `{ password: boolean, google: boolean }`.
- `disconnectGoogle`, signed in: in one transaction, refuses without a `credential` row, and deletes every `google` row of
  the user. There can be two if Google replaced the player's account under the same address.

The pages show no Google button until `signInOptions` has answered yes.

*Alternatives:* `freshAge: 0` with Better Auth's own unlinking (loosens every endpoint with that check, and the page would have to
find row IDs); writing the setting into `index.html` (that file is served as it was built).

### 4. Pages (`account.google-failed`, `account.google-connect`, `account.username-choose`)

- A `GoogleButton` above the form on `/sign-in` and `/sign-up`, with "or" between them, and Google's logo as an inline SVG
  per its branding rules. It calls `signIn.social` with `callbackURL` set to `nextPathOf(next)` and `errorCallbackURL`
  to `/sign-in?next=…`.
- `onAPIError.errorURL` is `/sign-in?error=google_failed`, for when the sign-in that started can't be found.
- `/sign-in` and `/account` read `error`: `access_denied` shows nothing, `email_does_not_match` and
  `account_already_linked_to_different_user` have their own messages on `/account`, and anything else shows the general
  one. Google's `error_description` is never shown. Both pages drop `error` and `error_description` from the address
  (`replace`), so a reload doesn't repeat the message. This mapping lives in `app/src/logic/google-error.ts`.
- `UsernameRequired` sends players to `/username?next=<path>`, built like `signInPathFor`. So Google's `callbackURL` is the
  same for new and known players, and needs no `newUserCallbackURL`. Confirming by email still opens `/username` with no
  `next`.
- The account page gets a "Ways to sign in" section with the password link and the Google button.

### 5. Limits (`account.google-limits`)

`/sign-in/social` gets its own rule in `rateLimitOptions`: 5 a minute per IP address. Each start writes a row, which is what the
limit protects. Better Auth counts by path, so password sign-ins have their own count.

### 6. Settings (`server.google`)

| Variable | Everywhere |
|---|---|
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | optional; both or neither |

Read in `config.ts`, listed in `.env.example` and the README, and warned about in `main.ts` as missing email settings are.

Local runs use the real Google, with `localhost` among the client's redirect addresses, as the human decided.
*Alternatives:* a pretend Google page outside production (works with no set-up, but is code to keep that only looks like Google);
a second client for development (keeps the production secret off laptops, and needs no code if wanted later).

### 7. Tests

- Most scenarios run against `createApp` with an in-memory database. A test helper replaces `fetch` for
  `https://oauth2.googleapis.com/token` and answers with an ID token for a given profile, or an error. Better Auth doesn't
  check the signature of a token it fetched itself from Google, so the helper's needs none.
- Forms, messages and the account page run in browser mode with the fake API.
- End-to-end, the spawned server preloads the same helper with `node --import`, and Playwright answers
  `https://accounts.google.com/**` with a page of links back to the app: one per profile, and "Cancel". Covered there: a new
  player through an invite link, connecting and disconnecting, cancelling, and the cookies of `page.privacy`.
- No automated test reaches Google. The human's try-out below is the check that the real one works.

## Risks / Trade-offs

- **Whoever controls an address at Google gets its account here.** → They could already take it with a reset email.
- **Someone who uses both ways loses the password they typed but never confirmed.** → They are signed in, and "Set a
  password" gives them a new one. Keeping it would leave a way in for whoever typed it.
- **Better Auth's defaults change in an update.** → Each default we switch off has a scenario.
- **Google's client is deleted or its secret expires.** → Players get the message, and can set a password by email.
- **The production secret is on the developer's machine,** in `.env`, which git ignores. → Accepted; see §6.

## Migration Plan

By a human, before the release:

1. In the Google Cloud console, create a web client with the redirect addresses
   `https://wargaming.saltares.dev/api/auth/callback/google`, `http://localhost:5173/api/auth/callback/google` and
   `http://localhost:8080/api/auth/callback/google`.
2. On its consent screen, give `https://wargaming.saltares.dev` as the home page and `/privacy` there as the privacy
   policy, and publish it. Unpublished, only listed test users can sign in.
3. In the homelab repository, give the container both settings.

The release can go out before this: the buttons stay hidden until the settings are there. Going back to the version before it
needs `yarn migrate:down` first, since an older server refuses a newer database. Players who only used Google then sign in
after setting a password by email.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

1. Copy `.env.example` to `.env` and set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Without them everything runs, with
   no Google buttons.
2. Open http://localhost:5173/sign-up, click "Continue with Google", and choose a username.
3. On the account page, "Disconnect Google" is disabled. Choose "Set a password", open the link printed in the
   terminal, sign in with the new password, then disconnect and connect Google.
4. Sign up with another Google address of yours and a password, don't confirm it, and then use "Continue with Google" with it:
   you are in, and that password doesn't work.
