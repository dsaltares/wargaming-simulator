# Proposal

## Why

Signing up takes a password, an email and a trip to the inbox before a player can join a friend's game. Most
players have a Google account, which already proves their address. This is the second step of online play in the
roadmap, left out of `accounts` on purpose.

## What Changes

- **"Continue with Google"** on the sign-in and sign-up pages. A new player gets a confirmed account with no email
  to wait for, and chooses a username.
- **Same address, same account.** With a confirmed account for that address, Google signs in to it, and the password
  keeps working. If the account was never confirmed, its password is removed, since whoever typed it may not own
  the address.
- **The account page** shows the ways to sign in, and connects or disconnects Google. Google can't be disconnected
  while it is the only way in. A player without a password can set one through the usual reset email.
- **Invite links survive choosing a username.** A new player who came for a page, such as a friend's game, gets there
  after choosing one, instead of the home page.
- **Little is stored.** Only Google's ID for the account: no name, picture or access to anything at Google.
- **Two optional settings** for the server. Without them there are no Google buttons and everything else works.

## Out of scope

- Other providers, such as Discord or Apple, and Google's One Tap prompt.
- Connecting a Google account whose address differs from the account's.
- Changing an account's email address, including when it changes at Google.
- An email telling the player that Google was connected or disconnected.
- Showing Google's name or picture.
- The homelab side: the two settings live in the homelab repository.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `accounts`: signing in with Google, connecting and disconnecting it, where choosing a username leads, the account
  page, and what deleting removes.
- `pages`: what the privacy page says about Google and cookies, and a link to it from `/sign-in`.
- `server`: the two settings.

## Impact

- `packages/server`: Better Auth's Google provider, a small migration (one index), and three procedures in the
  typed API. No new dependency.
- `packages/app`: a button on two pages, a section on the account page, and the username page.
- **Before release**, a human creates the Google client and sets its ID and secret (design, "Migration Plan").
- `packages/core`, saved games and solo play don't change.
