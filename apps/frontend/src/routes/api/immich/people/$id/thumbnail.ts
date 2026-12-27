import { createFileRoute } from "@tanstack/react-router";

import { proxyToBackend } from "../../../../../server/proxy-to-backend";

/**
 * An Immich person's face thumbnail. Proxied, unlike a person's own uploaded
 * photo under `/uploads/*`, because every Immich read needs the API key the
 * backend holds (see "Photos & albums via Immich" in docs/FEATURES.md).
 */
export const Route = createFileRoute("/api/immich/people/$id/thumbnail")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        proxyToBackend(`/immich/people/${params.id}/thumbnail`, request),
    },
  },
});
