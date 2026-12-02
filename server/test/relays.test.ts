import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase, type Db } from "../src/db.ts";
import { relayById, relayOf, relaysById, removeRelay, saveRelay, updateRelayDetails } from "../src/db/relays.ts";

const A = "0b6f3c1e-8f2a-4a8e-9d1c-2f0e5b7a9c3d";
const B = "7d1e2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b";

describe("relays", () => {
    let db: Db;

    beforeEach(() => {
        db = openDatabase();
    });

    afterEach(() => {
        db.$client.close();
    });

    it("keeps the endpoint a subscription is relayed to", async () => {
        await saveRelay(db, {
            brokerId: "local",
            subscriptionId: "urn:ngsi-ld:Subscription:1",
            relayId: A,
            endpoint: { uri: "http://receiver:8099/notify/alerts", accept: "application/json" },
        });

        const byKey = await relayOf(db, { brokerId: "local", subscriptionId: "urn:ngsi-ld:Subscription:1" });
        const byId = await relayById(db, A);

        expect(byKey).toEqual(byId);
        expect(byKey).toMatchObject({
            brokerId: "local",
            subscriptionId: "urn:ngsi-ld:Subscription:1",
            relayId: A,
            endpoint: { uri: "http://receiver:8099/notify/alerts", accept: "application/json" },
        });
        expect(byKey?.createdAt).toBeInstanceOf(Date);
    });

    it("tells subscriptions of different brokers apart", async () => {
        await saveRelay(db, { brokerId: "a", subscriptionId: "s", relayId: A, endpoint: { uri: "http://a.example" } });
        await saveRelay(db, { brokerId: "b", subscriptionId: "s", relayId: B, endpoint: { uri: "http://b.example" } });

        expect((await relayOf(db, { brokerId: "b", subscriptionId: "s" }))?.relayId).toBe(B);
    });

    it("changes the endpoint when the subscription is saved again", async () => {
        const key = { brokerId: "local", subscriptionId: "s" };
        await saveRelay(db, { ...key, relayId: A, endpoint: { uri: "http://old.example" } });
        await saveRelay(db, { ...key, relayId: A, endpoint: { uri: "http://new.example" } });

        expect((await relayOf(db, key))?.endpoint).toEqual({ uri: "http://new.example" });
    });

    it("finds several relays at once", async () => {
        await saveRelay(db, { brokerId: "local", subscriptionId: "1", relayId: A, endpoint: { uri: "http://a" } });
        await saveRelay(db, { brokerId: "local", subscriptionId: "2", relayId: B, endpoint: { uri: "http://b" } });

        const found = await relaysById(db, [A, B, "unknown"]);

        expect([...found.keys()].sort()).toEqual([A, B].sort());
        expect(await relaysById(db, [])).toEqual(new Map());
    });

    it("forgets a subscription that is removed", async () => {
        const key = { brokerId: "local", subscriptionId: "s" };
        await saveRelay(db, { ...key, relayId: A, endpoint: { uri: "http://a" } });

        await removeRelay(db, key);

        expect(await relayOf(db, key)).toBeNull();
        expect(await relayById(db, A)).toBeNull();
    });
    it("keeps what the subscription is called and watches", async () => {
        const key = { brokerId: "local", subscriptionId: "s" };
        await saveRelay(
            db,
            { ...key, relayId: A, endpoint: { uri: "mailto:ana@example.com" } },
            { name: "River pH", q: "pH>8.5", watchedAttributes: ["pH"] },
        );

        expect(await relayOf(db, key)).toMatchObject({ name: "River pH", q: "pH>8.5", watchedAttributes: ["pH"] });
    });

    it("changes only the details it is given", async () => {
        const key = { brokerId: "local", subscriptionId: "s" };
        await saveRelay(db, { ...key, relayId: A, endpoint: { uri: "http://a" } }, { name: "Old", q: "pH>8.5" });

        await updateRelayDetails(db, key, { name: "New" });

        expect(await relayOf(db, key)).toMatchObject({ name: "New", q: "pH>8.5" });
    });

    it("changes nothing for a subscription it does not relay", async () => {
        await updateRelayDetails(db, { brokerId: "local", subscriptionId: "unknown" }, { name: "New" });
        expect(await relayOf(db, { brokerId: "local", subscriptionId: "unknown" })).toBeNull();
    });
});
