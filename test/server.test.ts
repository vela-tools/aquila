import { afterEach, describe, expect, it, vi } from "vitest";
import { loadServerBrokers, removeServerBroker, saveServerBroker, serverBrokerUrl } from "../src/server";

function serve(response: Response | Error) {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => {
        if (response instanceof Error) throw response;
        return response;
    });
    vi.stubGlobal("fetch", fetch);
    return fetch;
}

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("loadServerBrokers", () => {
    it("reads the brokers the server keeps", async () => {
        const fetch = serve(
            json([
                { id: "a", name: "Alpha", url: "http://a.example/ngsi-ld/v1" },
                { id: "b", name: "Beta", url: "http://b.example/ngsi-ld/v1", contextUrl: "http://b.example/c.jsonld" },
            ]),
        );
        await expect(loadServerBrokers()).resolves.toEqual([
            { id: "a", name: "Alpha", url: "http://a.example/ngsi-ld/v1" },
            { id: "b", name: "Beta", url: "http://b.example/ngsi-ld/v1", contextUrl: "http://b.example/c.jsonld" },
        ]);
        expect(fetch).toHaveBeenCalledWith("/api/brokers", expect.objectContaining({ cache: "no-store" }));
    });

    it("skips entries that are not brokers", async () => {
        serve(json([{ id: "a", name: "Alpha", url: "http://a.example/ngsi-ld/v1" }, { id: 1 }, null, "x"]));
        await expect(loadServerBrokers()).resolves.toEqual([
            { id: "a", name: "Alpha", url: "http://a.example/ngsi-ld/v1" },
        ]);
    });

    it.each([
        ["the server answers with an error", new Response("Bad gateway", { status: 502 })],
        ["the answer is the app's page, as under Vite alone", new Response("<!doctype html>", { status: 200 })],
        ["the answer is not a list", json({ brokers: [] })],
        ["the server cannot be reached", new TypeError("Failed to fetch")],
    ])("answers null when %s", async (_case, response) => {
        serve(response);
        await expect(loadServerBrokers()).resolves.toBeNull();
    });
});

describe("saveServerBroker", () => {
    it("puts the broker under its id", async () => {
        const fetch = serve(new Response(null, { status: 204 }));
        await saveServerBroker({ id: "broker 1", name: "Local", url: "http://localhost:9090/ngsi-ld/v1" });
        expect(fetch).toHaveBeenCalledWith("/api/brokers/broker%201", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: "Local", url: "http://localhost:9090/ngsi-ld/v1" }),
        });
    });

    it("fails when the server refuses the broker", async () => {
        serve(json({ message: "not allowed" }, 400));
        await expect(
            saveServerBroker({ id: "x", name: "Internal", url: "http://169.254.169.254/latest" }),
        ).rejects.toThrow("400");
    });
});

describe("removeServerBroker", () => {
    it("deletes the broker", async () => {
        const fetch = serve(new Response(null, { status: 204 }));
        await removeServerBroker("broker-1");
        expect(fetch).toHaveBeenCalledWith("/api/brokers/broker-1", { method: "DELETE" });
    });
});

describe("serverBrokerUrl", () => {
    it("is the broker's NGSI-LD address on the server, on Aquila's own origin", () => {
        expect(serverBrokerUrl("broker 1")).toBe(`${window.location.origin}/api/brokers/broker%201/ngsi-ld/v1`);
    });
});
