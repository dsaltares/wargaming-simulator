#!/usr/bin/env bash
# Runs on the homelab host: `ssh … "bash -s -- <folder> <service> <commit>" < deploy.sh`.
# Keeps to Bash 3.2, so that its tests also run on macOS.
set -euo pipefail

# req: release.untouched
usage() {
  echo 'Usage: deploy.sh <compose folder> <service> <commit>' >&2
  exit 2
}

# req: release.unhealthy
fail_unhealthy() {
  local service=$1
  echo "$service did not become healthy within 120 seconds. Its last 50 log lines:" >&2
  docker compose logs --no-color --tail 50 "$service" </dev/null >&2 || true
  exit 1
}

# req: release.rollout
check_revision() {
  local service=$1 commit=$2
  local container running
  container=$(docker compose ps --quiet "$service" </dev/null)
  running=$(docker inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' \
    "$container" </dev/null)
  if [ "$running" != "$commit" ]; then
    echo "$service is running ${running:-an unknown commit}, not $commit: the pull did not replace the image." >&2
    exit 1
  fi
  echo "$service is running $commit"
}

# The script arrives on standard input, so every Docker command reads /dev/null, and all of it is
# in functions called on the last line: bash has read the whole script before anything runs.
main() {
  if [ $# -lt 3 ] || [ -z "$1" ] || [ -z "$2" ] || [ -z "$3" ]; then
    usage
  fi
  local folder=$1 service=$2 commit=$3
  cd "$folder"
  # req: release.untouched
  if ! docker compose pull "$service" </dev/null; then
    echo "Could not pull the image of $service: nothing was restarted." >&2
    exit 1
  fi
  docker compose up -d --wait --wait-timeout 120 "$service" </dev/null || fail_unhealthy "$service"
  check_revision "$service" "$commit"
}

main "$@"
