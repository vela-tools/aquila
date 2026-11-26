import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { openDatabase } from "../src/db.ts";
import { SECURITY_HEADERS } from "../src/security.ts";
import { gunzipSync } from "node:zlib";

describe("the frontend", () => {
    let dir: string;
    let db: DatabaseSync;
    let app: ReturnType<typeof createApp>;

    beforeAll(async () => {
        dir = mkdtempSync(join(tmpdir(), "aquila-static-"));
        writeFileSync(join(dir, "index.html"), "<!doctype html><title>Aquila</title>");
        mkdirSync(join(dir, "assets"));
        mkdirSync(join(dir, "licenses"));
        writeFileSync(join(dir, "licenses", "LICENSE.md"), "# EUPL-1.2");
        writeFileSync(join(dir, "assets", "app.js"), "console.log('aquila');");
        db = openDatabase();
        app = createApp({
            db,
            staticDir: dir,
            frontend: { brokerName: "Test broker", brokerUrl: "http://broker.test/ngsi-ld/v1" },
        });
    });

    afterAll(async () => {
        await app.close();
        db.close();
        rmSync(dir, { recursive: true, force: true });
    });

    it("serves index.html at /", async () => {
        const response = await app.inject({ method: "GET", url: "/" });
        expect(response.statusCode).toBe(200);
        expect(response.headers["content-type"]).toContain("text/html");
        expect(response.body).toContain("<title>Aquila</title>");
    });

    it("serves the built files", async () => {
        const response = await app.inject({ method: "GET", url: "/assets/app.js" });
        writeFileSync(join(dir, "assets", "big.js"), "console.log('aquila');\n".repeat(200));
        expect(response.statusCode).toBe(200);
        expect(response.headers["content-type"]).toContain("javascript");
    });
    it("compresses the files when the browser accepts it", async () => {
        const response = await app.inject({
            method: "GET",
            url: "/assets/big.js",
            headers: { "accept-encoding": "gzip" },
        });
        expect(response.statusCode).toBe(200);
        expect(response.headers["content-encoding"]).toBe("gzip");
        expect(gunzipSync(response.rawPayload).toString()).toBe("console.log('aquila');\n".repeat(200));
    });

    it("sends the files as they are when the browser does not accept compression", async () => {
        const response = await app.inject({ method: "GET", url: "/assets/big.js" });
        expect(response.headers["content-encoding"]).toBeUndefined();
        expect(response.body).toBe("console.log('aquila');\n".repeat(200));
    });

    it("keeps the cache and security headers on compressed files", async () => {
        const response = await app.inject({
            method: "GET",
            url: "/assets/big.js",
            headers: { "accept-encoding": "gzip" },
        });
        expect(response.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
        expect(response.headers["content-security-policy"]).toBe(SECURITY_HEADERS["content-security-policy"]);
    });

    it("serves index.html for the app's routes", async () => {
        const response = await app.inject({
            method: "GET",
            url: "/subscriptions/urn:ngsi-ld:Subscription:1?tab=history",
        });
        expect(response.statusCode).toBe(200);
        expect(response.body).toContain("<title>Aquila</title>");
    });

    it("answers 404 for a missing asset", async () => {
        const response = await app.inject({ method: "GET", url: "/assets/missing.js" });
        expect(response.statusCode).toBe(404);
    });

    it("keeps /api for the server", async () => {
        const health = await app.inject({ method: "GET", url: "/api/health" });
        expect(health.json()).toEqual({ status: "ok" });

        const unknown = await app.inject({ method: "GET", url: "/api/unknown" });
        expect(unknown.statusCode).toBe(404);
        expect(unknown.headers["content-type"]).toContain("application/json");
    });

    it("serves /config.json from the configuration, never cached", async () => {
        const response = await app.inject({ method: "GET", url: "/config.json" });
        expect(response.statusCode).toBe(200);
        expect(response.headers["content-type"]).toContain("application/json");
        expect(response.headers["cache-control"]).toBe("no-store");
        expect(response.json()).toEqual({ brokerName: "Test broker", brokerUrl: "http://broker.test/ngsi-ld/v1" });
    });

    it.each([
        "/",
        "/assets/app.js",
        "/config.json",
        "/subscriptions/1",
        "/assets/missing.js",
        "/api/health",
        "/api/unknown",
    ])("sends the security headers with %s", async (url) => {
        const response = await app.inject({ method: "GET", url });
        for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
            expect(response.headers[name]).toBe(value);
        }
    });

    it("sends the same policy nginx sent", async () => {
        const response = await app.inject({ method: "GET", url: "/" });
        expect(response.headers["content-security-policy"]).toBe(
            "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self' http: https:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
        );
    });

    it.each([
        ["/", "no-cache"],
        ["/subscriptions/1", "no-cache"],
        ["/assets/app.js", "public, max-age=31536000, immutable"],
        ["/assets/missing.js", "no-cache"],
        ["/licenses/LICENSE.md", "no-cache"],
        ["/config.json", "no-store"],
    ])("caches %s with %s", async (url, expected) => {
        const response = await app.inject({ method: "GET", url });
        expect(response.headers["cache-control"]).toBe(expected);
    });

    it("leaves caching of the API to its routes", async () => {
        const response = await app.inject({ method: "GET", url: "/api/health" });
        expect(response.headers["cache-control"]).toBeUndefined();
    });

    it("serves the licences as text", async () => {
        const response = await app.inject({ method: "GET", url: "/licenses/LICENSE.md" });
        expect(response.statusCode).toBe(200);
        expect(response.headers["content-type"]).toBe("text/plain; charset=utf-8");
        expect(response.body).toBe("# EUPL-1.2");
    });
});

describe("without a frontend", () => {
    it("answers 404 at /", async () => {
        const db = openDatabase();
        const app = createApp({ db });

        const response = await app.inject({ method: "GET", url: "/" });
        const config = await app.inject({ method: "GET", url: "/config.json" });
        expect(config.statusCode).toBe(404);
        expect(response.statusCode).toBe(404);
        await app.close();
        db.close();
    });
});
