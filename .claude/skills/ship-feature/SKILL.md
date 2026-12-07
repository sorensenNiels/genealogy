---
name: ship-feature
description: Update this repo's product docs when a feature is built, changed, planned or dropped — docs/FEATURES.md, CHANGELOG.md, docs/ROADMAP.md, docs/IDEAS.md and decisions in TECH_STACK.md. Use when finishing a feature or user-visible change, when the user decides on, drops or adds an idea, or before reporting a feature as done.
---

# Keeping the product docs in step

Four files describe the product, each with one job:

| File | Holds | Marker |
| --- | --- | --- |
| `docs/IDEAS.md` | Ideas not decided on yet | 💡 |
| `docs/ROADMAP.md` | Decided on, not built yet | 🚧 |
| `docs/FEATURES.md` | What exists today, as a scannable list | ✅ |
| `CHANGELOG.md` | When each thing shipped, newest date first | — |

Plus `TECH_STACK.md` for **why**: any non-obvious decision a feature needed
(a library choice, a data-model trade-off, a deliberate limitation). Commit
messages are not where decisions live.

## The lifecycle

- **New idea** → add a 💡 entry to the right section of `IDEAS.md`. Say what it
  **builds on** when groundwork exists, and mark it **unresearched** when it
  depends on an outside service or a new library not yet vetted.
- **Idea decided on** → move it from `IDEAS.md` to `ROADMAP.md` as 🚧.
- **Shipped** (all three, in the same change as the code):
  1. Remove it from `ROADMAP.md` or `IDEAS.md`. If only part shipped, trim the
     entry to what's left.
  2. Describe it in `FEATURES.md` under its area: what a user can do, not how
     it's built. Extend an existing bullet when the feature extends it.
  3. Add it to `CHANGELOG.md` under today's date (`## YYYY-MM-DD`, then
     `### Added` / `### Changed` / `### Removed`), creating the date heading at
     the top if it's new.
- **Dropped idea** → delete it, or move it to "Set aside for now" at the bottom
  of `IDEAS.md` when the reason is worth keeping.

## Style

- Short, plain sentences. FEATURES entries stay scannable; the detail and the
  why go in `TECH_STACK.md`.
- Name settings by where they live ("Settings → Person"), and pages by what
  they're called in the UI.
- Links between these files are relative: `docs/*` files link to root files as
  `../CHANGELOG.md`; root files link to `docs/FEATURES.md`.
- Run `pnpm format` afterwards (oxfmt formats markdown too).
