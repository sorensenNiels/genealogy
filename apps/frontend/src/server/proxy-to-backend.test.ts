import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it, vi } from "vitest";

import type { proxyToBackend } from "./proxy-to-backend";

describe("proxyToBackend", () => {
  let server: Server;

  const startBackend = async (
    handler: (req: IncomingMessage, res: ServerResponse) => void,
  ): Promise<typeof proxyToBackend> => {
    server = createServer(handler);
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", resolve);
    });
    vi.resetModules();
    vi.stubEnv("BACKEND_URL", `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    return (await import("./proxy-to-backend")).proxyToBackend;
  };

  afterEach(() => {
    vi.unstubAllEnvs();
    server.closeAllConnections();
    server.close();
  });

  it("passes an upload on while it is still arriving", async () => {
    const backend = new EventTarget();
    const firstChunk = new Promise((resolve) => {
      backend.addEventListener("chunk", resolve, { once: true });
    });
    const proxy = await startBackend((req, res) => {
      let body = "";
      req.on("data", (chunk: Buffer) => {
        body += chunk.toString();
        backend.dispatchEvent(new Event("chunk"));
      });
      req.on("end", () => res.end(`${req.method} ${req.url} ${req.headers.cookie} ${body}`));
    });
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(encoder.encode("first "));
        // Would wait for ever if the proxy collected the whole body first.
        await firstChunk;
        controller.enqueue(encoder.encode("second"));
        controller.close();
      },
    });
    const init: RequestInit & { duplex: "half" } = {
      method: "POST",
      body,
      duplex: "half",
      headers: { cookie: "session=1" },
    };
    const response = await proxy("/upload", new Request("http://frontend/api/upload", init));
    expect(await response.text()).toBe("POST /upload session=1 first second");
  });

  it("hands redirects and cookies back to the browser", async () => {
    const proxy = await startBackend((_req, res) => {
      res.writeHead(302, { location: "https://example.com/", "set-cookie": "a=1" }).end();
    });
    const response = await proxy("/api/auth/x", new Request("http://frontend/api/auth/x"));
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://example.com/");
    expect(response.headers.get("set-cookie")).toBe("a=1");
  });
});
