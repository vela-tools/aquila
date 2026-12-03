import { describe, expect, it } from "vitest";
import { alertOf } from "../src/alert.ts";
import type { Relay } from "../src/db/relays.ts";

const relay = (details: Partial<Relay> = {}): Relay => ({
    brokerId: "local",
    subscriptionId: "urn:sub:1",
    relayId: "0b6f3c1e-8f2a-4a8e-9d1c-2f0e5b7a9c3d",
    endpoint: { uri: "mailto:ana@example.com" },
    name: "River pH",
    q: "pH>8.5",
    watchedAttributes: ["pH"],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...details,
});

const notification = (entity: Record<string, unknown>) => ({
    subscriptionId: "urn:sub:1",
    notifiedAt: "2026-12-02T10:00:00.000Z",
    data: [{ id: "urn:ngsi-ld:WaterQualityObserved:river-1", type: "WaterQualityObserved", ...entity }],
});

describe("alertOf", () => {
    it("reads the value against the subscription's condition", () => {
        expect(alertOf(relay(), notification({ pH: 9.4 }))).toEqual({
            name: "River pH",
            attribute: "pH",
            value: "9.4",
            comparator: ">",
            threshold: "8.5",
            entityId: "urn:ngsi-ld:WaterQualityObserved:river-1",
            entityType: "WaterQualityObserved",
            notifiedAt: new Date("2026-12-02T10:00:00.000Z"),
            subscriptionId: "urn:sub:1",
        });
    });

    it("reads a normalized property", () => {
        expect(alertOf(relay(), notification({ pH: { type: "Property", value: 9.4 } })).value).toBe("9.4");
    });

    it("reads an equality on text", () => {
        const alert = alertOf(relay({ q: 'status=="open"' }), notification({ status: "open" }));
        expect(alert).toMatchObject({ attribute: "status", comparator: "==", threshold: "open", value: "open" });
    });

    it("keeps a condition with several parts as the limit, and uses the watched attribute", () => {
        const alert = alertOf(relay({ q: "pH<6.5|pH>8.5" }), notification({ pH: 9.4 }));
        expect(alert).toMatchObject({ attribute: "pH", comparator: "", threshold: "pH<6.5|pH>8.5", value: "9.4" });
    });

    it("falls back to the subscription id and the first attribute", () => {
        const alert = alertOf(relay({ name: null, q: null, watchedAttributes: null }), notification({ no2: 46 }));
        expect(alert).toMatchObject({ name: "urn:sub:1", attribute: "no2", value: "46", threshold: "-" });
    });

    it("copes with a notification that has no entity", () => {
        expect(alertOf(relay(), { body: "not json" })).toMatchObject({
            value: "-",
            entityId: "-",
            notifiedAt: null,
        });
    });
});
