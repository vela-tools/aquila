import { describe, expect, it } from "vitest";
import { allows, prefixList } from "../src/allowList.ts";

describe("allows", () => {
    it("allows every URL when the list is empty", () => {
        expect(allows([], "http://anything.example/")).toBe(true);
    });

    it("allows only URLs that start with a listed prefix", () => {
        const list = ["https://hooks.example.com/", "http://receiver:8099/"];
        expect(allows(list, "https://hooks.example.com/alerts")).toBe(true);
        expect(allows(list, "http://receiver:8099/notify/a")).toBe(true);
        expect(allows(list, "http://169.254.169.254/latest")).toBe(false);
        expect(allows(list, "https://hooks.example.com.evil.example/")).toBe(false);
    });
});

describe("prefixList", () => {
    it("reads a comma-separated list, without blanks", () => {
        expect(prefixList(" https://a.example/ , http://b.example/,,")).toEqual([
            "https://a.example/",
            "http://b.example/",
        ]);
        expect(prefixList(undefined)).toEqual([]);
    });
});
