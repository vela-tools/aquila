import { useState, type ReactNode } from "react";
import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { theme } from "@vela-tools/ui";
import {
    BROKER_STORAGE_KEY,
    createAdapters as createBrokerAdapters,
    createServerAdapters,
    defaultBrokers,
} from "./brokers";
import type { AquilaConfig } from "./config";
import { NgsiBrokersProvider, type NgsiBroker, type NgsiBrokersProviderProps } from "@vela-tools/ngsi";
import { ServerBrokerSync } from "./ServerBrokerSync";
import { DeliveryChannelsContext, WEBHOOK_ONLY, type DeliveryChannels } from "./delivery";

export type AquilaProvidersProps = {
    config: AquilaConfig;
    channels?: DeliveryChannels;
    serverBrokers?: readonly NgsiBroker[] | null;
    createAdapters?: NgsiBrokersProviderProps["createAdapters"];
    queryClient?: QueryClient;
    children: ReactNode;
};

export function AquilaProviders({
    config,
    serverBrokers = null,
    channels = WEBHOOK_ONLY,
    createAdapters = serverBrokers ? createServerAdapters : createBrokerAdapters,
    queryClient,
    children,
}: AquilaProvidersProps) {
    const [client] = useState(() => queryClient ?? new QueryClient());
    return (
        <MantineProvider theme={theme}>
            <QueryClientProvider client={client}>
                <NgsiBrokersProvider
                    defaultBrokers={defaultBrokers(config)}
                    storageKey={BROKER_STORAGE_KEY}
                    createAdapters={createAdapters}
                >
                    {serverBrokers && <ServerBrokerSync serverBrokers={serverBrokers} />}
                    <DeliveryChannelsContext.Provider value={channels}>{children}</DeliveryChannelsContext.Provider>
                </NgsiBrokersProvider>
            </QueryClientProvider>
        </MantineProvider>
    );
}
