#!/usr/bin/env bash
# PreToolUse hook for Bash: this repo uses pnpm only (CLAUDE.md, "Package
# manager"). Rejects a command that runs npm, npx or yarn and tells Claude the
# pnpm form, so a command copied from a third-party README never runs as-is.
#
# Only a command word counts — at the start, or after ; & | ( $( ` or
# xargs/exec/env/sudo, past any VAR=value prefixes — so a quoted
# `grep "npm view" README.md` or a path containing "npm" isn't blocked.
set -uo pipefail

command="$(jq -r '.tool_input.command // ""')"

if printf '%s' "$command" |
  grep -Eq '(^|[;&|(`]|\$\(|\b(xargs|exec|env|sudo|time))[[:space:]]*([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*[[:space:]]+)*(npm|npx|yarn)([[:space:]]|$)'; then
  cat >&2 <<'EOF'
Blocked: this repo uses pnpm, never npm/npx/yarn (CLAUDE.md, "Package manager").
Translate the command:
  npm run <script> / yarn <script>  ->  pnpm <script>  (or pnpm --filter <pkg> <script>)
  npm install <pkg> / yarn add      ->  add it to the catalog: in pnpm-workspace.yaml, then pnpm add <pkg>@catalog:
  npx <tool>                        ->  pnpm dlx <tool>   (or pnpm exec <bin> for an installed binary)
  npm view <pkg>                    ->  pnpm view <pkg>
EOF
  exit 2
fi
exit 0
