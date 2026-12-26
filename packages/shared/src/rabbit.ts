import amqp from "amqplib";
import type { ConfirmChannel, Options } from "amqplib";
import type { Logger } from "./logger";
import { sleep } from "./util";

export type RabbitConnection = Awaited<ReturnType<typeof amqp.connect>>;

export async function connectRabbit(
  url: string,
  log: Logger,
  retries = 20,
): Promise<RabbitConnection> {
  for (let attempt = 1; ; attempt++) {
    try {
      const conn = await amqp.connect(url);
      conn.on("error", (err) => log.error({ err }, "rabbit connection error"));
      return conn;
    } catch (error) {
      if (attempt >= retries) throw error;
      log.warn({ attempt }, "rabbit not ready, retrying in 2s");
      await sleep(2000);
    }
  }
}

/** If the connection drops unexpectedly, exit and let Docker restart us. */
export function exitOnClose(
  conn: RabbitConnection,
  log: Logger,
  isShuttingDown: () => boolean,
) {
  conn.on("close", () => {
    if (isShuttingDown()) return;
    log.fatal("rabbit connection lost; exiting so the supervisor restarts us");
    process.exit(1);
  });
}

/** Publish and wait for the broker's confirm. Rejects if it was not accepted. */
export async function publishConfirm(
  ch: ConfirmChannel,
  exchange: string,
  routingKey: string,
  content: Buffer,
  options?: Options.Publish,
): Promise<void> {
  return new Promise((resolve, reject) => {
    ch.publish(
      exchange,
      routingKey,
      content,
      { persistent: true, contentType: "application/json", ...options },
      (err) => (err ? reject(err) : resolve()),
    );
  });
}
