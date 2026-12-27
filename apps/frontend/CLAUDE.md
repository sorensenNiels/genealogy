# apps/frontend

Moved from "The proxy architecture" in the root `CLAUDE.md`, which still holds
the rule (apps/backend owns the database; this app's server side is a thin
proxy) and the two-step recipe for wiring data into a page.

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
- Every raw route forwards through `proxyToBackend`
  (`apps/frontend/src/server/proxy-to-backend.ts`), which streams the body; a
  new one is a few lines calling it.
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
