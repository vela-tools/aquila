import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { openDatabase } from "../src/db.ts";

describe("GET /api/health", () => {
    it("answers ok when the database answers", async () => {
        const db = openDatabase();
        const app = createApp({ db });

        const response = await app.inject({ method: "GET", url: "/api/health" });

        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual({ status: "ok" });
        await app.close();
        db.$client.close();
    });

    it("answers 503 when the database is gone", async () => {
        const db = openDatabase();
        const app = createApp({ db });
        db.$client.close();

        const response = await app.inject({ method: "GET", url: "/api/health" });

        expect(response.statusCode).toBe(503);
        expect(response.json()).toEqual({ status: "unavailable" });
        await app.close();
    });
});
