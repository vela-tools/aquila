import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import { publicBase, relayIdOf, relayUri } from "../src/relay.ts";

const ID = "0b6f3c1e-8f2a-4a8e-9d1c-2f0e5b7a9c3d";

describe("relayUri", () => {
    it("points at the notify route of the server", () => {
        expect(relayUri("http://aquila:2361", ID)).toBe(`http://aquila:2361/api/notify/${ID}`);
    });
});

describe("relayIdOf", () => {
    it("finds the relay id in a relay URI", () => {
        expect(relayIdOf(`http://aquila:2361/api/notify/${ID}`)).toBe(ID);
    });

    it("finds it whatever address Aquila had when the subscription was made", () => {
        expect(relayIdOf(`https://aquila.example.com/tools/api/notify/${ID.toUpperCase()}/`)).toBe(ID);
    });

    it.each([
        ["an endpoint of the user", "http://receiver:8099/notify/alerts"],
        ["a notify path without a relay id", "http://aquila:2361/api/notify/latest"],
        ["a relay id in the query only", `http://receiver:8099/hook?next=/api/notify/${ID}`],
        ["text that is not a URL", "not a url"],
        ["a value that is not text", 42],
    ])("answers null for %s", (_case, uri) => {
        expect(relayIdOf(uri)).toBeNull();
    });
});

describe("publicBase", () => {
    const baseOf = async (publicUrl: string | undefined, host: string) => {
        const app = Fastify();
        app.get("/", async (request) => ({ base: publicBase(request, publicUrl) }));
        const response = await app.inject({ method: "GET", url: "/", headers: { host } });
        await app.close();
        return response.json().base;
    };

    it("uses AQUILA_PUBLIC_URL when it is set", async () => {
        expect(await baseOf("http://aquila:2361", "localhost:2362")).toBe("http://aquila:2361");
    });

    it("uses the address of the request otherwise", async () => {
        expect(await baseOf(undefined, "aquila.example.com")).toBe("http://aquila.example.com");
    });
});
