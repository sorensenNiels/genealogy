import { createFileRoute } from "@tanstack/react-router";

import { proxyToBackend } from "../../../../../server/proxy-to-backend";

/** An Immich asset's thumbnail. */
export const Route = createFileRoute("/api/immich/assets/$id/thumbnail")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        proxyToBackend(`/immich/assets/${params.id}/thumbnail`, request),
    },
  },
});
