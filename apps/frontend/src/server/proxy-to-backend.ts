import { backendUrl } from "./env";

/**
 * Raw pass-through to apps/backend for what doesn't fit `createServerFn`
 * (which buffers a whole request body): uploads, downloads and better-auth.
 * The request goes on as it came, cookie included, so apps/backend's own
 * session, role and size checks run unmodified; the response comes back as
 * it is, `Set-Cookie` included. The body is streamed, never held in memory:
 * a backup to restore can be hundreds of megabytes.
 */
export async function proxyToBackend(path: string, request: Request): Promise<Response> {
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  // These describe the incoming connection, not the request, and Node's fetch
  // refuses to send them.
  const headers = new Headers(request.headers);
  headers.delete("expect");
  headers.delete("transfer-encoding");
  const init: RequestInit & { duplex: "half" } = {
    method: request.method,
    headers,
    body: hasBody ? request.body : null,
    // Node's fetch requires this for a streamed body; TypeScript's DOM types don't know it.
    duplex: "half",
    // A redirect is for the browser to follow — Google sign-in depends on it.
    redirect: "manual",
  };
  const response = await fetch(`${backendUrl}${path}`, init);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}
