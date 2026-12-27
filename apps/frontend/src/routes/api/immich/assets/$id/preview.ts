import { createFileRoute } from "@tanstack/react-router";

import { proxyToBackend } from "../../../../../server/proxy-to-backend";

/** An Immich asset's larger preview image. */
export const Route = createFileRoute("/api/immich/assets/$id/preview")({
  server: {
    handlers: {
      GET: ({ request, params }) => proxyToBackend(`/immich/assets/${params.id}/preview`, request),
    },
  },
});
