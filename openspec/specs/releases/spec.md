# releases Specification

## Purpose

Puts a new version of the app on the homelab host, and says truthfully whether that version is the one running
there. The release script is what runs on the host.

## Requirements

### Requirement: [release.rollout] The host runs the released commit
Given a Compose folder, a service and a commit, the release script SHALL pull that service's image and restart
that service, touching no other. It SHALL exit with status 0 only when the service's container is healthy and
its image was built from that commit, and then print the service and the commit.

#### Scenario: [release.rollout#success] A new version
- **GIVEN** a host running `wargaming-simulator` from commit `aaa111`, and a published image from `bbb222`
- **WHEN** the script runs for `wargaming-simulator` and `bbb222`, and the new container becomes healthy
- **THEN** it pulls and then restarts `wargaming-simulator`, in the given folder, and no other service
- **AND** it exits with status 0 and prints `wargaming-simulator is running bbb222`

#### Scenario: [release.rollout#wrong-commit] The old version is still there
- **GIVEN** the published image is still the one from commit `aaa111`
- **WHEN** the script runs for `wargaming-simulator` and `bbb222`, and the container is healthy
- **THEN** it exits with a non-zero status, and its error output contains `aaa111` and `bbb222`

### Requirement: [release.unhealthy] An unhealthy version fails the release
The release script SHALL wait up to 120 seconds for the container to become healthy. If it doesn't, the script
SHALL exit with a non-zero status and print the last 50 lines of the container's log.

#### Scenario: [release.unhealthy#log] The server doesn't start
- **GIVEN** a new version that exits at once, logging `Invalid PORT "abc"`
- **WHEN** the script runs, and waiting for a healthy container fails
- **THEN** it asked to wait for 120 seconds, exits with a non-zero status, and its error output names the
  service and contains `Invalid PORT "abc"`

### Requirement: [release.untouched] A release that can't start changes nothing
The release script SHALL leave the running container alone when the image can't be pulled, and when it is
started without a folder, a service or a commit. It then exits with a non-zero status.

#### Scenario: [release.untouched#pull] The image can't be pulled
- **WHEN** the script runs and pulling the image fails with `denied`
- **THEN** it exits with a non-zero status, its error output contains `denied`, and nothing was restarted

#### Scenario: [release.untouched#arguments] An argument is missing
- **WHEN** the script runs with no arguments, with only a folder, and with a folder and a service
- **THEN** each time it exits with a non-zero status, prints how it is used, and runs no Docker command
