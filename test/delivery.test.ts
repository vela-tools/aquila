import { describe, expect, it } from "vitest";
import { deliveryUri, parseDelivery } from "../src/delivery";

describe("parseDelivery", () => {
    it.each([
        ["https://example.org/notify", { kind: "webhook", address: "https://example.org/notify" }],
        ["mailto:ana@example.com", { kind: "email", address: "ana@example.com" }],
        ["MAILTO:ana%2Balerts@example.com?subject=x", { kind: "email", address: "ana+alerts@example.com" }],
        ["sms:+38640123456", { kind: "sms", address: "+38640123456" }],
        ["", { kind: "webhook", address: "" }],
    ])("reads %s", (uri, delivery) => {
        expect(parseDelivery(uri)).toEqual(delivery);
    });
});

describe("deliveryUri", () => {
    it.each([
        ["webhook", " https://example.org/notify ", "https://example.org/notify"],
        ["email", "ana@example.com", "mailto:ana@example.com"],
        ["sms", "+386 40 123-456", "sms:+38640123456"],
        ["email", "  ", ""],
    ] as const)("writes a %s address", (kind, address, uri) => {
        expect(deliveryUri(kind, address)).toBe(uri);
    });

    it("reads back what it writes", () => {
        expect(parseDelivery(deliveryUri("email", "ana@example.com"))).toEqual({
            kind: "email",
            address: "ana@example.com",
        });
    });
});
