export type SmsConfig = { apiKey: string };

export class SmsError extends Error {
    readonly status: number | null;

    constructor(message: string, status: number | null) {
        super(message);
        this.status = status;
    }
}

export async function sendSms(
    config: SmsConfig,
    fetch: typeof globalThis.fetch,
    message: { to: string; text: string },
) {
    const response = await fetch("https://messaging.gatewayapi.eu/mobile/single", {
        method: "POST",
        headers: {
            Authorization: `Token ${config.apiKey}`,
            "Content-Type": "application/json",
            Accept: "application/json",
        },
        body: JSON.stringify({
            sender: "Aquila",
            message: message.text,
            recipient: Number(message.to.replace(/^\+/, "")),
        }),
        signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
        const detail = (await response.text()).slice(0, 300);
        throw new SmsError(`GatewayAPI answered ${response.status}: ${detail}`, response.status);
    }
    await response.body?.cancel();
    return response.status;
}

export const smsText = (alert: { name: string; attribute: string; value: string }) =>
    `Notification alert for ${alert.name}! ${alert.attribute} is ${alert.value}`;
