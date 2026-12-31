# Proposal

## Why

The app only runs on a developer's computer. It should be at https://wargaming.saltares.dev, hosted in the
homelab like Triumph! Army Builder and Macro Tracker, and always be the latest `main`.

## What Changes

- **Every merge to `main` goes live** once CI has passed on it, without anyone doing anything.
- **A release proves itself.** It succeeds only when the homelab runs that exact commit and reports itself
  healthy. Otherwise the run on GitHub fails, with the reason and the container's log.
- **Going back** is re-running the release of an older commit.
- The README says where the app is live and how releases work.

The site is public, like the sibling apps: no login in front of it.

## Decided with the human

- Merges go live one by one, so a half-built epic is visible while it is being built. Releasing only finished
  epics, or by hand, was turned down.
- The app goes live before `accounts`. The homelab entry already has the volume, the backup and the settings
  that `accounts` needs, so that its merges don't stop the site.

## Out of scope

- The homelab side (container, tunnel address, secrets, backups). It is a pull request in the private
  `dsaltares/homelab` repository, and design.md lists what it has to provide.
- Preview deployments: branches are tried locally (constitution 1).
- Copying the database before each release. There is no database yet; see design.md, "Risks".
- Going back automatically when a release fails, and releases without a short interruption.
- Monitoring and alerts beyond GitHub's own message about a failed run.

## Capabilities

### New Capabilities

- `releases`: how a new version is put on the homelab host, and when that counts as done.

### Modified Capabilities

None. The server and its image behave as before.

## Impact

- `.github/`: a release workflow and the script it runs on the host. A protected path, so a human merges it.
- `packages/server/test`: tests of that script. No product code changes.
- GitHub settings: five secrets and two variables, added by the human before the workflow is merged.
- `README.md` and `docs/roadmap.md`.
