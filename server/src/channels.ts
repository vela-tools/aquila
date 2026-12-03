export type Channel =
    { kind: "webhook"; url: string } | { kind: "email"; address: string } | { kind: "sms"; number: string };

const EMAIL_ADDRESS = /^[^\s@,;<>()"]+@[^\s@,;<>()"]+\.[^\s@,;<>()"]+$/;
const PHONE_NUMBER = /^\+[1-9][0-9]{6,14}$/;

const decode = (value: string) => {
    try {
        return decodeURIComponent(value);
    } catch {
        return null;
    }
};

export const isMessageUri = (uri: unknown) => typeof uri === "string" && /^(mailto|sms):/i.test(uri);

export function channelOf(uri: unknown): Channel | null {
    if (typeof uri !== "string") return null;
    if (/^https?:\/\//i.test(uri)) return { kind: "webhook", url: uri };

    const mail = /^mailto:([^?]+)/i.exec(uri);
    if (mail) {
        const address = decode(mail[1]!)?.trim();
        return address && EMAIL_ADDRESS.test(address) ? { kind: "email", address } : null;
    }

    const sms = /^sms:([^?]+)/i.exec(uri);
    if (sms) {
        const number = decode(sms[1]!)?.replace(/[\s().-]/g, "");
        return number && PHONE_NUMBER.test(number) ? { kind: "sms", number } : null;
    }
    return null;
}
