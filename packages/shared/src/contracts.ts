import { z } from "zod";

export const CHANNELS = ["email", "sms", "push"] as const;
export type ChannelName = (typeof CHANNELS)[number];

// priority name -> AMQP priority number (higher is more urgent)
export const PRIORITIES = { high: 9, normal: 5, low: 1 } as const;
export type PriorityName = keyof typeof PRIORITIES;

export const deliveryMessageSchema = z.object({
  notificationId: z.uuid(),
  channel: z.enum(CHANNELS),
  recipient: z.string().min(1),
  template: z.string().min(1),
  variables: z.record(z.string(), z.string()),
});
export type DeliveryMessage = z.infer<typeof deliveryMessageSchema>;

/** What workers publish to the events exchange (used from Stage 6). */
export const eventSchema = z.object({
  eventId: z.uuid(),
  type: z.enum([
    "notification.sent",
    "notification.retrying",
    "notification.failed",
  ]),
  notificationId: z.uuid(),
  channel: z.enum(CHANNELS),
  attempt: z.number().int(),
  error: z.string().optional(),
  occurredAt: z.string(),
});
export type NotificationEvent = z.infer<typeof eventSchema>;
