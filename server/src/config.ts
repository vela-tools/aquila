import { resolve } from "node:path";

export type ServerConfig = {
    port: number;
    dataDir: string;
    staticDir?: string;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
    const staticDir = env.AQUILA_STATIC_DIR?.trim();
    return {
        port: port(env.PORT),
        dataDir: env.AQUILA_DATA_DIR?.trim() || "./data",
        staticDir: staticDir ? resolve(staticDir) : undefined,
    };
}
function port(value: string | undefined) {
    if (value === undefined || value.trim() === "") return 2370;
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
        throw new Error("PORT must be a port number between 1 and 65535");
    }
    return parsed;
}
