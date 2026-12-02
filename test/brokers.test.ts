import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAdapters, createServerAdapters } from "../src/brokers";

const broker = { id: "broker-1", name: "Local", url: "http://localhost:9090/ngsi-ld/v1" };

let fetch: ReturnType<typeof vi.fn<typeof globalThis.fetch>>;
const urls = () => fetch.mock.calls.map(([input]) => String(input instanceof Request ? input.url : input));

beforeEach(() => {
    fetch = vi.fn<typeof globalThis.fetch>(
        async () => new Response("[]", { status: 200, headers: { "content-type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetch);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("createAdapters", () => {
    it("talks to the broker directly", async () => {
        await createAdapters(broker).subscriptions!.list();
        expect(urls()[0]).toMatch(/^http:\/\/localhost:9090\/ngsi-ld\/v1\/subscriptions/);
    });
});

describe("createServerAdapters", () => {
    it("lists the subscriptions through the Aquila server", async () => {
        await createServerAdapters(broker).subscriptions!.list();
        expect(urls()[0]).toMatch(
            new RegExp(`^${window.location.origin}/api/brokers/broker-1/ngsi-ld/v1/subscriptions`),
        );
    });

    it("reads the notification history from the Aquila server", async () => {
        await createServerAdapters(broker).notifications!.list({});
        expect(urls()[0]).toBe("/api/brokers/broker-1/notifications");
    });

    it("still reads the entities from the broker directly", async () => {
        await createServerAdapters(broker).entities.listTypes();
        expect(urls()[0]).toMatch(/^http:\/\/localhost:9090\/ngsi-ld\/v1\/types/);
    });
});
