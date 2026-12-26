import { env, createLogger, connectRabbit, assertTopology } from "../src";

const log = createLogger("smoke");
const conn = await connectRabbit(env.RABBITMQ_URL, log);
const ch = await conn.createChannel();
await assertTopology(ch);

log.info("topology created, check the RabbitMQ UI");

await ch.close();
await conn.close();
