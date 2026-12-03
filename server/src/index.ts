import { env } from "./lib/config.js";
import { Engine } from "./engine.js";
import { buildApp } from "./app.js";

const engine = new Engine({ info: (o, m) => console.log(m ?? "", JSON.stringify(o)), warn: (o, m) => console.warn(m ?? "", JSON.stringify(o)) });
const app = await buildApp(engine);

// Answer requests right away from the last snapshot, then refresh in the background.
engine.warm();
await app.listen({ port: env.port, host: env.host });
console.log(`CalScan API on http://${env.host}:${env.port} (data mode: ${env.dataMode})`);
engine.start().catch((e) => console.error("engine start failed", e));

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, async () => { engine.stop(); await app.close(); process.exit(0); });
}
