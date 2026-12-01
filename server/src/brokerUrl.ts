export type BrokerUrlMap = readonly (readonly [from: string, to: string])[];

export function parseBrokerUrlMap(value: string | undefined): BrokerUrlMap {
    return (value ?? "")
        .split(",")
        .map((pair) => pair.trim())
        .filter(Boolean)
        .map((pair) => {
            const [from, to, ...rest] = pair.split("=").map((part) => part.trim());
            if (!from || !to || rest.length > 0 || ![from, to].every((url) => /^https?:\/\/[^/]/.test(url))) {
                throw new Error(`AQUILA_BROKER_URL_MAP entries look like http://from/=http://to/, not ${pair}`);
            }
            return [from, to] as const;
        });
}

export function serverUrlOf(map: BrokerUrlMap, url: string) {
    for (const [from, to] of map) {
        if (url.startsWith(from)) return to + url.slice(from.length);
    }
    return url;
}
