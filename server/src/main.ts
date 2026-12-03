import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { openDatabase } from "./db.ts";
import { purgeNotifications } from "./db/notifications.ts";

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
    email: config.email,
    sms: config.sms,
    timeZone: config.timeZone,
    logger: true,
});

const purge = async () => {
    if (config.retentionDays === 0) return;
    try {
        const removed = await purgeNotifications(db, new Date(Date.now() - config.retentionDays * 86_400_000));
        if (removed > 0) app.log.info(`removed ${removed} notification(s) older than ${config.retentionDays} days`);
    } catch (error) {
        app.log.error(error, "could not remove the old notifications");
    }
};
const purgeTimer = setInterval(() => void purge(), 3_600_000);
app.addHook("onClose", async () => {
    clearInterval(purgeTimer);
    db.$client.close();
});

await app.listen({ port: config.port, host: "0.0.0.0" });
app.log.info(`data kept in ${config.dataDir}`);
app.log.info(config.email ? `email notifications sent from ${config.email.from}` : "email notifications are off");
app.log.info(config.sms ? "SMS notifications are on" : "SMS notifications are off");
await purge();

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
