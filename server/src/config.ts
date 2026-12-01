import { resolve } from "node:path";
import { prefixList } from "./allowList.ts";

export type FrontendConfig = {
    brokerName: string;
    brokerUrl: string;
};

export type ServerConfig = {
    port: number;
    dataDir: string;
    staticDir?: string;
    frontend: FrontendConfig;
    allowedBrokerUrls: string[];
    allowedEndpointUrls: string[];
    publicUrl?: string;
};
export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
    const staticDir = env.AQUILA_STATIC_DIR?.trim();
    return {
        port: port(env.PORT),
        dataDir: env.AQUILA_DATA_DIR?.trim() || "./data",
        staticDir: staticDir ? resolve(staticDir) : undefined,
        frontend: {
            brokerName: env.AQUILA_BROKER_NAME?.trim() ?? "",
            brokerUrl: env.AQUILA_BROKER_URL?.trim() ?? "",
        },
        allowedBrokerUrls: prefixList(env.AQUILA_ALLOWED_BROKER_URLS),
        allowedEndpointUrls: prefixList(env.AQUILA_ALLOWED_ENDPOINT_URLS),
        publicUrl: publicUrl(env.AQUILA_PUBLIC_URL),
    };
}

function publicUrl(value: string | undefined) {
    const url = value?.trim().replace(/\/+$/, "");
    if (!url) return undefined;
    if (!/^https?:\/\/[^/]/.test(url)) throw new Error("AQUILA_PUBLIC_URL must be an http or https URL");
    return url;
}

function port(value: string | undefined) {
    if (value === undefined || value.trim() === "") return 2370;
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
        throw new Error("PORT must be a port number between 1 and 65535");
    }
    return parsed;
}
