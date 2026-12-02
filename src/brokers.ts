import { NGSI_LD_CORE_CONTEXT, type NgsiAdapters, type NgsiBroker, type NgsiBrokerInput } from "@vela-tools/ngsi";
import { createNgsiLdAdapter } from "@vela-tools/ngsi-client";
import type { AquilaConfig } from "./config";
import { createServerNotifications, serverBrokerUrl } from "./server";

export const BROKER_STORAGE_KEY = "aquila.brokers";

export const defaultBrokers = (config: AquilaConfig): NgsiBrokerInput[] => [
    {
        name: config.brokerName,
        url: config.brokerUrl,
        contextUrl: NGSI_LD_CORE_CONTEXT,
    },
];

const clientOptions = (url: string, context: string | undefined) => ({
    url,
    context,
    onInvalid: (item: { kind: string; reason: string; value: unknown }) =>
        console.warn(`Aquila skipped a ${item.kind} the broker sent: ${item.reason}`, item.value),
    onLiveError: (error: unknown) => console.warn("Aquila could not refresh live data", error),
});

export const createAdapters = (broker: NgsiBroker): NgsiAdapters =>
    createNgsiLdAdapter(clientOptions(broker.url, broker.contextUrl));

export const createServerAdapters = (broker: NgsiBroker): NgsiAdapters => {
    const direct = createNgsiLdAdapter({
        ...clientOptions(broker.url, broker.contextUrl),
        features: { subscriptions: false, notifications: false },
    });
    const relayed = createNgsiLdAdapter(clientOptions(serverBrokerUrl(broker.id), broker.contextUrl));
    return {
        ...direct,
        subscriptions: relayed.subscriptions,
        notifications: createServerNotifications(broker.id),
    };
};
