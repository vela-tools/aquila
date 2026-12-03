import { describe, expect, it } from "vitest";
import { channelOf, isMessageUri } from "../src/channels.ts";

describe("channelOf", () => {
    it.each([
        ["http://receiver:8099/notify", { kind: "webhook", url: "http://receiver:8099/notify" }],
        ["HTTPS://hooks.example.com/a", { kind: "webhook", url: "HTTPS://hooks.example.com/a" }],
        ["mailto:ana@example.com", { kind: "email", address: "ana@example.com" }],
        ["MAILTO:ana%2Balerts@example.com?subject=x", { kind: "email", address: "ana+alerts@example.com" }],
        ["sms:+38640123456", { kind: "sms", number: "+38640123456" }],
        ["sms:+386 40 123-456", { kind: "sms", number: "+38640123456" }],
    ])("reads %s", (uri, channel) => {
        expect(channelOf(uri)).toEqual(channel);
    });

    it.each([
        "mailto:not-an-address",
        "mailto:",
        "sms:040123456",
        "sms:+0123456789",
        "mqtt://broker:1883/alerts",
        "ftp://example.com",
        42,
    ])("answers null for %s", (uri) => {
        expect(channelOf(uri)).toBeNull();
    });
});

describe("isMessageUri", () => {
    it("tells email and SMS URIs, valid or not, from the rest", () => {
        expect(isMessageUri("mailto:not-an-address")).toBe(true);
        expect(isMessageUri("sms:+38640123456")).toBe(true);
        expect(isMessageUri("http://receiver:8099/notify")).toBe(false);
        expect(isMessageUri(undefined)).toBe(false);
    });
});
