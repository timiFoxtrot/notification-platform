import type { Channel as AmqpChannel } from "amqplib";
import { CHANNELS, type ChannelName } from "./contracts";

/*
 * Message flow for one channel (email shown; sms and push are identical):
 *
 *   producer ──"email.send"──▶ notif.commands ──"email.*"──▶ email.q ──▶ worker
 *                                    ▲                          │
 *                                    │                          │ nack (no requeue)
 *                       TTL expires, │                          ▼
 *                  key "email.retry" │                       email.dlq   (dead letters)
 *                                    │
 *     email.retry.5s / .30s / .5m ◀──┘── worker publishes here directly to retry later
 *
 *   workers ──"notification.sent" etc.──▶ notif.events ──"notification.*"──▶ status.q
 */

export const EXCHANGES = {
  commands: "notif.commands", // "please send this"
  events: "notif.events", // "this happened"
} as const;

// Each step is its own queue with its own TTL (see the Why note in Stage 4).
// RabbitMQ only expires messages from the head of a queue. If one queue held
// messages with different per-message TTLs, a 5m message at the head would
// hold back a 5s message behind it. One queue per delay avoids that, because
// every message in a queue has the same TTL and so expires in arrival order.
export const RETRY_STEPS = [
  { label: "5s", ttlMs: 5_000 },
  { label: "30s", ttlMs: 30_000 },
  { label: "5m", ttlMs: 300_000 },
] as const;

export const MAX_ATTEMPTS = RETRY_STEPS.length + 1; // first try + 3 retries

export const STATUS_QUEUE = "status.q";

/** Queue names for one channel, e.g. email.q, email.dlq, email.retry.5s. */
export const queueNames = (c: ChannelName) => ({
  main: `${c}.q`,
  dlq: `${c}.dlq`,
  retry: RETRY_STEPS.map((s) => `${c}.retry.${s.label}`),
});

/**
 * Declares every exchange, queue and binding the platform needs. Call it at
 * startup from every service (API and workers), so the order they start in
 * doesn't matter.
 *
 * The assert* calls are idempotent: "create it if missing, otherwise check
 * it matches". If a queue already exists with DIFFERENT arguments (say you
 * change a TTL here), RabbitMQ refuses with PRECONDITION_FAILED and closes
 * the channel. To change a queue's arguments, delete the queue first (or use
 * a policy).
 *
 * Bindings vs. direct publishing:
 * - bindQueue says "deliver messages from exchange X whose routing key
 *   matches pattern P into this queue". Only queues that receive messages
 *   through a named exchange need one.
 * - Every queue is also reachable through RabbitMQ's built-in default
 *   exchange (""), which routes by queue name: publishing to "" with routing
 *   key "email.dlq" lands in the queue named "email.dlq". No binding needed.
 *   amqplib's ch.sendToQueue(name, ...) does exactly that.
 * That's why the DLQ and retry queues have no bindQueue: messages are always
 * sent to them by name, never through notif.commands.
 */
export async function assertTopology(ch: AmqpChannel) {
  // Topic exchanges route on dot-separated keys with wildcards:
  // "*" matches exactly one word, "#" matches zero or more words.
  // durable: the exchange survives a broker restart.
  await ch.assertExchange(EXCHANGES.commands, "topic", { durable: true });
  await ch.assertExchange(EXCHANGES.events, "topic", { durable: true });

  for (const c of CHANNELS) {
    const q = queueNames(c);

    // Dead-letter queue: a plain queue where failed messages wait for a human
    // or a replay script. It has no binding because nothing publishes to it
    // through notif.commands. The broker puts messages here by name via the
    // default exchange (see the main queue's dead-letter settings below).
    // It's declared first so it exists before anything can be dead-lettered
    // into it.
    await ch.assertQueue(q.dlq, { durable: true });

    // Main queue: workers consume from here.
    await ch.assertQueue(q.main, {
      durable: true,
      arguments: {
        // Enables message priorities 0..9 (matches PRIORITIES in contracts).
        // Higher-priority messages are delivered first.
        "x-max-priority": 9,
        // When a worker nacks a message with requeue=false (or it gets
        // rejected), the broker republishes it to the default exchange ("")
        // with routing key "<channel>.dlq". The default exchange routes by
        // queue name, so it lands in the DLQ.
        "x-dead-letter-exchange": "",
        "x-dead-letter-routing-key": q.dlq,
      },
    });
    // The main queue DOES need a binding, because it receives through
    // notif.commands. "email.*" matches both new sends ("email.send") and
    // messages coming back from a retry queue ("email.retry").
    await ch.bindQueue(q.main, EXCHANGES.commands, `${c}.*`);

    // Retry queues act as timers. No one consumes from them. A worker that
    // wants to retry publishes the message straight to e.g. "email.retry.30s"
    // by name (so again, no binding). The message waits out the queue's TTL,
    // then the broker dead-letters it to notif.commands with routing key
    // "<channel>.retry", which matches the main queue's "<channel>.*" binding,
    // so it's delivered to workers again.
    for (const [i, step] of RETRY_STEPS.entries()) {
      await ch.assertQueue(q.retry[i]!, {
        durable: true,
        arguments: {
          // Every message in this queue expires after ttlMs.
          "x-message-ttl": step.ttlMs,
          // On expiry, publish it to notif.commands...
          "x-dead-letter-exchange": EXCHANGES.commands,
          // ...with this key, replacing the message's original routing key.
          "x-dead-letter-routing-key": `${c}.retry`,
        },
      });
    }
  }

  // Status queue: collects every notification.* event (sent, retrying,
  // failed) from workers so one consumer can record delivery status. It's
  // shared by all channels, so it's declared once, outside the loop.
  await ch.assertQueue(STATUS_QUEUE, { durable: true });
  await ch.bindQueue(STATUS_QUEUE, EXCHANGES.events, "notification.*");
}
