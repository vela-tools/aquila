import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { openDatabase } from "../src/db.ts";

describe("the frontend", () => {
    let dir: string;
    let db: PGlite;
    let app: ReturnType<typeof createApp>;

    beforeAll(async () => {
        dir = mkdtempSync(join(tmpdir(), "aquila-static-"));
        writeFileSync(join(dir, "index.html"), "<!doctype html><title>Aquila</title>");
        mkdirSync(join(dir, "assets"));
        writeFileSync(join(dir, "assets", "app.js"), "console.log('aquila');");
        db = await openDatabase();
        app = createApp({
            db,
            staticDir: dir,
            frontend: { brokerName: "Test broker", brokerUrl: "http://broker.test/ngsi-ld/v1" },
        });
    });

    afterAll(async () => {
        await app.close();
        await db.close();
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
        expect(response.statusCode).toBe(200);
        expect(response.headers["content-type"]).toContain("javascript");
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
});

describe("without a frontend", () => {
    it("answers 404 at /", async () => {
        const db = await openDatabase();
        const app = createApp({ db });

        const response = await app.inject({ method: "GET", url: "/" });
        const config = await app.inject({ method: "GET", url: "/config.json" });
        expect(config.statusCode).toBe(404);
        expect(response.statusCode).toBe(404);
        await app.close();
        await db.close();
    });
});
