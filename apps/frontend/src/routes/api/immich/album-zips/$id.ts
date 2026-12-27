import { createFileRoute } from "@tanstack/react-router";

import { proxyToBackend } from "../../../../server/proxy-to-backend";

/** Downloads an album or library zip — an "album_zip_ready" notification's `actionUrl`. */
export const Route = createFileRoute("/api/immich/album-zips/$id")({
  server: {
    handlers: {
      GET: ({ request, params }) => proxyToBackend(`/immich/album-zips/${params.id}`, request),
    },
  },
});
