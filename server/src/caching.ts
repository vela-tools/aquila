import type { FastifyInstance } from "fastify";

const FOREVER = "public, max-age=31536000, immutable";

export function cacheControl(path: string, status: number): string | undefined {
    if (path.startsWith("/api/") || path === "/config.json") return undefined;
    if (path.startsWith("/assets/") && (status === 200 || status === 304)) return FOREVER;
    return "no-cache";
}

export function addFrontendCaching(app: FastifyInstance) {
    app.addHook("onSend", async (request, reply, payload) => {
        const path = request.url.split("?")[0] ?? "/";
        const value = cacheControl(path, reply.statusCode);
        if (value) reply.header("cache-control", value);
        if (path.startsWith("/licenses/") && reply.statusCode === 200) reply.type("text/plain; charset=utf-8");
        return payload;
    });
}
