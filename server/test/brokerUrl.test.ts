import { describe, expect, it } from "vitest";
import { parseBrokerUrlMap, serverUrlOf } from "../src/brokerUrl.ts";

describe("parseBrokerUrlMap", () => {
    it("reads from=to pairs", () => {
        expect(
            parseBrokerUrlMap(" http://localhost:9091/=http://scorpio:9090/ , https://a.example/=http://a:8080/ "),
        ).toEqual([
            ["http://localhost:9091/", "http://scorpio:9090/"],
            ["https://a.example/", "http://a:8080/"],
        ]);
    });

    it("is empty when unset", () => {
        expect(parseBrokerUrlMap(undefined)).toEqual([]);
        expect(parseBrokerUrlMap("")).toEqual([]);
    });

    it.each(["http://localhost:9091/", "http://a/=", "localhost:9091=scorpio:9090", "http://a/=http://b/=http://c/"])(
        "rejects %s",
        (value) => {
            expect(() => parseBrokerUrlMap(value)).toThrow("AQUILA_BROKER_URL_MAP");
        },
    );
});

describe("serverUrlOf", () => {
    const map = parseBrokerUrlMap("http://localhost:9091/=http://scorpio:9090/");

    it("replaces the start of a mapped URL", () => {
        expect(serverUrlOf(map, "http://localhost:9091/ngsi-ld/v1")).toBe("http://scorpio:9090/ngsi-ld/v1");
    });

    it("leaves other URLs alone", () => {
        expect(serverUrlOf(map, "https://broker.example.com/ngsi-ld/v1")).toBe("https://broker.example.com/ngsi-ld/v1");
        expect(serverUrlOf([], "http://localhost:9091/ngsi-ld/v1")).toBe("http://localhost:9091/ngsi-ld/v1");
    });
});
