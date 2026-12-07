---
name: schema-change
description: Change the database in this repo — add, drop, rename or retype a Postgres table or column via Drizzle, or change what lives in the Apache AGE graph (Person nodes, PARENT_OF/SPOUSE_OF edges). Use for any edit to packages/db/src/schema.ts, any new migration, or when existing local data gets in the way of a change.
---

# Changing the schema

## Ground rules

- **No data worth keeping.** There's no production deployment, and the local
  database is rebuilt by importing `family-tree.ged` on the Tools page. **Never
  write data migrations, backfills or compatibility shims.** Drop, rename or
  retype freely; the generated migration only has to work on an empty
  database.
- **Drizzle migrations still create the tables**, so every schema change goes
  through one.
- **A closed set of choices is never a `pgEnum` or `z.enum`.** Store it as
  plain `text` and use a configurable-options topic instead (the
  `add-dropdown-options` skill). Exceptions are genuinely structural values the
  code branches on (`citationFactType`, `gender`); ask the user rather than
  assume.
- **A notes field is plain `text` containing markdown**, edited with
  `MarkdownEditor`.

## Steps

1. Edit `packages/db/src/schema.ts`. Explain non-obvious columns in a comment
   (the file's existing comments show the level expected: why jsonb, why text,
   what a key means).
2. Shared types and Zod schemas for the new shape go in `packages/core`.
3. `pnpm db:generate`. Open the generated `packages/db/drizzle/NNNN_*.sql`
   and read it: check renames weren't turned into drop+add you didn't intend,
   and give the file a descriptive name if drizzle-kit picked a random one
   (rename the `.sql` file and its `tag` in `drizzle/meta/_journal.json`).
4. Seed rows the app relies on (protected configurable options, for example)
   by appending `INSERT` statements to that migration, separated with
   `--> statement-breakpoint`.
5. `pnpm db:migrate`.
6. If the migration fails because of **existing rows**, don't patch around the
   data. Tell the user and **ask before** `make db-reset`: it destroys the
   `db` volume (their working copy), recreates it and applies all migrations.
   Afterwards they sign in, open Tools and import `family-tree.ged`.

## The graph half

Relationships live in the AGE graph `family_tree`, people in `persons`.

- **A change that creates people must create their `Person` nodes** too
  (`createPersonNodes` in `packages/db/src/graph.ts`), in the same
  `inGraphTransaction`. Deleting people removes the nodes the same way.
- Cypher text is code: graph name, query body and result columns are spliced
  in, so **every user value goes through `params`**. Don't route around the
  guards in `cypher()`.
- Use `cypher()`, `withGraphClient` or `inGraphTransaction`; raw `pool.query`
  skips `LOAD 'age'`.
- Cap variable-length traversals: a bad tree can make someone their own
  ancestor.
- `search_path` stays `public, ag_catalog`; qualify AGE names
  (`ag_catalog.cypher`).

## Finish

Update the GEDCOM import/export (`apps/backend/src/gedcom/`) if the new field
should round-trip; this app's own fields travel as underscore tags. Update the
Tools two-store consistency check if graph shape changed. Then `pnpm check` and
`pnpm test`.
