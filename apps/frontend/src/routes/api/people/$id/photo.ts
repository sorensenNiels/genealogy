import { createFileRoute } from "@tanstack/react-router";

import { proxyToBackend } from "../../../../server/proxy-to-backend";

/** Uploads or deletes a person's own photo. The backend's path has no `/api`. */
export const Route = createFileRoute("/api/people/$id/photo")({
  server: {
    handlers: {
      POST: ({ request, params }) => proxyToBackend(`/people/${params.id}/photo`, request),
      DELETE: ({ request, params }) => proxyToBackend(`/people/${params.id}/photo`, request),
    },
  },
});
