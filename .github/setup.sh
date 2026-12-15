#!/usr/bin/env bash
# Idempotent GitHub setup for the factory: labels, merge settings, and the ruleset on main.
# Run by a human (agents are denied ruleset and repo-settings changes): .github/setup.sh
set -euo pipefail

repo="${1:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}"
echo "Configuring $repo"

label() { gh label create "$1" --repo "$repo" --color "$2" --description "$3" --force >/dev/null; }
label epic "5319e7" "One approved OpenSpec change; tickets are its sub-issues"
label ticket "1d76db" "One agent's work: one PR"
label ready "0e8a16" "Epic passed the ticket gate; /build may drive it"
label in-progress "fbca04" "An implementer owns this ticket"
label gap "d93f0b" "Opened because the epic gate found an unproved scenario"
label needs-human "b60205" "Automation leaves this alone until a human removes the label"
echo "  labels ok"

# Squash only, auto-merge on, tidy branches.
gh api --method PATCH "repos/$repo" \
  -F allow_auto_merge=true \
  -F allow_squash_merge=true \
  -F allow_merge_commit=false \
  -F allow_rebase_merge=false \
  -F delete_branch_on_merge=true \
  -f squash_merge_commit_title=PR_TITLE \
  -f squash_merge_commit_message=PR_BODY >/dev/null
echo "  merge settings ok"

# Ruleset on the default branch: PRs only, squash, resolved conversations, and the required
# checks: the CI checks and the reviewer's commit status. Code-owner review makes GitHub, not the
# factory, hold PRs that touch protected paths or specs (.github/CODEOWNERS) for the human.
# Repository admins may bypass, but only through a pull request: that is how protected and spec
# PRs (which fail factory-pr on purpose) get merged by the human.
ruleset=$(cat <<'JSON'
{
  "name": "main",
  "target": "branch",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["~DEFAULT_BRANCH"], "exclude": [] } },
  "bypass_actors": [{ "actor_id": 5, "actor_type": "RepositoryRole", "bypass_mode": "pull_request" }],
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    {
      "type": "pull_request",
      "parameters": {
        "required_approving_review_count": 0,
        "dismiss_stale_reviews_on_push": false,
        "require_code_owner_review": true,
        "require_last_push_approval": false,
        "required_review_thread_resolution": true,
        "allowed_merge_methods": ["squash"]
      }
    },
    {
      "type": "required_status_checks",
      "parameters": {
        "strict_required_status_checks_policy": false,
        "required_status_checks": [
          { "context": "typecheck" },
          { "context": "lint" },
          { "context": "knip" },
          { "context": "test" },
          { "context": "spec" },
          { "context": "factory-pr" },
          { "context": "factory/review" }
        ]
      }
    }
  ]
}
JSON
)

existing=$(gh api "repos/$repo/rulesets" --jq '.[] | select(.name == "main") | .id')
if [[ -n "$existing" ]]; then
  gh api --method PUT "repos/$repo/rulesets/$existing" --input - <<<"$ruleset" >/dev/null
else
  gh api --method POST "repos/$repo/rulesets" --input - <<<"$ruleset" >/dev/null
fi
echo "  ruleset ok"
