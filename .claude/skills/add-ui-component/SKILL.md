---
name: add-ui-component
description: Add or extend a shared UI component or hook in packages/ui of this repo — shadcn/ui on Base UI primitives composed into an app-level component, a demo on the /dev/components showcase, and a Testing Library test for anything interactive. Use when a page needs a reusable control that @genealogy/ui doesn't have, or when changing an existing shared component.
---

# Adding a shared UI component

The installed `shadcn` skill covers the shadcn CLI in general. This is how
**this** repo layers it. Background: "shadcn/ui on Base UI" in
`TECH_STACK.md`. The move from React Aria is in progress; React Aria stays for
the photo grid, file drop zone, tag group and calendar.

## Two layers

- `packages/ui/src/components/ui/*` holds **vendor primitives**, written only by
  the shadcn CLI. Never edit them by hand; lint and format skip them, and
  `apps/frontend` may not import them (lint enforces it).
- `packages/ui/src/components/<name>.tsx` holds the **app-level component**
  that pages import as `@genealogy/ui/components/<name>`. It composes the
  primitive into the API the app wants (labels, read-only handling, i18n-free
  props). Any text the component writes itself (an `aria-label`, a default
  title or placeholder) comes from `useUiLabels()` (`lib/locale.tsx`), with
  its English in `ENGLISH_UI_LABELS` and its translation wired in
  `AppLocale` — never a string literal, or Danish members get English.

## Steps

1. Check for an existing component first: `ls packages/ui/src/components`.
   Extending one beats adding a near-duplicate.
2. If a primitive is needed, from `packages/ui`:
   `pnpm dlx shadcn@latest add <name>`. It lands in `components/ui/`.
3. Write `components/<name>.tsx`. Follow a neighbour such as `switch.tsx`:
   explain non-obvious choices in comments, honour `ReadOnlyProvider`
   (`lib/read-only`) for editable controls, and keep copy out (pages pass
   translated strings in).
4. **SSR-safe**: it also renders on the server. Don't touch
   `window`/`document`/`localStorage` during render; read them in a
   `useEffect` and start from a placeholder (the pattern in
   `hooks/use-theme.ts`).
5. **Showcase**: add a `<Section>` for it to
   `apps/frontend/src/routes/dev.components.tsx` (Tools → Development tools on
   localhost), so both themes can be checked at a glance. It's a route file, so
   follow the `add-route` skill's atomic-write rule for scripted edits.
6. **Test**: anything with real interaction (opens, selects, toggles) gets
   `components/<name>.test.tsx` driving it with Testing Library and
   `user-event`, as `switch.test.tsx` does. Query by role and accessible name.
   A demo doesn't catch a dropdown that silently stopped opening.
7. A new **hook** shared across the frontend goes in `packages/ui/src/hooks/`,
   exported as `@genealogy/ui/hooks/<name>`, with the same SSR rule.
8. New third-party dependency? Vet it first (`vet-library` skill), add it to
   the `catalog:` in `pnpm-workspace.yaml`, then depend on `"catalog:"`.
9. `pnpm check` and `pnpm test`.

## Components that already encode rules

- Submit buttons: `SaveButton` with `useFormDirtyPending(form)`; never a bare
  `Button type="submit"`.
- Notes: `MarkdownEditor` / `MarkdownContent`.
- Closed lists: `Select` fed by `selectOptionsFor` (`add-dropdown-options`).
