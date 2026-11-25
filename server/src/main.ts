import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";

const config = loadConfig();
const app = createApp({ logger: true });

await app.listen({ port: config.port, host: "0.0.0.0" });

const stop = async () => {
    await app.close();
    process.exit(0);
};
process.once("SIGTERM", () => void stop());
process.once("SIGINT", () => void stop());
