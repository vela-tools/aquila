import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import { openDatabase, type Db } from "../src/db.ts";
import { relayOf, saveRelay } from "../src/db/relays.ts";
import { brokers } from "../src/db/schema.ts";

const BROKER = "http://scorpio:9090/ngsi-ld/v1";
const BASE = "/api/brokers/local/ngsi-ld/v1/subscriptions";
const USER_ENDPOINT = { uri: "http://receiver:8099/notify/alerts", accept: "application/json" };
const RELAY = /^http:\/\/aquila:2361\/api\/notify\/[0-9a-f-]{36}$/;

type Call = { url: string; method: string; headers: Record<string, string>; body: unknown };

const subscription = (endpoint: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
    type: "Subscription",
    entities: [{ type: "WaterQualityObserved" }],
    notification: { endpoint },
    ...extra,
});

describe("subscriptions through the server", () => {
    let db: Db;
    let calls: Call[];
    let answer: () => Response;
    let app: ReturnType<typeof createApp>;

    beforeEach(async () => {
        db = openDatabase();
        await db.insert(brokers).values({ id: "local", name: "Local Scorpio", url: BROKER });
        calls = [];
        answer = () => new Response(null, { status: 204 });
        const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
            calls.push({
                url: String(input),
                method: init?.method ?? "GET",
                headers: (init?.headers ?? {}) as Record<string, string>,
                body: init?.body ? JSON.parse(String(init.body)) : undefined,
            });
            return answer();
        });
        app = createApp({ db, publicUrl: "http://aquila:2361", fetch });
    });

    afterEach(async () => {
        await app.close();
        db.$client.close();
    });

    const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
        new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

    it("answers 404 for a broker the server does not know", async () => {
        const response = await app.inject({ method: "GET", url: "/api/brokers/unknown/ngsi-ld/v1/subscriptions" });
        expect(response.statusCode).toBe(404);
        expect(calls).toEqual([]);
    });

    describe("creating", () => {
        it("gives the broker Aquila's notify address and keeps the user's endpoint", async () => {
            answer = () =>
                new Response(null, { status: 201, headers: { location: "/ngsi-ld/v1/subscriptions/urn:sub:1" } });

            const response = await app.inject({ method: "POST", url: BASE, payload: subscription(USER_ENDPOINT) });

            expect(response.statusCode).toBe(201);
            expect(response.headers.location).toBe("/ngsi-ld/v1/subscriptions/urn:sub:1");
            expect(calls[0]).toMatchObject({ url: `${BROKER}/subscriptions`, method: "POST" });
            const sent = (calls[0]!.body as ReturnType<typeof subscription>).notification.endpoint;
            expect(sent.uri).toMatch(RELAY);
            expect(sent.accept).toBe("application/json");

            const relay = await relayOf(db, { brokerId: "local", subscriptionId: "urn:sub:1" });
            expect(relay?.endpoint).toEqual(USER_ENDPOINT);
            expect(sent.uri).toBe(`http://aquila:2361/api/notify/${relay?.relayId}`);
        });

        it("takes the id from the subscription when it has one", async () => {
            answer = () => new Response(null, { status: 201 });
            await app.inject({
                method: "POST",
                url: BASE,
                payload: subscription(USER_ENDPOINT, { id: "urn:sub:own" }),
            });
            expect(await relayOf(db, { brokerId: "local", subscriptionId: "urn:sub:own" })).not.toBeNull();
        });

        it("passes a subscription that is not notified over http(s) as it is", async () => {
            answer = () => new Response(null, { status: 201, headers: { location: "/subscriptions/urn:sub:mqtt" } });
            const mqtt = subscription({ uri: "mqtt://broker:1883/alerts" });

            await app.inject({ method: "POST", url: BASE, payload: mqtt });

            expect(calls[0]!.body).toEqual(mqtt);
            expect(await relayOf(db, { brokerId: "local", subscriptionId: "urn:sub:mqtt" })).toBeNull();
        });

        it("keeps nothing when the broker refuses the subscription", async () => {
            answer = () => json({ type: "BadRequestData", title: "Invalid" }, 400);

            const response = await app.inject({
                method: "POST",
                url: BASE,
                payload: subscription(USER_ENDPOINT, { id: "urn:sub:bad" }),
            });

            expect(response.statusCode).toBe(400);
            expect(response.json()).toEqual({ type: "BadRequestData", title: "Invalid" });
            expect(await relayOf(db, { brokerId: "local", subscriptionId: "urn:sub:bad" })).toBeNull();
        });

        it("reads NGSI-LD JSON-LD bodies and passes their headers", async () => {
            answer = () => new Response(null, { status: 201, headers: { location: "/subscriptions/urn:sub:ld" } });

            await app.inject({
                method: "POST",
                url: BASE,
                headers: { "content-type": "application/ld+json", link: '<http://ctx>; rel="ctx"' },
                payload: JSON.stringify(subscription(USER_ENDPOINT)),
            });

            expect(calls[0]!.headers).toMatchObject({
                "content-type": "application/ld+json",
                link: '<http://ctx>; rel="ctx"',
            });
        });

        it("keeps what the subscription is called and watches", async () => {
            answer = () => new Response(null, { status: 201 });
            await app.inject({
                method: "POST",
                url: BASE,
                payload: subscription(USER_ENDPOINT, {
                    id: "urn:sub:named",
                    subscriptionName: "River pH",
                    q: "pH>8.5",
                    watchedAttributes: ["pH"],
                }),
            });

            expect(await relayOf(db, { brokerId: "local", subscriptionId: "urn:sub:named" })).toMatchObject({
                name: "River pH",
                q: "pH>8.5",
                watchedAttributes: ["pH"],
            });
        });
    });

    describe("reading", () => {
        it("puts the user's endpoint back in a subscription", async () => {
            const relayId = "0b6f3c1e-8f2a-4a8e-9d1c-2f0e5b7a9c3d";
            await saveRelay(db, { brokerId: "local", subscriptionId: "urn:sub:1", relayId, endpoint: USER_ENDPOINT });
            answer = () =>
                json(
                    subscription(
                        { uri: `http://aquila:2361/api/notify/${relayId}`, accept: "application/json" },
                        {
                            id: "urn:sub:1",
                        },
                    ),
                );

            const response = await app.inject({ method: "GET", url: `${BASE}/urn:sub:1` });

            expect(calls[0]!.url).toBe(`${BROKER}/subscriptions/urn%3Asub%3A1`);
            expect(response.json().notification.endpoint).toEqual(USER_ENDPOINT);
        });

        it("puts the endpoints back in a list, and passes the paging", async () => {
            const relayId = "7d1e2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b";
            await saveRelay(db, { brokerId: "local", subscriptionId: "urn:sub:1", relayId, endpoint: USER_ENDPOINT });
            answer = () =>
                json(
                    [
                        subscription({ uri: `http://aquila:2361/api/notify/${relayId}` }, { id: "urn:sub:1" }),
                        subscription({ uri: "http://elsewhere.example/hook" }, { id: "urn:sub:2" }),
                    ],
                    200,
                    { "ngsild-results-count": "2" },
                );

            const response = await app.inject({ method: "GET", url: `${BASE}?limit=50&offset=0&count=true` });

            expect(calls[0]!.url).toBe(`${BROKER}/subscriptions?limit=50&offset=0&count=true`);
            expect(response.headers["ngsild-results-count"]).toBe("2");
            expect(response.json().map((item: ReturnType<typeof subscription>) => item.notification.endpoint)).toEqual([
                USER_ENDPOINT,
                { uri: "http://elsewhere.example/hook" },
            ]);
        });
    });

    describe("changing", () => {
        it("keeps the relay address when the endpoint changes", async () => {
            const relayId = "0b6f3c1e-8f2a-4a8e-9d1c-2f0e5b7a9c3d";
            await saveRelay(db, { brokerId: "local", subscriptionId: "urn:sub:1", relayId, endpoint: USER_ENDPOINT });

            await app.inject({
                method: "PATCH",
                url: `${BASE}/urn:sub:1`,
                payload: { notification: { endpoint: { uri: "http://receiver:8099/notify/other" } } },
            });

            expect(calls[0]).toMatchObject({
                method: "PATCH",
                body: { notification: { endpoint: { uri: `http://aquila:2361/api/notify/${relayId}` } } },
            });
            const relay = await relayOf(db, { brokerId: "local", subscriptionId: "urn:sub:1" });
            expect(relay).toMatchObject({ relayId, endpoint: { uri: "http://receiver:8099/notify/other" } });
        });

        it("passes a change that leaves the endpoint alone as it is", async () => {
            await app.inject({ method: "PATCH", url: `${BASE}/urn:sub:1`, payload: { isActive: false } });
            expect(calls[0]!.body).toEqual({ isActive: false });
        });

        it("keeps a new name or condition of a relayed subscription", async () => {
            const relayId = "0b6f3c1e-8f2a-4a8e-9d1c-2f0e5b7a9c3d";
            await saveRelay(
                db,
                { brokerId: "local", subscriptionId: "urn:sub:1", relayId, endpoint: USER_ENDPOINT },
                { name: "Old", q: "pH>8.5" },
            );

            await app.inject({
                method: "PATCH",
                url: `${BASE}/urn:sub:1`,
                payload: { subscriptionName: "New", q: "pH>9" },
            });

            expect(await relayOf(db, { brokerId: "local", subscriptionId: "urn:sub:1" })).toMatchObject({
                relayId,
                endpoint: USER_ENDPOINT,
                name: "New",
                q: "pH>9",
            });
        });
    });

    describe("deleting", () => {
        const relayId = "0b6f3c1e-8f2a-4a8e-9d1c-2f0e5b7a9c3d";

        beforeEach(async () => {
            await saveRelay(db, { brokerId: "local", subscriptionId: "urn:sub:1", relayId, endpoint: USER_ENDPOINT });
        });

        it("forgets the subscription once the broker deleted it", async () => {
            const response = await app.inject({ method: "DELETE", url: `${BASE}/urn:sub:1` });
            expect(response.statusCode).toBe(204);
            expect(await relayOf(db, { brokerId: "local", subscriptionId: "urn:sub:1" })).toBeNull();
        });

        it("takes a delete that has a JSON content type but no body", async () => {
            const response = await app.inject({
                method: "DELETE",
                url: `${BASE}/urn:sub:1`,
                headers: { "content-type": "application/json" },
            });
            expect(response.statusCode).toBe(204);
            expect(await relayOf(db, { brokerId: "local", subscriptionId: "urn:sub:1" })).toBeNull();
        });

        it("keeps it when the broker did not delete it", async () => {
            answer = () => json({ type: "InternalError" }, 500);
            await app.inject({ method: "DELETE", url: `${BASE}/urn:sub:1` });
            expect(await relayOf(db, { brokerId: "local", subscriptionId: "urn:sub:1" })).not.toBeNull();
        });
    });

    it("answers 400 for a body that is not JSON", async () => {
        const response = await app.inject({
            method: "POST",
            url: BASE,
            headers: { "content-type": "application/json" },
            payload: "{ not json",
        });
        expect(response.statusCode).toBe(400);
        expect(calls).toEqual([]);
    });

    it("answers 502 when the broker cannot be reached", async () => {
        answer = () => {
            throw new TypeError("fetch failed");
        };
        const response = await app.inject({ method: "GET", url: BASE });
        expect(response.statusCode).toBe(502);
        expect(response.json().message).toContain("Local Scorpio");
    });
});

describe("subscriptions with an allow-list", () => {
    it("refuses a broker that is no longer allowed", async () => {
        const db = openDatabase();
        await db.insert(brokers).values({ id: "local", name: "Local", url: BROKER });
        const fetch = vi.fn<typeof globalThis.fetch>();
        const app = createApp({ db, allowedBrokerUrls: ["https://broker.example.com/"], fetch });

        const response = await app.inject({ method: "GET", url: BASE });

        expect(response.statusCode).toBe(403);
        expect(fetch).not.toHaveBeenCalled();
        await app.close();
        db.$client.close();
    });
});

describe("subscriptions with an endpoint allow-list", () => {
    let db: Db;
    let fetch: ReturnType<typeof vi.fn<typeof globalThis.fetch>>;
    let app: ReturnType<typeof createApp>;

    beforeEach(async () => {
        db = openDatabase();
        await db.insert(brokers).values({ id: "local", name: "Local", url: BROKER });
        fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(null, { status: 201 }));
        app = createApp({ db, publicUrl: "http://aquila:2361", allowedEndpointUrls: ["http://receiver:8099/"], fetch });
    });

    afterEach(async () => {
        await app.close();
        db.$client.close();
    });

    it("relays an endpoint on the list", async () => {
        const response = await app.inject({
            method: "POST",
            url: BASE,
            payload: subscription(USER_ENDPOINT, { id: "urn:sub:ok" }),
        });
        expect(response.statusCode).toBe(201);
        expect(fetch).toHaveBeenCalledOnce();
    });

    it("refuses an endpoint that is not on the list, before it reaches the broker", async () => {
        const response = await app.inject({
            method: "POST",
            url: BASE,
            payload: subscription({ uri: "http://169.254.169.254/latest" }),
        });
        expect(response.statusCode).toBe(400);
        expect(response.json().message).toContain("not on the server's list of allowed notification endpoints");
        expect(fetch).not.toHaveBeenCalled();
    });

    it("refuses a change to such an endpoint too", async () => {
        const response = await app.inject({
            method: "PATCH",
            url: `${BASE}/urn:sub:1`,
            payload: { notification: { endpoint: { uri: "http://10.0.0.5/admin" } } },
        });
        expect(response.statusCode).toBe(400);
        expect(fetch).not.toHaveBeenCalled();
    });
});

describe("subscriptions of a broker the server reaches at another address", () => {
    it("calls the broker at the mapped address", async () => {
        const db = openDatabase();
        await db.insert(brokers).values({ id: "local", name: "Local", url: "http://localhost:9091/ngsi-ld/v1" });
        const fetch = vi.fn<typeof globalThis.fetch>(
            async () => new Response("[]", { status: 200, headers: { "content-type": "application/json" } }),
        );
        const app = createApp({
            db,
            brokerUrlMap: [["http://localhost:9091/", "http://scorpio:9090/"]],
            fetch,
        });

        await app.inject({ method: "GET", url: BASE });

        expect(String(fetch.mock.calls[0]![0])).toBe("http://scorpio:9090/ngsi-ld/v1/subscriptions");
        await app.close();
        db.$client.close();
    });
});

describe("subscriptions notified by email or SMS", () => {
    const EMAIL = { secretKey: "secret", projectId: "project", region: "fr-par", from: "alerts@example.com" };
    let db: Db;
    let fetch: ReturnType<typeof vi.fn<typeof globalThis.fetch>>;

    const setUp = async (email: typeof EMAIL | undefined) => {
        db = openDatabase();
        await db.insert(brokers).values({ id: "local", name: "Local", url: BROKER });
        fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(null, { status: 201 }));
        return { app: createApp({ db, publicUrl: "http://aquila:2361", email, fetch }) };
    };

    const create = (app: ReturnType<typeof createApp>, uri: string) =>
        app.inject({ method: "POST", url: BASE, payload: subscription({ uri }, { id: "urn:sub:mail" }) });

    afterEach(() => {
        db.$client.close();
    });

    it("relays a mailto: endpoint when email is configured", async () => {
        const { app } = await setUp(EMAIL);

        const response = await create(app, "mailto:ana@example.com");

        expect(response.statusCode).toBe(201);
        const sent = JSON.parse(String(fetch.mock.calls[0]![1]?.body));
        expect(sent.notification.endpoint.uri).toMatch(RELAY);
        expect((await relayOf(db, { brokerId: "local", subscriptionId: "urn:sub:mail" }))?.endpoint).toEqual({
            uri: "mailto:ana@example.com",
        });
        await app.close();
    });

    it.each([
        ["mailto:ana@example.com", "Email is not configured on this Aquila server."],
        ["sms:+38640123456", "SMS is not configured on this Aquila server."],
    ])("refuses %s when its channel is not configured", async (uri, message) => {
        const { app } = await setUp(undefined);

        const response = await create(app, uri);

        expect(response.statusCode).toBe(400);
        expect(response.json().message).toBe(message);
        expect(fetch).not.toHaveBeenCalled();
        await app.close();
    });

    it("relays an sms: endpoint when SMS is configured", async () => {
        db = openDatabase();
        await db.insert(brokers).values({ id: "local", name: "Local", url: BROKER });
        fetch = vi.fn<typeof globalThis.fetch>(async () => new Response(null, { status: 201 }));
        const app = createApp({ db, publicUrl: "http://aquila:2361", sms: { apiKey: "key" }, fetch });

        const response = await create(app, "sms:+38640123456");

        expect(response.statusCode).toBe(201);
        const sent = JSON.parse(String(fetch.mock.calls[0]![1]?.body));
        expect(sent.notification.endpoint.uri).toMatch(RELAY);
        await app.close();
    });

    it("refuses an address that is not valid", async () => {
        const { app } = await setUp(EMAIL);

        const response = await create(app, "mailto:not-an-address");

        expect(response.statusCode).toBe(400);
        expect(response.json().message).toContain("is not a valid email address");
        expect(fetch).not.toHaveBeenCalled();
        await app.close();
    });
});
