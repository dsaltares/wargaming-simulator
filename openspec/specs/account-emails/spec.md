# account-emails Specification

## Purpose

The emails the server sends about accounts: what they hold, how they are sent, and what happens when they
can't be.

## Requirements

### Requirement: [email.content] What an email holds
Every email SHALL have the same content as HTML and as plain text: what it is for, its link or links, and that it
can be ignored by someone who didn't ask for it. A confirmation or reset email also says how long its link
works. Links start with the server's public address (`server.settings`). No email holds a password or a username.

#### Scenario: [email.content#confirm] The confirmation email
- **GIVEN** a server whose public address is `https://wargames.example`
- **WHEN** `ana@example.com` signs up
- **THEN** the email's HTML and its text both hold the same link, starting `https://wargames.example/`, the
  words "1 hour", and "If you didn't ask for this, you can ignore it."

### Requirement: [email.send] Sending through the email service
With `RESEND_API_KEY` and `EMAIL_FROM` both set, the server SHALL send emails through Resend, from the address in
`EMAIL_FROM`.

#### Scenario: [email.send#request] What Resend receives
- **GIVEN** `RESEND_API_KEY=key1` and `EMAIL_FROM=Wargaming Simulator <noreply@wargames.example>`
- **WHEN** a reset email is sent to `ana@example.com`
- **THEN** Resend gets one request with the bearer token `key1`, and with that sender, that recipient, the
  subject "Reset your password", the HTML and the text

### Requirement: [email.log] Without an email service
With `RESEND_API_KEY` or `EMAIL_FROM` missing, the server SHALL send nothing and print each email's recipient,
subject and text to its output instead, so accounts can be tried without any set-up. In production it also
prints a warning when it starts.

#### Scenario: [email.log#local] Trying accounts locally
- **GIVEN** a server with neither set
- **WHEN** `ana@example.com` signs up
- **THEN** the output holds `ana@example.com`, "Confirm your email address" and the whole link, and opening
  that link confirms the account

#### Scenario: [email.log#warning] In production
- **WHEN** the production server starts with only `EMAIL_FROM` set
- **THEN** it starts, and its output has a warning naming `RESEND_API_KEY`

### Requirement: [email.failure] When sending fails
If Resend refuses an email, or doesn't answer within 10 seconds, the server SHALL log the reason, without the email's
link, and carry on. The page shows what it would have shown had the email been sent.

#### Scenario: [email.failure#refused] Resend answers with an error
- **GIVEN** Resend answers 500 to every request
- **WHEN** `ana@example.com` signs up and, separately, asks for a reset
- **THEN** the pages show what they show when the emails are sent, and the log has an error for each that
  holds "500" and no link
