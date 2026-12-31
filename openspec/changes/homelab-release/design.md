# Design

## Context

`docs/architecture.md` ("Server") has the image, and CI already builds it, starts it and waits for
`/api/health`. Nothing publishes it. Both sibling apps publish to ghcr.io and deploy over SSH through Cloudflare
Access, from a `docker.yaml` workflow and a `deploy.sh`. This change follows Macro Tracker's, and says below where
it differs.

Checked on 2026-12-31:

| Question | Found |
|---|---|
| Does the address work already? | No. `wargaming.saltares.dev` resolves, as any name under `saltares.dev` does, but answers Cloudflare error 1033 (no such tunnel). It needs its own DNS route |
| Which port is free on the host? | 3015. The siblings use 3010 to 3014 |
| Is the deploy access set up here? | No. This repository has none of the secrets and variables the siblings have |

## Goals / Non-Goals

**Goals:**
- The same moving parts as the sibling apps, so there is one way to run the homelab.
- What decides whether a release worked is in a script that tests can run.

**Non-Goals:**
- A second host, or a registry other than ghcr.io.

## Decisions

### 1. When: a workflow that follows CI

- `.github/workflows/release.yml` runs on `workflow_run` of `CI`, `completed`, on `main`. Its first job runs only if
  the conclusion is `success` **and** the event was `push`: a fork's pull request may also come from a branch called
  `main`, and must never reach the secrets.
- It checks out and labels `github.event.workflow_run.head_sha`. In a `workflow_run`, `github.sha` is the newest
  commit of `main`, not the one CI tested.
- `concurrency: { group: release, cancel-in-progress: false }`. GitHub keeps only the newest waiting run, so merges
  in quick succession skip to the last, and a rollout is never cut off half way.
- Every push to `main` is released, documentation too: a few minutes of a runner, and no list of paths to maintain.
- *Alternatives:* on push, without waiting for CI, as the siblings do (a merge that breaks `main` would go live);
  jobs in `ci.yml` (its runs on `main` cancel each other, which could stop a rollout, and it would need the secrets).

### 2. Publishing: `ghcr.io/dsaltares/wargaming-simulator`

- Job `publish`, with `packages: write`: Buildx, a login with `GITHUB_TOKEN`, and `docker/build-push-action` with
  GitHub's build cache. Tags `main` and `sha-<commit>`, label `org.opencontainers.image.revision=<commit>`.
- Tags and label are written out. `docker/metadata-action`, which the siblings use, takes them from `github.sha`,
  which is the wrong commit here (§1).
- `linux/amd64` only, as the siblings.

### 3. Rolling out: `.github/deploy/deploy.sh` (`release.*`)

- Job `deploy`, in the `production` environment, installs `cloudflared`, writes the SSH configuration as Macro Tracker's
  does, and runs `ssh … "bash -s -- '<folder>' '<service>' '<commit>'" < .github/deploy/deploy.sh`.
- The script, for its three arguments: `docker compose pull <service>`, `docker compose up -d --wait --wait-timeout 120
  <service>`, then compares the container's revision label with the commit. `--wait` uses the image's own
  `HEALTHCHECK`.
- Everything is in a `main` function called on the last line, and Docker commands read from `/dev/null`: the script
  arrives on standard input, which a command could otherwise consume.
- The siblings' lock and their clean-up of interrupted restarts are left out. They were needed because newer
  deployments cancel older ones there; here they queue.
- It lives in `.github/`, so changing what runs on the host needs a human.
- *Alternatives:* Watchtower on the host (nothing tells GitHub whether it worked, and it would be a new way of doing
  it); a self-hosted runner (unsafe with a public repository).

### 4. What the homelab provides

In `dsaltares/homelab`, as for Macro Tracker:

- `apps/wargaming-simulator/docker-compose.yml`: service and container `wargaming-simulator`, image
  `ghcr.io/dsaltares/wargaming-simulator:main`, `PORT=3015`, port `3015:3015`, `DATABASE_URL=/data/db.sqlite`, the volume
  `/data`, and `env_file: .env`.
- `env.template` with the settings from the `accounts` design (§6): `BETTER_AUTH_URL=https://wargaming.saltares.dev`,
  `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `IP_ADDRESS_HEADERS=cf-connecting-ip`. Today's server ignores them.
- The `include`, the tunnel's `wargaming.saltares.dev` → `http://wargaming-simulator:3015`, the backup of the data folder
  and of `.env`, and the README's lists.
- The data folder belongs to user and group 1000, the image's `node`. The siblings' is 1001.

### 5. Tests

- `packages/server/test/release.test.ts` runs the real script with Bash and a fake `docker` first in `PATH`, which
  records its arguments and folder and answers as the scenario says. No Docker is needed, on Linux or macOS, so the script
  keeps to what macOS's Bash 3.2 has.
- The workflow itself has no scenario, like `ci.yml`: only GitHub can run it. Its ticket is done when the first
  release has succeeded and the address shows the table.

## Risks / Trade-offs

- **The image is built twice,** by CI and by the release. → A few minutes, and CI never gets write access.
- **A bad version stays up, or down, until someone acts.** → GitHub emails about the failed run. Re-run an older
  release (for 30 days), or revert on `main`.
- **A restart interrupts the site for some seconds.** → Solo games live in the browser and aren't affected.
- **`accounts` needs its settings from its first merge that reads them.** → They are in the homelab before the first
  release (§4).
- **No copy of the database is made before a release.** → The nightly backup covers it. `accounts` starts from an empty
  database, so nothing can be lost until the next migration: `google-sign-in` has to add the copy, as the siblings' script
  has. `docs/roadmap.md` says so.
- **SSH doesn't check the host's key,** as in the siblings. → The connection goes through Cloudflare Access, by name and with
  a service token.

## Migration Plan

The order matters: the workflow fails until the rest exists.

1. **Homelab.** Merge its pull request. On the host, pull it and, straight away, create `apps/wargaming-simulator/.env`
   and add `WARGAMING_SIMULATOR_DATA_LOCATION` to `apps/borgmatic/.env`. Until both are there, `docker compose` fails for
   **every** app in the homelab, including the siblings' deployments.
   Don't run `docker compose up -d` for the whole homelab before the first release: the image doesn't exist yet.
2. **Data folder.** Create it, owned by `1000:1000`.
3. **Address.** `cloudflared tunnel route dns homelab wargaming.saltares.dev`, then restart `cloudflared`.
4. **GitHub.** Secrets `SSH_HOST`, `SSH_USER`, `SSH_PRIVATE_KEY`, `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET`,
   with the siblings' values. Variables `DEPLOY_COMPOSE_DIR` (the siblings' value) and
   `DEPLOY_SERVICE=wargaming-simulator`.
5. **This repository.** Merge the workflow's ticket. The first release follows by itself.

If the host can't pull the first image, check that its ghcr.io login can read the new package.

## How to run it

A branch runs locally as before; the image that is released is the one this builds:

```sh
docker build -t wargaming-simulator . && docker run --rm -p 8080:8080 wargaming-simulator     # http://localhost:8080
```

After the first release, open https://wargaming.saltares.dev. The "Release" run on GitHub ends with
`wargaming-simulator is running <commit>`.
