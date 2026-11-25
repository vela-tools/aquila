export type ServerConfig = {
    port: number;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
    return {
        port: port(env.PORT),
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
