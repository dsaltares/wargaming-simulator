# Proposal

## Why

Online play needs to know who is playing. Today the server stores nothing and the app is one page. This
change gives the app accounts, a database and pages, which the lobby and shared games then build on.

## What Changes

- **Accounts.** Sign up with an email address and a password, confirm the address from an email, sign in
  and out, and reset a forgotten password by email.
- **Usernames.** After confirming, a player chooses a unique public username. They can change it at any
  time, and the old one is free at once.
- **Deleting an account.** Typing the username deletes the account and everything stored about it at once.
- **Pages.** A home page with "Play solo", the account pages, and a privacy page that says what is stored.
- **BREAKING: the table moves from `/` to `/play`.** The home page takes `/`. The autosaved game, theme and
  other saved choices are kept. The "Game" menu gets "Home".
- **A database.** The server keeps its data in one SQLite file, and applies pending migrations when it
  starts.
- **BREAKING: the production server needs settings.** It won't start without its public address and a
  secret. Local runs need neither.

Solo play still needs no account.

## Decided for later changes

When games are shared, a deleted account leaves those games and their replays to the other players, and
shows as "Deleted player" in them. No game is shared yet, so nothing here can prove it: `game-lobby` and
`shared-table` specify it.

## Out of scope

- Google sign-in, and linking or unlinking it: the next change, `google-sign-in`.
- Changing an account's email address, two-factor sign-in, and listing or ending single sessions.
- Profiles, avatars, finding players, and administration or banning.
- Storing solo games, armies or preferences in the account. They stay in the browser.
- Accepting terms, and languages other than English.
- The homelab side (container, address, secrets, backups), which lives in the homelab repository.

## Capabilities

### New Capabilities

- `accounts`: signing up, confirming, signing in and out, resetting a password, usernames, the account page,
  deleting an account, and limits against abuse.
- `account-emails`: how the server sends emails, and what it does when it can't.
- `pages`: the app's addresses, home page, page header and privacy page.

### Modified Capabilities

- `server`: the database, its migrations, and the settings production needs.
- `app-shell`: "Home" in the "Game" menu.
- `game-packs`: the same menu in a Triumph! game.

## Impact

- `packages/server`: a database, sign-in, a typed API and email. First data to look after in production.
- `packages/app`: a router and pages around the table, whose own code changes little.
- `yarn dev` starts the server as well as Vite. The Docker image gets a volume, and CI's image check has to
  pass the new settings (`.github/`, a protected path, so a human merges that ticket).
- `packages/core` and saved games don't change.
