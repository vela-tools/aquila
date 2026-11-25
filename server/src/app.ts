import Fastify from "fastify";

export type AppOptions = {
    logger?: boolean;
};

export function createApp({ logger = false }: AppOptions = {}) {
    const app = Fastify({ logger });

    app.get("/api/health", async () => ({ status: "ok" }));

    return app;
}
