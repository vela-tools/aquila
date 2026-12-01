import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import { openDatabase, type Db } from "../src/db.ts";
import { saveRelay } from "../src/db/relays.ts";
import { notifications } from "../src/db/schema.ts";

const RELAY_ID = "0b6f3c1e-8f2a-4a8e-9d1c-2f0e5b7a9c3d";
const NOTIFICATION = {
    id: "urn:ngsi-ld:Notification:1",
    type: "Notification",
    subscriptionId: "urn:sub:1",
    notifiedAt: "2026-12-01T10:00:00.000Z",
    data: [{ id: "urn:ngsi-ld:WaterQualityObserved:1", type: "WaterQualityObserved" }],
};

type Call = { url: string; headers: Record<string, string>; body: string };

describe("POST /api/notify/:relayId", () => {
    let db: Db;
    let calls: Call[];
    let answer: () => Response;
    let app: ReturnType<typeof createApp>;

    beforeEach(async () => {
        db = openDatabase();
        await saveRelay(db, {
            brokerId: "local",
            subscriptionId: "urn:sub:1",
            relayId: RELAY_ID,
            endpoint: { uri: "http://receiver:8099/notify/alerts" },
        });
        calls = [];
        answer = () => new Response(null, { status: 200 });
        const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
            calls.push({
                url: String(input),
                headers: (init?.headers ?? {}) as Record<string, string>,
                body: Buffer.from(init?.body as Uint8Array).toString("utf8"),
            });
            return answer();
        });
        app = createApp({ db, fetch });
    });

    afterEach(async () => {
        await app.close();
        db.$client.close();
    });

    const notify = (relayId = RELAY_ID, headers: Record<string, string> = {}) =>
        app.inject({
            method: "POST",
            url: `/api/notify/${relayId}`,
            headers: { "content-type": "application/json", ...headers },
            payload: JSON.stringify(NOTIFICATION),
        });

    it("forwards the notification to the user's endpoint and answers 204", async () => {
        const response = await notify();

        expect(response.statusCode).toBe(204);
        expect(calls).toHaveLength(1);
        expect(calls[0]!.url).toBe("http://receiver:8099/notify/alerts");
        expect(JSON.parse(calls[0]!.body)).toEqual(NOTIFICATION);
    });

    it("forwards the body byte for byte, whatever its type", async () => {
        await app.inject({
            method: "POST",
            url: `/api/notify/${RELAY_ID}`,
            headers: { "content-type": "application/ld+json" },
            payload: '{ "type":  "Notification" }',
        });

        expect(calls[0]!.body).toBe('{ "type":  "Notification" }');
        expect(calls[0]!.headers["content-type"]).toBe("application/ld+json");
    });

    it("passes the broker's headers, but not those of its connection", async () => {
        await notify(RELAY_ID, { "ngsild-tenant": "city", link: '<http://ctx>; rel="ctx"' });

        expect(calls[0]!.headers).toMatchObject({ "ngsild-tenant": "city", link: '<http://ctx>; rel="ctx"' });
        expect(calls[0]!.headers).not.toHaveProperty("host");
        expect(calls[0]!.headers).not.toHaveProperty("content-length");
    });

    it("finds the relay whatever the case of its id", async () => {
        expect((await notify(RELAY_ID.toUpperCase())).statusCode).toBe(204);
    });

    it("answers 502 when the endpoint answers with an error", async () => {
        answer = () => new Response("Internal error", { status: 500 });
        expect((await notify()).statusCode).toBe(502);
    });

    it("answers 502 when the endpoint cannot be reached", async () => {
        answer = () => {
            throw new TypeError("fetch failed");
        };
        expect((await notify()).statusCode).toBe(502);
    });

    const history = () => db.select().from(notifications);

    it("records a delivered notification", async () => {
        await notify();

        const [row] = await history();
        expect(row).toMatchObject({
            brokerId: "local",
            subscriptionId: "urn:sub:1",
            status: "delivered",
            responseStatus: 200,
            error: null,
            payload: NOTIFICATION,
            notifiedAt: new Date("2026-12-01T10:00:00.000Z"),
        });
        expect(row!.receivedAt).toBeInstanceOf(Date);
    });

    it("records a failed notification with the reason", async () => {
        answer = () => new Response("Internal error", { status: 500 });
        await notify();

        expect(await history()).toMatchObject([
            { status: "failed", responseStatus: 500, error: "the endpoint answered 500" },
        ]);
    });

    it("records a notification the endpoint never got", async () => {
        answer = () => {
            throw new TypeError("fetch failed");
        };
        await notify();

        const [row] = await history();
        expect(row).toMatchObject({ status: "failed", responseStatus: null });
        expect(row!.error).toContain("could not be reached");
    });

    it("keeps a body that is not JSON as text", async () => {
        await app.inject({
            method: "POST",
            url: `/api/notify/${RELAY_ID}`,
            headers: { "content-type": "text/plain" },
            payload: "not json",
        });

        expect(await history()).toMatchObject([{ payload: { body: "not json" }, notifiedAt: null }]);
    });

    it("records nothing for an address no subscription is relayed to", async () => {
        await notify("7d1e2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b");
        expect(await history()).toEqual([]);
    });

    it("answers 404 for an address no subscription is relayed to", async () => {
        const response = await notify("7d1e2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b");
        expect(response.statusCode).toBe(404);
        expect(calls).toEqual([]);
    });

    it("answers 400 for an address that is not a relay id", async () => {
        const response = await notify("latest");
        expect(response.statusCode).toBe(400);
        expect(calls).toEqual([]);
    });
});

describe("POST /api/notify/:relayId with an endpoint allow-list", () => {
    it("does not forward to an endpoint that is no longer allowed", async () => {
        const db = openDatabase();
        await saveRelay(db, {
            brokerId: "local",
            subscriptionId: "urn:sub:1",
            relayId: RELAY_ID,
            endpoint: { uri: "http://10.0.0.5/admin" },
        });
        const fetch = vi.fn<typeof globalThis.fetch>();
        const app = createApp({ db, allowedEndpointUrls: ["http://receiver:8099/"], fetch });

        const response = await app.inject({
            method: "POST",
            url: `/api/notify/${RELAY_ID}`,
            headers: { "content-type": "application/json" },
            payload: JSON.stringify(NOTIFICATION),
        });

        expect(response.statusCode).toBe(502);
        expect(fetch).not.toHaveBeenCalled();
        const [row] = await db.select().from(notifications);
        expect(row).toMatchObject({ status: "failed", responseStatus: null });
        expect(row!.error).toContain("no longer on the server's list");
        await app.close();
        db.$client.close();
    });
});
