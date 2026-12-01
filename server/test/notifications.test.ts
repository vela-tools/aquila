import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { openDatabase, type Db } from "../src/db.ts";
import { addNotification, purgeNotifications } from "../src/db/notifications.ts";

const at = (iso: string) => new Date(iso);

describe("GET /api/brokers/:brokerId/notifications", () => {
    let db: Db;
    let app: ReturnType<typeof createApp>;

    beforeEach(async () => {
        db = openDatabase();
        app = createApp({ db });
        await addNotification(db, {
            brokerId: "local",
            subscriptionId: "urn:sub:1",
            receivedAt: at("2026-12-01T10:00:00Z"),
            notifiedAt: at("2026-12-01T09:59:59Z"),
            status: "delivered",
            responseStatus: 200,
            payload: { type: "Notification", n: 1 },
        });
        await addNotification(db, {
            brokerId: "local",
            subscriptionId: "urn:sub:2",
            receivedAt: at("2026-12-01T11:00:00Z"),
            status: "failed",
            responseStatus: 500,
            error: "the endpoint answered 500",
            payload: { type: "Notification", n: 2 },
        });
        await addNotification(db, {
            brokerId: "other",
            subscriptionId: "urn:sub:1",
            receivedAt: at("2026-12-01T12:00:00Z"),
            status: "delivered",
            payload: null,
        });
    });

    afterEach(async () => {
        await app.close();
        db.$client.close();
    });

    const get = async (query = "") =>
        (await app.inject({ method: "GET", url: `/api/brokers/local/notifications${query}` })).json();

    it("lists the notifications of a broker, newest first", async () => {
        expect(await get()).toEqual([
            {
                id: expect.any(String),
                subscriptionId: "urn:sub:2",
                receivedAt: "2026-12-01T11:00:00.000Z",
                status: "failed",
                source: "aquila",
                responseStatus: 500,
                error: "the endpoint answered 500",
                payload: { type: "Notification", n: 2 },
            },
            {
                id: expect.any(String),
                subscriptionId: "urn:sub:1",
                receivedAt: "2026-12-01T10:00:00.000Z",
                notifiedAt: "2026-12-01T09:59:59.000Z",
                status: "delivered",
                source: "aquila",
                responseStatus: 200,
                payload: { type: "Notification", n: 1 },
            },
        ]);
    });

    it("lists those of one subscription", async () => {
        const list = await get("?subscriptionId=urn:sub:1");
        expect(list.map((item: { payload: { n: number } }) => item.payload.n)).toEqual([1]);
    });

    it("lists no more than the limit", async () => {
        expect(await get("?limit=1")).toHaveLength(1);
    });

    it.each(["?limit=0", "?limit=1001", "?limit=many"])("rejects %s", async (query) => {
        const response = await app.inject({ method: "GET", url: `/api/brokers/local/notifications${query}` });
        expect(response.statusCode).toBe(400);
    });
});

describe("purgeNotifications", () => {
    it("removes the notifications received before a date", async () => {
        const db = openDatabase();
        const old = { brokerId: "local", subscriptionId: "s", status: "delivered" as const, payload: null };
        await addNotification(db, { ...old, receivedAt: at("2026-10-01T00:00:00Z") });
        await addNotification(db, { ...old, receivedAt: at("2026-12-01T00:00:00Z") });

        expect(await purgeNotifications(db, at("2026-11-01T00:00:00Z"))).toBe(1);
        expect(await purgeNotifications(db, at("2026-11-01T00:00:00Z"))).toBe(0);
        db.$client.close();
    });
});
