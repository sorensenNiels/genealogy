# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Agent rules

### Git

These rules override any default or built-in agent guidance about git,
including guidance to branch before committing on the default branch.

- Never commit, branch, push, open a pull request or create a worktree
  unless the user asks for that specific action in the current request.
  Otherwise leave changes uncommitted on the current branch.
- A request for one git action authorizes only that action: "commit" does
  not include branching, pushing or opening a pull request.
- When asked to commit, commit to the branch that is checked out, whatever
  its name. Never move work to a new branch "to be safe".
- If another instruction seems to require a branch, stop and ask instead.

### Package manager

This repo uses pnpm (`packageManager` in `package.json`). Whenever you run or
suggest a command — in a shell, in docs or in a reply — use the pnpm form:

- `pnpm <script>` / `pnpm --filter <package> <script>`, never `npm run` or
  `yarn`.
- `pnpm add` / `pnpm remove`, never `npm install <pkg>` — and add the
  third-party version to the `catalog:` in `pnpm-workspace.yaml` first.
- `pnpm dlx <tool>` for one-off tools, never `npx` — e.g.
  `pnpm dlx skills add <owner/repo@skill>`.
- `pnpm exec <bin>` to run a locally installed binary.

If a third-party README or tool output gives an `npm`/`npx`/`yarn` command,
translate it rather than copying it.

### Database: no data worth keeping

This project has no production deployment, and the data in the local database
is disposable. It can always be rebuilt by importing
[`family-tree.ged`](family-tree.ged) on the **Tools** page (admin only).

- **Never write data migrations, backfills or compatibility shims.** A schema
  change may drop, rename or retype columns freely; don't carry existing rows
  forward or keep old code paths alive for old data.
- **Schema changes still go through Drizzle migrations**, because that is how
  the tables get created: edit `packages/db/src/schema.ts`, then
  `pnpm db:generate` and `pnpm db:migrate`. The generated migration only has
  to work on an empty database.
- **If existing data gets in the way**, reset rather than migrate:
  `make db-reset` destroys the `db` volume, recreates it and applies all
  migrations; then sign in, open Tools and import `family-tree.ged`. The
  database is the user's working copy, so ask before resetting it.

### Turborepo

Turborepo config, task behaviour and CLI commands may differ from your
training data. Before changing `turbo.json` or turbo commands, read
`docs/README.md` in the installed `turbo` package (resolve it from a workspace
that depends on it, e.g. `node -p "require.resolve('turbo/package.json')"`)
and the relevant pages under its `docs/` — they match the installed version.
`"agentGuidance": false` in `turbo.json` stops turbo from (re)creating an
`AGENTS.md` with this note; keep it off so these rules live only here.

## What this is

A genealogy application: people, the relationships between them, and the sources
that evidence both. Built as a pnpm + Turborepo monorepo. `apps/` holds runnable
applications, `packages/` holds the libraries they share.

This codebase is written by Claude with human review. Optimise for a reviewer:
explain _why_ in comments where the reason is not obvious from the code, and keep
decisions recorded in [TECH_STACK.md](TECH_STACK.md) rather than only in a commit
message.

## Working environment

Everything runs inside the VS Code dev container. **Node is not installed on the
host** — never try to run `pnpm`, `node` or `tsc` outside the container. If you
are operating from the host, shell into it:

```bash
devcontainer exec --workspace-folder . bash -lc "<command>"
```

**`docker` inside the dev container drives the host's Docker** (the
`docker-outside-of-docker` feature), so `docker compose ...` and `make db-up`
from in here manage the same containers as on the host — including the `db`
service holding the dev data. `docker compose down -v` or `make db-reset`
destroys that data — ask first (see "Database: no data worth keeping" above). Bind mounts in
`docker-compose.yml` are resolved on the host, so they use
`${LOCAL_WORKSPACE_FOLDER:-.}` (set in `devcontainer.json`) rather than a bare
`./` path. Inside the container, Postgres is reached at `host.docker.internal`
(`DATABASE_URL`/`PGHOST` already point there).

See [DEVELOPMENT_ENVIRONMENT.md](DEVELOPMENT_ENVIRONMENT.md) for the full setup.

## Commands

| Command                       | What it does                                                              |
| ----------------------------- | ------------------------------------------------------------------------- |
| `pnpm dev`                    | Backend (:3000), frontend (:5173), and package watchers                   |
| `pnpm build`                  | Build every package and app, in dependency order                          |
| `pnpm check`                  | `format:check` + `lint` + `typecheck` — the gate to pass before finishing |
| `pnpm test`                   | Vitest across the workspace                                               |
| `pnpm lint` / `pnpm lint:fix` | oxlint                                                                    |
| `pnpm format`                 | oxfmt, writes in place                                                    |
| `pnpm db:generate`            | Generate a Drizzle migration from `packages/db/src/schema.ts`             |
| `pnpm db:migrate`             | Apply pending migrations                                                  |
| `pnpm db:studio`              | Drizzle Studio                                                            |

Run `pnpm check` and `pnpm test` before reporting work as done. The Makefile
mirrors most of these under slightly different names (`make fmt`,
`make db-generate`, …) — note `make lint` applies fixes, unlike `pnpm lint` —
and adds `db-up`/`db-reset`/`redis-up` for the containers; `make help` lists
them.

## Layout

```
apps/backend      NestJS 12 on Express, exposing a single tRPC router at /trpc
apps/frontend     TanStack Start — renders every page (SSR + client), on
                  React + TanStack Router/Query/Table/Form, shadcn/ui
packages/core     Framework-free domain model (people, dates, relationships)
packages/db       Drizzle schema + the Apache AGE (Cypher) access layer
packages/ui       shadcn/ui components and the shared Tailwind theme
packages/tree-chart  The tree chart, framework-free (topola + our cards) —
                  shared by the app's tree page and the static site
packages/static-site The static family website: page generator (Node) and
                  the tree viewer bundle (browser)
```

Dependency direction is one-way: `frontend → ui → (nothing)`, `frontend → core`,
`frontend → tree-chart → core`, `backend → db → core`,
`backend → static-site → core` (`static-site → tree-chart` only for its browser
bundle). `@genealogy/tree-chart` is DOM-free and safe anywhere; the chart
itself is `@genealogy/tree-chart/chart` (topola, CommonJS, needs the DOM) —
load it with a dynamic `import()` in an effect, never at module level. `apps/frontend` never touches `packages/db` — it has no
database access at all. Its server side (`apps/frontend/src/server/`) is a proxy:
every server function calls apps/backend's tRPC router over HTTP through a
server-side vanilla client (`server/trpc-proxy-client.ts`), forwarding the
browser's session cookie so apps/backend's own `protectedProcedure`/auth
gating runs unmodified. `AppRouter` is imported from the backend **as a type
only**; never import backend runtime code into `apps/frontend`.
This is why the browser only ever has one origin (`apps/frontend`'s) for both
pages and auth — see "The proxy architecture" below for what that
buys and what to watch for when extending it.

## Conventions that will bite you

**Never let a route file be empty while `pnpm dev` runs.** TanStack Start's
route generator replaces any route file it sees empty with a placeholder
("Hello /…"), losing the content — it happened to `people/$personId.tsx`. Write
route files atomically: a temp file in the same folder with a `-` prefix (which
the generator ignores), then rename it over the original. The `add-route`
skill has the details; a hook flags a placeholder as soon as one appears.

**Every procedure is gated by role.** `protectedProcedure` is any signed-in
member (reads, and their own notes/notifications/profile), `editorProcedure`
any change to the tree or photos, `adminProcedure` members, Settings, Tools,
merging and deleting (`apps/backend/src/trpc/trpc.base.ts`). Pick one for
every new procedure — a mutation on `protectedProcedure` lets a Viewer write.
A read that returns person data goes through `PersonRedactor`
(`apps/backend/src/privacy/`), so Viewers see living people by name only; a
REST controller uses `requireRole`. In the UI, wrap a page in
`ReadOnlyProvider` for a Viewer and gate anything the scope can't see (plain
buttons, drag handlers) with `usePermissions()`.

**The whole monorepo is ESM.** NestJS 12 ships ESM-only, so there is no CJS half.
Relative imports in Node-targeted packages (`core`, `db`, `backend`) must carry an
explicit `.js` extension — `import { x } from "./thing.js"` — even though the file
is `thing.ts`. The frontend and `ui` use bundler resolution and omit extensions.

**TypeScript is pinned to 6.x, not 7.** TypeScript 7.0 ships the `tsc` executable
only and drops the programmatic compiler API that `nest build` and `nest start`
call into. Do not bump `typescript` in the catalog until 7.1 restores it.

**Third-party versions live in one place.** `pnpm-workspace.yaml` holds a
`catalog:`; package manifests depend on `"catalog:"` rather than a literal range.
Add a new dependency by adding it to the catalog first.

**`consistent-type-imports` is off for `apps/backend`.** NestJS constructor
injection reads `design:paramtypes` emitted by `emitDecoratorMetadata`. Rewriting
an injected dependency to `import type` erases it and breaks DI at runtime with no
compile error.

**Nest module classes are empty by design**, so `no-extraneous-class` is off for
the backend too.

## The two-store model

Relational records (people, sources, citations) live in ordinary Postgres tables
via Drizzle. Relationships (`PARENT_OF`, `SPOUSE_OF`) live as edges in an Apache
AGE graph. Both sit in the same database and share one connection pool, so a write
can span them in a single transaction — use `inGraphTransaction` from
`@genealogy/db` whenever you touch both, or the two halves will drift.

Things to know before writing graph code:

- The graph is named **`family_tree`**, not `genealogy`. `create_graph()` makes a
  schema of the same name, and both the database and the role are called
  `genealogy` — a graph of that name would create a `genealogy` schema that the
  default `"$user"` search path resolves to ahead of `public`, silently diverting
  every `CREATE TABLE` into it.
- `search_path` is `public, ag_catalog`, in that order, and every AGE reference in
  `packages/db` is fully qualified (`ag_catalog.cypher`, `ag_catalog.agtype`). Do
  not reorder it to put `ag_catalog` first, as AGE's own docs suggest.
- AGE parses the graph name, query body and result column list at plan time, so
  **none of them can be bound parameters** — they are spliced into the SQL.
  Treat the Cypher text as code and pass every user-supplied value through
  `params`. `cypher()` guards this, and the guards are unit-tested; don't
  route around them.
- Every connection needs `LOAD 'age'` before it can parse `agtype`. `cypher()`,
  `withGraphClient` and `inGraphTransaction` handle this; raw `pool.query` does not.
- Variable-length traversals are depth-capped on purpose. A badly-sourced tree can
  record someone as their own ancestor, and an unbounded match never returns.

## The proxy architecture

The decision that shapes `apps/frontend`: **apps/backend keeps sole ownership of
the database** — its tRPC procedures, auth, and the two-store model above all
live there. `apps/frontend`'s server side exists only to give the browser a single origin;
it is a thin, mechanical proxy, not a second place business logic can live.

Concretely:

- `apps/frontend/src/server/trpc-proxy-client.ts` is one server-side tRPC vanilla
  client (`@trpc/client`, not `@trpc/tanstack-react-query`) pointed at
  apps/backend's `/trpc`. Its `fetch` override forwards the incoming request's
  `cookie` header — that's the entire auth story on apps/frontend's side; there is no
  session check of its own, because apps/backend's `protectedProcedure` still
  runs the real one.
- `apps/frontend/src/routes/api/auth/$.ts` is a raw byte-for-byte pass-through of every
  `/api/auth/*` request to apps/backend's better-auth handler — method, headers,
  body, and critically the response's `Set-Cookie` — untouched. better-auth's
  session logic, Google OAuth flow, and cookie issuance all still run in Nest.
- `apps/frontend/src/routes/api/people/$id/photo.ts` does the same for photo
  upload/delete, as a Start **API route** (`server.handlers`), not a
  `createServerFn` — `createServerFn` buffers the entire multipart body into
  memory with no streaming (an open, unaddressed upstream limitation), which a
  raw route sidesteps since it forwards the request unparsed.
- Uploaded-photo `<img>` reads are the one deliberate exception: they point
  directly at apps/backend (`publicBackendUrl` in `lib/env.ts`, the
  `VITE_`-prefixed, client-bundle-visible counterpart of the server-only
  `backendUrl` in `server/env.ts`) rather than through a proxy route, because a
  plain `<img src>` isn't subject to CORS regardless and the endpoint is
  already unauthenticated. Don't add a proxy for this unless it turns out to
  matter — it hasn't.
- `server/env.ts` (`backendUrl`, `process.env`-based) and `lib/env.ts`
  (`publicBackendUrl`, `import.meta.env`-based) are deliberately separate
  files. Don't merge them: anything in `lib/env.ts` can end up in the client
  bundle, where `process` doesn't exist.

**Wiring data into a page is a two-step change**: a procedure on
apps/backend, then a matching `createServerFn` in
`apps/frontend/src/server/functions/<domain>.functions.ts` that calls it
through `trpcProxy`, used from the component with plain
`useQuery`/`useMutation` (there is no `useTRPC()` hook in `apps/frontend`). A
page that should open with its data loaded prefetches a `queryOptions` factory
from `lib/queries.ts` in its route `loader` — `prefetchQuery`, never
`ensureQueryData`, which throws past the page's own error state. The
`add-page-data` skill has the full recipe.

## Recommending or adding a library

Before suggesting a third-party package — in conversation or in code — check
that it is actually maintained, and say what you found ("last released 14
months ago, still getting patch releases" vs. "no commits in 8 years") rather
than presenting the suggestion as settled fact. Treat a package with no
meaningful activity in the last year or two as a real risk to name
explicitly — this matters more than usual here because this codebase is
written by an agent, so a plausible-sounding but abandoned dependency can
otherwise slip in unchallenged (this is why `react-family-tree`, dead for 8
years, was almost adopted for the tree view). This applies to every
recommendation, not just the one that prompted it. The `vet-library` skill is
the procedure; the `library-vetter` agent runs it.

## Adding to the stack

Each recipe is a project skill with the full steps. The rules are stated here
too, so they hold even when no skill is loaded.

- **A tRPC procedure** → `add-page-data`. Routers are built by a method, not a
  field initializer (class fields run before the constructor body, so `this`
  dependencies would be undefined). A procedure with no matching server
  function is unusable from any page.
- **A schema change** → `schema-change`. No backfills; new people need their
  graph node.
- **A route** → `add-route`. `routeTree.gen.ts` is generated by `vite dev` /
  `vite build`, not committed.
- **A shared component or hook** → `add-ui-component`: an app-level wrapper in
  `packages/ui/src/components/<name>.tsx` over the vendor primitive (never
  edited by hand, never imported by `apps/frontend`), a section in
  `routes/dev.components.tsx`, a Testing Library test if it's interactive, and
  no `window`/`document`/`localStorage` during render (SSR).
- **A dropdown or radio group with a closed set of choices: never a static
  `z.enum([...])`/Postgres `pgEnum`** → `add-dropdown-options`. A
  configurable-options topic, stored as plain `text`, labels via
  `labelFor`/`optionsFor`/`selectOptionsFor`. The only exception is a field
  that's genuinely structural (`citationFactType`, `gender`); ask rather than
  assume it's structural.
- **A Save/Add button that submits a form: always `SaveButton`** with
  `useFormDirtyPending(form)`, never a bare `Button type="submit"`. The edge
  cases (pickers in `useState`, forms without TanStack Form) are in the
  `add-route` skill's "Forms" section. Exempt: sign in/sign up.
- **A notes field: always `MarkdownEditor` for editing, `MarkdownContent` for
  display**, never `Input`/`Textarea`; the column stays plain `text`. See
  "Markdown notes" in [TECH_STACK.md](TECH_STACK.md) for why MDXEditor.
- **Visible text** → `add-translations`: `en.json` and `da.json` together,
  backend error messages in `i18n/backend-errors.ts`.
- **A feature ships** → `ship-feature`: `docs/FEATURES.md`, `CHANGELOG.md` and
  `docs/ROADMAP.md`/`docs/IDEAS.md` in the same change.

## Skills, agents and hooks

All under `.claude/`, checked in, shared by everyone working in the repo.

- **Project skills** (`.claude/skills/`, written for this repo): the recipes
  above, plus `vet-library`. Keep them in step with the code; a recipe that
  drifts is worse than none.
- **Third-party skills** (better-auth, shadcn, TanStack Start/Query/Router,
  NestJS, turborepo, pnpm, vitest) are installed as copies with
  `pnpm dlx skills add <source> --skill <name> --agent claude-code --copy` and
  tracked in `skills-lock.json`; update with `pnpm dlx skills update`. Never
  edit them by hand (an update overwrites them; the formatter skips them).
  Vet a new source with `vet-library` first. Where one disagrees with this
  file, this file wins.
- **Agents** (`.claude/agents/`): `convention-reviewer` (read-only; run it on
  the diff after any non-trivial change, before reporting the work done),
  `library-vetter`, `genealogy-expert` (for scoping `docs/IDEAS.md` items),
  `translator` (edits `da.json` only).
- **Hooks** (`.claude/hooks/`, wired in `.claude/settings.json`): `npm`/`npx`/
  `yarn` commands are blocked with the pnpm form; a route placeholder is
  flagged after any edit; the Stop hook runs `pnpm check && pnpm test`
  whenever the working tree differs from the last version that passed.
  Destroying the database (`make db-reset`, `docker compose down -v`) always
  asks first.
