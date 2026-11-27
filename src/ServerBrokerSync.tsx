import { useEffect, useRef } from "react";
import { useNgsiBrokers, type NgsiBroker } from "@vela-tools/ngsi";
import { removeServerBroker, saveServerBroker } from "./server";

const same = (a: NgsiBroker, b: NgsiBroker) =>
    a.name === b.name && a.url === b.url && (a.contextUrl ?? "") === (b.contextUrl ?? "");

const warn = (error: unknown) => console.warn("Aquila could not update the brokers on its server", error);

export function ServerBrokerSync({ serverBrokers }: { serverBrokers: readonly NgsiBroker[] }) {
    const { brokers, commands } = useNgsiBrokers();
    const onServer = useRef(new Map(serverBrokers.map((broker) => [broker.id, broker])));
    const previous = useRef<readonly NgsiBroker[] | null>(null);
    const imported = useRef(false);

    useEffect(() => {
        if (imported.current) return;
        imported.current = true;
        for (const broker of serverBrokers) {
            if (!brokers.some((local) => local.id === broker.id)) commands.save(broker);
        }
    }, [serverBrokers, brokers, commands]);

    useEffect(() => {
        const before = previous.current;
        previous.current = brokers;
        for (const broker of brokers) {
            const saved = onServer.current.get(broker.id);
            if (saved && same(saved, broker)) continue;
            onServer.current.set(broker.id, broker);
            saveServerBroker(broker).catch(warn);
        }
        for (const old of before ?? []) {
            if (brokers.some((broker) => broker.id === old.id)) continue;
            onServer.current.delete(old.id);
            removeServerBroker(old.id).catch(warn);
        }
    }, [brokers]);

    return null;
}
