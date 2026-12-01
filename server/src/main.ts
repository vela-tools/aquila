import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { openDatabase } from "./db.ts";

const config = loadConfig();
const db = openDatabase(config.dataDir);
const app = createApp({
    db,
    staticDir: config.staticDir,
    frontend: config.frontend,
    allowedBrokerUrls: config.allowedBrokerUrls,
    allowedEndpointUrls: config.allowedEndpointUrls,
    brokerUrlMap: config.brokerUrlMap,
    publicUrl: config.publicUrl,
    logger: true,
});
app.addHook("onClose", async () => db.$client.close());

await app.listen({ port: config.port, host: "0.0.0.0" });
app.log.info(`data kept in ${config.dataDir}`);

if (config.allowedBrokerUrls.length === 0) {
    app.log.warn("AQUILA_ALLOWED_BROKER_URLS is not set, so the server accepts brokers at any http(s) URL");
}
if (config.allowedEndpointUrls.length === 0) {
    app.log.warn("AQUILA_ALLOWED_ENDPOINT_URLS is not set, so the server forwards notifications to any http(s) URL");
}

const stop = async () => {
    await app.close();
    process.exit(0);
};
process.once("SIGTERM", () => void stop());
process.once("SIGINT", () => void stop());
