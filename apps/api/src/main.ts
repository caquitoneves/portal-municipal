import { criarApp } from "./app.ts";
import { lerEnv } from "./env.ts";

const env = lerEnv();
const app = await criarApp(env);
app.enableShutdownHooks();
await app.listen(env.API_PORT, env.API_HOST);
console.log(`API em http://${env.API_HOST}:${env.API_PORT}/api/health`);
