#!/usr/bin/env bash
# Stop hook: CLAUDE.md requires `pnpm check` and `pnpm test` to pass before
# work is reported done. Only worth enforcing when the working tree actually
# has uncommitted changes — a trivial stop (answering a question, reading
# code) leaves it clean and should not pay for a full check+test run.
#
# It also skips the run when the working tree is byte-for-byte what last
# passed: a turn that only reads or talks after a green run changes nothing,
# and a full check+test there is minutes of waiting for the same answer. The
# fingerprint of the last passing tree lives inside .git, so it is never
# committed and is per clone.
set -uo pipefail

repo_root="$(git rev-parse --show-toplevel 2>/dev/null)" || exit 0
cd "$repo_root"

if [ -z "$(git status --porcelain)" ]; then
  exit 0
fi

block() {
  jq -n --arg reason "$1" '{decision: "block", reason: $reason}'
  exit 0
}

# A route file TanStack Start replaced with its placeholder still type-checks,
# so the gate below would pass it; look for it explicitly (see CLAUDE.md,
# "Never let a route file be empty while `pnpm dev` runs").
placeholders="$(grep -rln 'Hello "/' apps/frontend/src/routes 2>/dev/null || true)"
if [ -n "$placeholders" ]; then
  block "These route files were replaced by TanStack Start's placeholder (\"Hello /…\") and have lost their content. Restore them (git show HEAD:<path>, or rewrite them) using the atomic temp-file-then-rename write from the add-route skill:

$placeholders"
fi

# Tracked changes (staged or not) plus the content of untracked files.
fingerprint="$(
  {
    git diff HEAD --binary
    git ls-files --others --exclude-standard -z | xargs -0 -r sha256sum
  } | sha256sum | cut -d' ' -f1
)"
pass_file="$(git rev-parse --git-dir)/claude-check-gate.pass"
if [ -f "$pass_file" ] && [ "$(cat "$pass_file")" = "$fingerprint" ]; then
  exit 0
fi

output="$(pnpm check 2>&1 && pnpm test 2>&1)"
status=$?

if [ "$status" -eq 0 ]; then
  printf '%s' "$fingerprint" >"$pass_file"
  exit 0
fi

block "The check gate CLAUDE.md requires (pnpm check && pnpm test) failed. Fix the issues below before reporting this work as done:

$(printf '%s' "$output" | tail -c 4000)"
