#!/usr/bin/env bash
# PostToolUse hook: TanStack Start's route generator replaces any route file it
# sees empty with a placeholder ("Hello /…"), and the real content is lost.
# A truncate-then-write edit can hit that instant while `pnpm dev` runs — it
# happened to people/$personId.tsx. Report it right after the tool call that
# caused it, while the lost content is still in context to restore. The Stop
# hook checks again, since the generator can write a moment later.
set -uo pipefail

repo_root="$(git rev-parse --show-toplevel 2>/dev/null)" || exit 0
routes="$repo_root/apps/frontend/src/routes"
[ -d "$routes" ] || exit 0

placeholders="$(grep -rln 'Hello "/' "$routes" 2>/dev/null || true)"
[ -z "$placeholders" ] && exit 0

cat >&2 <<EOF
These route files now hold TanStack Start's placeholder ("Hello /…") instead of
their content — the generator saw them empty mid-write:

$placeholders

Restore each one now (from what you just wrote, or git show HEAD:<path>), and
write route files atomically: a temp file with a "-" prefix in the same folder,
then rename it over the original (see the add-route skill).
EOF
exit 2
