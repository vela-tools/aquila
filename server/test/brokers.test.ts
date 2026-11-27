import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { openDatabase, type Db } from "../src/db.ts";

describe("/api/brokers", () => {
    let db: Db;
    let app: ReturnType<typeof createApp>;

    beforeEach(() => {
        db = openDatabase();
        app = createApp({ db });
    });

    afterEach(async () => {
        await app.close();
        db.$client.close();
    });

    const put = (id: string, payload: Record<string, unknown>) =>
        app.inject({ method: "PUT", url: `/api/brokers/${id}`, payload });
    const list = async () => (await app.inject({ method: "GET", url: "/api/brokers" })).json();

    it("starts with no brokers", async () => {
        expect(await list()).toEqual([]);
    });

    it("saves a broker under the id the browser gave it", async () => {
        const response = await put("broker-1", {
            name: " Local Scorpio ",
            url: "http://localhost:9090/ngsi-ld/v1",
            contextUrl: "https://uri.etsi.org/ngsi-ld/v1/ngsi-ld-core-context-v1.9.jsonld",
        });

        expect(response.statusCode).toBe(204);
        expect(await list()).toEqual([
            {
                id: "broker-1",
                name: "Local Scorpio",
                url: "http://localhost:9090/ngsi-ld/v1",
                contextUrl: "https://uri.etsi.org/ngsi-ld/v1/ngsi-ld-core-context-v1.9.jsonld",
            },
        ]);
    });

    it("changes a broker that is saved again", async () => {
        await put("broker-1", {
            name: "Old",
            url: "http://old.example/ngsi-ld/v1",
            contextUrl: "http://c.example/c.jsonld",
        });
        await put("broker-1", { name: "New", url: "http://new.example/ngsi-ld/v1" });

        expect(await list()).toEqual([{ id: "broker-1", name: "New", url: "http://new.example/ngsi-ld/v1" }]);
    });

    it("lists the brokers by name", async () => {
        await put("b", { name: "Zeta", url: "http://z.example/ngsi-ld/v1" });
        await put("a", { name: "Alpha", url: "http://a.example/ngsi-ld/v1" });

        expect((await list()).map((broker: { name: string }) => broker.name)).toEqual(["Alpha", "Zeta"]);
    });

    it("removes a broker, and answers 204 when it is already gone", async () => {
        await put("broker-1", { name: "Local", url: "http://localhost:9090/ngsi-ld/v1" });

        const first = await app.inject({ method: "DELETE", url: "/api/brokers/broker-1" });
        const again = await app.inject({ method: "DELETE", url: "/api/brokers/broker-1" });

        expect(first.statusCode).toBe(204);
        expect(again.statusCode).toBe(204);
        expect(await list()).toEqual([]);
    });

    it.each([
        ["no name", { url: "http://localhost:9090/ngsi-ld/v1" }],
        ["an empty name", { name: "", url: "http://localhost:9090/ngsi-ld/v1" }],
        ["a URL that is not http(s)", { name: "Local", url: "file:///etc/passwd" }],
    ])("rejects a broker with %s", async (_case, payload) => {
        const response = await put("broker-1", payload);
        expect(response.statusCode).toBe(400);
        expect(await list()).toEqual([]);
    });

    it("ignores fields it does not know", async () => {
        const response = await put("broker-1", { name: "Local", url: "http://localhost:9090/ngsi-ld/v1", tenant: "x" });

        expect(response.statusCode).toBe(204);
        expect(await list()).toEqual([{ id: "broker-1", name: "Local", url: "http://localhost:9090/ngsi-ld/v1" }]);
    });

    it("rejects an id that is not a simple name", async () => {
        const response = await put("a%20b", { name: "Local", url: "http://localhost:9090/ngsi-ld/v1" });
        expect(response.statusCode).toBe(400);
    });
});

describe("/api/brokers with an allow-list", () => {
    it("accepts only brokers on the list", async () => {
        const db = openDatabase();
        const app = createApp({ db, allowedBrokerUrls: ["https://broker.example.com/"] });

        const allowed = await app.inject({
            method: "PUT",
            url: "/api/brokers/ok",
            payload: { name: "Allowed", url: "https://broker.example.com/ngsi-ld/v1" },
        });
        const refused = await app.inject({
            method: "PUT",
            url: "/api/brokers/no",
            payload: { name: "Internal", url: "http://169.254.169.254/latest" },
        });

        expect(allowed.statusCode).toBe(204);
        expect(refused.statusCode).toBe(400);
        expect(refused.json().message).toContain("not on the server's list of allowed brokers");
        await app.close();
        db.$client.close();
    });
});
