import { http, HttpResponse } from "msw";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, expect, it } from "vitest";
import { mswServer } from "./msw.js";

describe("Simulation des API externes", () => {
  it("fait échouer une requête vers HelloAsso qui n'est pas simulée", async () => {
    await expect(
      fetch("https://api.helloasso.com/oauth2/token", { method: "POST" }),
    ).rejects.toThrow();
  });

  it("laisse passer une requête vers un hôte local", async () => {
    const localServer = createServer((_request, response) => {
      response.end("local");
    });
    await new Promise<void>((resolve) => localServer.listen(0, resolve));
    const { port } = localServer.address() as AddressInfo;

    try {
      const response = await fetch(`http://localhost:${port}/ping`);
      expect(await response.text()).toBe("local");
    } finally {
      localServer.close();
    }
  });

  it("répond avec le handler ajouté par le test", async () => {
    mswServer.use(
      http.post("https://api.helloasso.com/oauth2/token", () =>
        HttpResponse.json({ access_token: "fake-token" }),
      ),
    );

    const response = await fetch("https://api.helloasso.com/oauth2/token", {
      method: "POST",
    });

    expect(await response.json()).toEqual({ access_token: "fake-token" });
  });
});
