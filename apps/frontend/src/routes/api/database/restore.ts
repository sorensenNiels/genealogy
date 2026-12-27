import { createFileRoute } from "@tanstack/react-router";

import { proxyToBackend } from "../../../server/proxy-to-backend";

/** Uploads a backup file to restore from. */
export const Route = createFileRoute("/api/database/restore")({
  server: {
    handlers: {
      POST: ({ request }) => proxyToBackend("/database/restore", request),
    },
  },
});
