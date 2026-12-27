import { createFileRoute } from "@tanstack/react-router";

import { proxyToBackend } from "../../../server/proxy-to-backend";

/** Downloads an exported family website — a "static_site_ready" notification's `actionUrl`. */
export const Route = createFileRoute("/api/static-sites/$id")({
  server: {
    handlers: {
      GET: ({ request, params }) => proxyToBackend(`/static-sites/${params.id}`, request),
    },
  },
});
