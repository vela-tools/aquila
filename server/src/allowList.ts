export const allows = (prefixes: readonly string[], url: string) =>
    prefixes.length === 0 || prefixes.some((prefix) => url.startsWith(prefix));

export const prefixList = (value: string | undefined) =>
    (value ?? "")
        .split(",")
        .map((prefix) => prefix.trim())
        .filter(Boolean);
