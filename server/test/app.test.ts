import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { openDatabase } from "../src/db.ts";

describe("GET /api/health", () => {
    it("answers ok when the database answers", async () => {
        const db = await openDatabase();
        const app = createApp({ db });

        const response = await app.inject({ method: "GET", url: "/api/health" });

        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual({ status: "ok" });
        await app.close();
        await db.close();
    });

    it("answers 503 when the database is gone", async () => {
        const db = await openDatabase();
        const app = createApp({ db });
        await db.close();

        const response = await app.inject({ method: "GET", url: "/api/health" });

        expect(response.statusCode).toBe(503);
        expect(response.json()).toEqual({ status: "unavailable" });
        await app.close();
    });
});
