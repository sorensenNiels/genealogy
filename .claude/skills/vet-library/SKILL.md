---
name: vet-library
description: Check whether a third-party npm package (or agent skill source) is actually maintained before recommending or adding it in this repo — npm publish history, repository activity, issue and PR handling — and report a verdict with the evidence. Use before suggesting any library in conversation or code, before `pnpm add`, and when an IDEAS.md item is marked "unresearched" because it needs one.
---

# Vetting a library

This codebase is written by an agent, so a plausible-sounding but abandoned
dependency can slip in unchallenged. `react-family-tree`, dead for 8 years,
nearly became the tree view. Every recommendation gets checked; **say what you
found**, never present a package as settled fact.

For several candidates, or a deep check, hand the work to the
`library-vetter` agent and relay its verdict.

## Evidence to collect

1. **npm** (use pnpm, never npm):

   ```bash
   pnpm view <pkg> time.modified version repository.url license engines peerDependencies
   pnpm view <pkg> time --json | tail -15   # recent release history
   ```

2. **Repository** (GitHub's public API works without a login; `gh` isn't
   signed in here):

   ```bash
   curl -s https://api.github.com/repos/<owner>/<repo> \
     | jq '{pushed_at, archived, open_issues_count, stargazers_count}'
   curl -s "https://api.github.com/repos/<owner>/<repo>/commits?per_page=5" \
     | jq '.[].commit.committer.date'
   curl -s "https://api.github.com/repos/<owner>/<repo>/issues?state=all&per_page=10&sort=updated" \
     | jq '.[] | {title, state, updated_at, pr: (.pull_request != null)}'
   ```

3. **Fit with this stack**: ESM support (the monorepo is ESM-only; NestJS 12
   is ESM-only), React 19 / TypeScript 6 peer ranges, SSR-safety for anything
   rendered by TanStack Start, bundle size for browser code, licence.

## Verdict

Report in this shape:

> **<pkg>**: maintained / slowing down / abandoned / risky.
> Last release <date> (<version>); last commit <date>; <N> open issues,
> <how they're handled>. Fits the stack: <yes / caveats>.
> Alternatives considered: <…>.

Treat **no meaningful activity in the last year or two as a real risk to name
explicitly**, not a footnote. A single-maintainer repo is a risk worth naming
too.

## If it's adopted

1. Add the version to the `catalog:` in `pnpm-workspace.yaml` first.
2. `pnpm --filter <workspace> add <pkg>@catalog:`; the manifest says
   `"catalog:"`, never a literal range.
3. Record the choice and what you found in `TECH_STACK.md` (the stack table and,
   if non-obvious, a section on why).
