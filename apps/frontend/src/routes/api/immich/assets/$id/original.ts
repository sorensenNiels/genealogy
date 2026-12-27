import { createFileRoute } from "@tanstack/react-router";

import { proxyToBackend } from "../../../../../server/proxy-to-backend";

/** An Immich asset's original file, as a download. */
export const Route = createFileRoute("/api/immich/assets/$id/original")({
  server: {
    handlers: {
      GET: ({ request, params }) => proxyToBackend(`/immich/assets/${params.id}/original`, request),
    },
  },
});
