---
name: add-page-data
description: Wire a new piece of data or a new action into an apps/frontend page in this repo — a tRPC procedure on apps/backend, its createServerFn wrapper in apps/frontend, a queryOptions factory and route loader, and the useQuery/useMutation call. Use whenever a page needs data or a mutation the backend doesn't expose yet, or when adding a tRPC procedure at all (a procedure with no server function is unusable from any page).
---

# Adding data or an action to a page

The frontend has no database access. Every read and write is two hops:
**apps/backend tRPC procedure → apps/frontend server function → component**.
Do all the steps; skipping one leaves a procedure no page can call.

## 1. Backend: the procedure

1. Find the feature router, e.g. `apps/backend/src/person/person.router.ts`.
   A new domain gets its own folder with `<x>.module.ts`, `<x>.service.ts`
   and `<x>.router.ts` (the module exports the router). Import the module in
   `apps/backend/src/trpc/trpc.module.ts`, inject the router into `TrpcRouter`
   (`trpc.router.ts`) and add it to the merged router there, as `userNote`
   is.
2. Add the procedure inside the router's `build()` **method**. Never a class
   field initializer: fields run before the constructor body, so injected
   `this.x` would be undefined.
3. **Pick the role gate deliberately** (`apps/backend/src/trpc/trpc.base.ts`):
   - `protectedProcedure`: any signed-in member. Reads, and a member's own
     notes, notifications and profile only.
   - `editorProcedure`: any change to the tree or photos.
   - `adminProcedure`: members, Settings, Tools, merging, deleting.
   A mutation on `protectedProcedure` lets a Viewer write. Ask the user if the
   right gate is unclear.
4. **A read returning person data goes through `PersonRedactor`**
   (`apps/backend/src/privacy/`), e.g. `this.redactor.people(viewerOf(ctx), rows)`,
   so Viewers see living people by name only. Search, lists, filters and sorts
   must not leak hidden facts either.
5. Validate input with a Zod schema from `@genealogy/core`. Add the schema
   there if none exists (the frontend will reuse it).
6. Backend rules: relative imports end in `.js`; **no `import type`** for
   injected classes (it erases `design:paramtypes` and breaks Nest DI).
7. Touching both Postgres tables and the AGE graph? Use `inGraphTransaction`
   from `@genealogy/db` so the two stores can't drift.

## 2. Frontend: the server function

In `apps/frontend/src/server/functions/<domain>.functions.ts` (one file per
domain; create it if new):

```ts
export const getThing = createServerFn({ method: "GET" })
  .validator(thingIdSchema) // reuse the @genealogy/core schema
  .handler(({ data }) => trpcProxy.thing.byId.query(data));

export const updateThing = createServerFn({ method: "POST" })
  .validator(updateThingSchema)
  .handler(({ data }) => trpcProxy.thing.update.mutate(data));
```

Queries use `GET`, mutations `POST`. Never import backend runtime code; the
`AppRouter` type is the only thing that crosses. Multipart uploads are an
exception: use a raw API route under `routes/api/` (see the photo route),
because `createServerFn` buffers the whole body.

## 3. Frontend: the query and the page

- **Page should open with the data loaded** → add a `queryOptions` factory to
  `apps/frontend/src/lib/queries.ts`, prefetch it in the route's `loader` with
  `queryClient.prefetchQuery(...)` (**not** `ensureQueryData`, which throws past
  the page's own error state), and `useQuery` the same factory in the
  component. Example: `routes/search.tsx`.
- **List that pages, sorts or filters** → `placeholderData: keepPreviousData`.
- **Small, near-certain edit** (toggle, mark-as-read, role) →
  `useOptimisticMutation` from `lib/optimistic.ts`.
- Otherwise plain `useMutation`, then invalidate the affected query keys.
- Gate UI the user's role can't use with `usePermissions()`
  (`lib/permissions.ts`); Viewer pages are wrapped in `ReadOnlyProvider`.
- Every new user-facing string goes in both locales: use the `add-translations` skill.

## 4. Finish

- Route files are written atomically (see the `add-route` skill).
- Tests: a pure rule belongs in `packages/core` with a Vitest test.
- Run `pnpm check` and `pnpm test`.
