import { createContext, useContext } from "react";

export type DeliveryKind = "webhook" | "email" | "sms";

export type DeliveryChannels = Record<DeliveryKind, boolean>;

export const WEBHOOK_ONLY: DeliveryChannels = { webhook: true, email: false, sms: false };

export const DeliveryChannelsContext = createContext<DeliveryChannels>(WEBHOOK_ONLY);

export const useDeliveryChannels = () => useContext(DeliveryChannelsContext);

const decode = (value: string) => {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
};

export function parseDelivery(uri: string): { kind: DeliveryKind; address: string } {
    const mail = /^mailto:(.*)$/i.exec(uri);
    if (mail) return { kind: "email", address: decode(mail[1]!.split("?")[0]!) };
    const sms = /^sms:(.*)$/i.exec(uri);
    if (sms) return { kind: "sms", address: decode(sms[1]!.split("?")[0]!) };
    return { kind: "webhook", address: uri };
}

export function deliveryUri(kind: DeliveryKind, address: string): string {
    const value = address.trim();
    if (!value || kind === "webhook") return value;
    return kind === "email" ? `mailto:${value}` : `sms:${value.replace(/[\s().-]/g, "")}`;
}
