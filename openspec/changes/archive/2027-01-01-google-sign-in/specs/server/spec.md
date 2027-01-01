## ADDED Requirements

### Requirement: [server.google] Settings for Google sign-in
With `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` both set, the server SHALL offer Google sign-in. Otherwise it starts
as usual, refuses Google sign-ins, and no page shows "Continue with Google" or "Connect Google". With only one of them
set, it prints a warning at start that names the missing one and never holds the secret. The pages also hide
the buttons when the server doesn't say whether it offers Google sign-in.

#### Scenario: [server.google#unset] Without the settings
- **GIVEN** a server with neither set
- **WHEN** `/sign-in`, `/sign-up` and a player's `/account` are opened
- **THEN** none has a Google button, signing in with a password works, and the server's output has no warning about
  Google

#### Scenario: [server.google#half] Only one of them
- **WHEN** the production server starts with only `GOOGLE_CLIENT_SECRET=secret1` set
- **THEN** it starts, its output has a warning that names `GOOGLE_CLIENT_ID` and doesn't hold `secret1`, and `/sign-in` has
  no Google button

#### Scenario: [server.google#address] Where Google sends players back
- **GIVEN** both are set, and the server's public address is `https://wargames.example`
- **WHEN** a Google sign-in starts
- **THEN** the address it opens at Google holds the client ID and the redirect address
  `https://wargames.example/api/auth/callback/google`, and not the secret
