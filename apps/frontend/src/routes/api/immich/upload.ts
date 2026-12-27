import { createFileRoute } from "@tanstack/react-router";

import { proxyToBackend } from "../../../server/proxy-to-backend";

/** Uploads a photo into Immich: a multipart body with the file and, optionally, an `albumId`. */
export const Route = createFileRoute("/api/immich/upload")({
  server: {
    handlers: {
      POST: ({ request }) => proxyToBackend("/immich/assets", request),
    },
  },
});
