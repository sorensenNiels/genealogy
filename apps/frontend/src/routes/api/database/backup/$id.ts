import { createFileRoute } from "@tanstack/react-router";

import { proxyToBackend } from "../../../../server/proxy-to-backend";

/** Downloads a finished backup — a "backup_ready" notification's `actionUrl`. */
export const Route = createFileRoute("/api/database/backup/$id")({
  server: {
    handlers: {
      GET: ({ request, params }) => proxyToBackend(`/database/backup/${params.id}`, request),
    },
  },
});
