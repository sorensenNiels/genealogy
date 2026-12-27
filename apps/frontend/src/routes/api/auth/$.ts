import { createFileRoute } from "@tanstack/react-router";

import { proxyToBackend } from "../../../server/proxy-to-backend";

/**
 * Every /api/auth/* request (email/password, Google OAuth, session reads,
 * sign-out) goes to apps/backend's better-auth handler, which does all the
 * actual work. This exists only so the browser has a single origin (this
 * app's) for both pages and auth.
 */
function proxyAuth({ request }: { request: Request }): Promise<Response> {
  const url = new URL(request.url);
  return proxyToBackend(`${url.pathname}${url.search}`, request);
}

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: proxyAuth,
      POST: proxyAuth,
      PUT: proxyAuth,
      PATCH: proxyAuth,
      DELETE: proxyAuth,
    },
  },
});
