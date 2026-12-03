import { describe, expect, it, vi } from "vitest";
import type { Alert } from "../src/alert.ts";
import { EmailError, sendEmail } from "../src/email/scaleway.ts";
import { buildHtml, buildSubject, buildText } from "../src/email/template.ts";

const alert: Alert = {
    name: "River <pH>",
    attribute: "pH",
    value: "9.4",
    comparator: ">",
    threshold: "8.5",
    entityId: "urn:ngsi-ld:WaterQualityObserved:river-1",
    entityType: "WaterQualityObserved",
    notifiedAt: new Date("2026-12-02T10:00:00.000Z"),
    subscriptionId: "urn:sub:1",
};

const config = { secretKey: "secret", projectId: "project", region: "fr-par", from: "alerts@example.com" };

describe("the alert email", () => {
    it("says what happened in the subject", () => {
        expect(buildSubject(alert)).toBe("[Aquila] River <pH>: pH is 9.4 (pH > 8.5)");
        expect(buildSubject({ ...alert, comparator: "==", threshold: "open", value: "open" })).toBe(
            "[Aquila] River <pH>: pH is open",
        );
    });

    it("gives the details in the text, in the time zone set", () => {
        const text = buildText(alert, "Europe/Ljubljana");
        expect(text).toContain("pH is 9.4 (pH > 8.5)");
        expect(text).toContain("urn:ngsi-ld:WaterQualityObserved:river-1");
        expect(text).toContain("11:00:00");
    });

    it("escapes the values in the HTML", () => {
        const html = buildHtml(alert, "UTC");
        expect(html).toContain("River &lt;pH&gt;");
        expect(html).not.toContain("River <pH>");
        expect(html).toContain("Condition: above");
    });
});

describe("sendEmail", () => {
    it("sends through Scaleway with the project's key", async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response("{}", { status: 200 }));

        const status = await sendEmail(config, fetch, { to: "ana@example.com", subject: "S", text: "T", html: "H" });

        expect(status).toBe(200);
        const [url, init] = fetch.mock.calls[0]!;
        expect(url).toBe("https://api.scaleway.com/transactional-email/v1alpha1/regions/fr-par/emails");
        expect(init?.headers).toMatchObject({ "X-Auth-Token": "secret" });
        expect(JSON.parse(String(init?.body))).toEqual({
            project_id: "project",
            from: { email: "alerts@example.com", name: "Aquila" },
            to: [{ email: "ana@example.com" }],
            subject: "S",
            text: "T",
            html: "H",
        });
    });

    it("fails with Scaleway's status when it refuses", async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response('{"message":"bad"}', { status: 400 }));
        const sending = sendEmail(config, fetch, { to: "ana@example.com", subject: "S", text: "T", html: "H" });
        await expect(sending).rejects.toThrow(EmailError);
        await expect(sending).rejects.toMatchObject({ status: 400 });
    });
});
