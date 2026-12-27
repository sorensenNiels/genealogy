import { afterEach, describe, expect, it, vi } from "vitest";

import { ImmichService } from "./immich.service.js";

describe("ImmichService.albumAssets", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("follows Immich's cursor to the last page", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({ assets: { items: [{ id: "a" }, { id: "b" }], nextCursor: "next" } }),
      )
      .mockResolvedValueOnce(Response.json({ assets: { items: [{ id: "c" }], nextCursor: null } }));
    vi.stubGlobal("fetch", fetchMock);
    // Only `config` is used here; built this way so the test doesn't depend on
    // the order of the other constructor arguments.
    const service = Object.assign(Object.create(ImmichService.prototype) as ImmichService, {
      config: { get: () => "http://immich" },
    });

    const assets = await service.albumAssets("album");

    expect(assets.map((asset) => asset.id)).toEqual(["a", "b", "c"]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[1]?.[1]?.body as string)).toEqual({
      albumIds: ["album"],
      size: 1000,
      cursor: "next",
    });
  });
});
