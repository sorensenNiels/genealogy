---
name: add-translations
description: Add or change user-facing text in apps/frontend of this repo, in both English (en.json) and Danish (da.json) — key naming, plurals, <person>-style Trans tags, backend error messages, and the Danish terminology the app already uses. Use whenever a change adds, rewords or removes a visible string, or a backend error message users can see.
---

# Adding user-facing text (English and Danish)

Every visible string exists in **both** `apps/frontend/src/i18n/locales/en.json`
and `da.json`, under the same key. There's no fallback-to-English safety net
worth relying on. Background: "Internationalization" in `TECH_STACK.md`.

## Rules

1. **Same key, both files, same place.** Keys are grouped by area
   (`person.events.*`, `settings.person.*`, `consistency.*`); put a new key
   next to its siblings in both files.
2. **Placeholders and tags survive translation exactly**: `{{name}}`,
   `{{count}}`, and Trans component tags such as `<person>…</person>` must
   appear in the Danish string too, with the same names.
3. **Plurals** use i18next suffixes: `key_one` / `key_other`, in both files
   (Danish has the same two forms).
4. **Components** use `useTranslation()`'s `t`, or `<Trans>` when part of the
   sentence is a link or element (see `routes/-consistency-issue.tsx`).
5. **Backend errors**: apps/backend stays English-only. A new message a user
   can see from a `BadRequestException` etc. gets its Danish form in
   `apps/frontend/src/i18n/backend-errors.ts` (`EXACT`, or `TEMPLATES`
   for messages with variable parts).
6. **Not translated**: configurable-option labels (user data). Text a
   `packages/ui` component writes itself goes through `UiLabels`
   (`packages/ui/src/lib/locale.tsx`), filled from `common.ui.*` in
   `AppLocale` (`routes/__root.tsx`) — add a field there, never a literal in
   the component.
7. Write English the way the rest of the app reads: plain, short, sentence
   case, no "Please". **British spelling** (colour, customise, centre,
   digitised, afterwards). Danish should read as natural Danish, not
   word-for-word English.
   - A better-auth error (sign-in, sign-up, password, two-factor) never
     prints `error.message`: map its `code` in `lib/auth-errors.ts`.
   - Dates, times and numbers: `localeTag(i18n.language)` from
     `@genealogy/core`, never `i18n.language` itself — bare `"en"` formats
     as US English.
8. After editing, both files must still be valid JSON with identical key sets:

   ```bash
   node -e 'const f=(o,p="")=>Object.entries(o).flatMap(([k,v])=>typeof v==="object"?f(v,p+k+"."):[p+k]);const r=n=>new Set(f(JSON.parse(require("fs").readFileSync(`apps/frontend/src/i18n/locales/${n}.json`))));const e=r("en"),d=r("da");console.log("missing in da:",[...e].filter(k=>!d.has(k)),"extra in da:",[...d].filter(k=>!e.has(k)))'
   ```

9. **Every key the code names must exist** — keys aren't typed, so a key
   filed under the wrong parent passes `pnpm check` and shows as the raw key
   on the page. `src/i18n/translation-keys.test.ts` (part of `pnpm test`)
   scans the source for `t("…")`, `i18nKey="…"` and the fixed prefix of
   `` t(`a.b.${x}`) `` and fails on any that don't resolve in both files.
   Prefer a literal key, or a template with a fixed prefix, so the test can
   see it; a key held in a variable is invisible to it.

## Danish terms in use

Keep to the established words so the UI is consistent:

| English | Danish |
| --- | --- |
| Viewer / Editor / Admin | Læser / Redaktør / Administrator |
| Settings / Tools | Indstillinger / Værktøjer |
| Overview / People list | Oversigt / Personlisten |
| Source / Citation | Kilde / Kildehenvisning |
| Research note | Forskningsnote |
| Life event | Livsbegivenhed |
| Census | Folketælling |
| Alternate names | Alternative navne |
| Godparent | Fadder |
| Living / deceased | Levende / afdød |
| Family tree | Slægtstræ |

Known inconsistencies to fix rather than copy: "Records" and "Sources" are
both "Kilder" in places, and a union is "Forening" (club) in
`person.citations.union*`. Use the `translator` agent to review a larger
batch.
