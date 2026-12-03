import { describe, expect, it, vi } from "vitest";
import { SmsError, sendSms, smsText } from "../src/sms/gatewayapi.ts";

describe("sendSms", () => {
    it("sends through GatewayAPI in the EU, to the number without the plus", async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response('{"msg_id":"1"}', { status: 200 }));

        const status = await sendSms({ apiKey: "key" }, fetch, { to: "+38640123456", text: "Hello" });

        expect(status).toBe(200);
        const [url, init] = fetch.mock.calls[0]!;
        expect(url).toBe("https://messaging.gatewayapi.eu/mobile/single");
        expect(init?.headers).toMatchObject({ Authorization: "Token key" });
        expect(JSON.parse(String(init?.body))).toEqual({ sender: "Aquila", message: "Hello", recipient: 38640123456 });
    });

    it("fails with GatewayAPI's status when it refuses", async () => {
        const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response('{"message":"no"}', { status: 422 }));
        const sending = sendSms({ apiKey: "key" }, fetch, { to: "+38640123456", text: "Hello" });
        await expect(sending).rejects.toThrow(SmsError);
        await expect(sending).rejects.toMatchObject({ status: 422 });
    });
});

describe("smsText", () => {
    it("says what AquilaNotification said", () => {
        expect(smsText({ name: "River pH", attribute: "pH", value: "9.4" })).toBe(
            "Notification alert for River pH! pH is 9.4",
        );
    });
});
