import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";

describe("GET /api/health", () => {
    it("answers ok", async () => {
        const app = createApp();
        const response = await app.inject({ method: "GET", url: "/api/health" });

        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual({ status: "ok" });
        await app.close();
    });
});
