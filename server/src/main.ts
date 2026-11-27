import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { openDatabase } from "./db.ts";

const config = loadConfig();
const db = openDatabase(config.dataDir);
const app = createApp({ db, staticDir: config.staticDir, frontend: config.frontend, logger: true });
app.addHook("onClose", async () => db.$client.close());

await app.listen({ port: config.port, host: "0.0.0.0" });
app.log.info(`data kept in ${config.dataDir}`);

const stop = async () => {
    await app.close();
    process.exit(0);
};
process.once("SIGTERM", () => void stop());
process.once("SIGINT", () => void stop());
