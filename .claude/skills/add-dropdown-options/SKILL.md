---
name: add-dropdown-options
description: Add a dropdown, radio group or other closed set of choices to this repo the right way — as a configurable-options topic admins edit in Settings, not a z.enum or pgEnum. Use whenever a new field stores one of a fixed list of values, or someone reaches for an enum.
---

# A closed set of choices: a configurable-options topic

Admins add, rename, reorder and remove choices in Settings → Dropdown options,
so a new choice must never need a migration. That rules out `pgEnum` and a
static `z.enum([...])` for the field's values.

**First decide whether the field is genuinely structural**, meaning code
branches on the exact values in a way a runtime-editable list can't support
(examples: `citationFactType`, `gender`). If you're unsure, **ask the user**;
the default is a topic. See "Configurable dropdown options, not hardcoded
enums" in `TECH_STACK.md`.

## Steps

1. **Topic key** — add it to `configurableTopicSchema` and `TOPIC_LABELS` in
   `packages/core/src/configurable-options.ts`. The topic list itself is code;
   only the options within a topic are data.
2. **The column** storing the choice is plain `text` in
   `packages/db/src/schema.ts`, with a comment naming the topic (see
   `personEvents.eventType`). Then follow the `schema-change` skill.
3. **Seed the options** in the same migration, appended to the generated SQL:

   ```sql
   --> statement-breakpoint
   INSERT INTO "configurable_options" ("topic", "key", "label", "label_da", "sort_order", "is_protected") VALUES
   ('my_topic', 'first_key', 'First label', 'Første etiket', 0, false),
   ('my_topic', 'other', 'Other', 'Andet', 1, true);
   ```

   `key` is what the column stores and never changes; `label` (English),
   `label_da` (Danish — always seed it) and `sort_order` are editable. Mark a key `is_protected` only when code depends on that exact
   key (as `event_type`'s `other`/`birth`/`death` do). Protected options can be
   relabeled but not deleted.
4. **Settings page label** — add `my_topic: t("settings.topic.my_topic")` to the
   topic-label map in `apps/frontend/src/routes/settings.tsx`, and the string in
   both locales (the `add-translations` skill).
5. **In the UI** — read options with `useConfigurableOptions()`
   (`lib/configurable-options.ts`), which labels them in the UI language;
   a loader prefetches `listOptionsQuery()` (`lib/queries.ts`). Never
   `useQuery(listOptionsQuery())` directly outside Settings — that shows
   English labels to Danish users. Then:
   - `selectOptionsFor(options, "my_topic")` for a `Select`'s `options`,
   - `optionsFor(options, "my_topic")` for the raw rows,
   - `labelFor(options, "my_topic", key)` to display a stored key,
   all from `apps/frontend/src/lib/person-display.tsx`. Never a hardcoded
   `Record<Key, string>` label map.
6. **Validation** — in the `@genealogy/core` input schema the field is a plain
   string (as `eventType` is), not a `z.enum`. The backend doesn't check keys
   against the topic today; the UI only offers current options. If a field
   needs a real check, raise it with the user rather than adding an enum.
7. **GEDCOM** — if the value should round-trip, map it in the import/export.

Option labels are user data, not app strings, so they aren't translated
through i18n: each option carries its own English `label` and Danish
`labelDa`, edited in Settings. Backend code that shows a label in a chosen
language uses `optionLabel(option, language)` from `@genealogy/core`.
