import { AppError } from "../../common/errors/app-error.js";
import { CustomerModel } from "../customers/customer.model.js";
import { VisitModel } from "../visits/visit.model.js";
import {
  NotificationModel,
  type NotificationChannel,
  type NotificationDocument,
} from "./notification.model.js";

export interface NotificationDelivery {
  idempotencyKey: string;
  channel: NotificationChannel;
  customerId: string;
  visitId: string;
  trigger: string;
  phone?: string;
}

export interface NotificationProvider {
  send(delivery: NotificationDelivery): Promise<{ providerReference?: string }>;
}

const CHANNELS: Array<{ key: "webPush" | "whatsapp" | "sms"; channel: NotificationChannel }> = [
  { key: "webPush", channel: "WEB_PUSH" },
  { key: "whatsapp", channel: "WHATSAPP" },
  { key: "sms", channel: "SMS" },
];
const MAX_ATTEMPTS = 5;
const LOCK_TTL_MS = 5 * 60_000;

export class NotificationService {
  constructor(private readonly provider?: NotificationProvider) {}

  async enqueueForVisit(salonId: string, visitId: string, trigger: string): Promise<number> {
    const visit = await VisitModel.findOne({ _id: visitId, salonId }).select("customerId").lean().exec();
    if (!visit) throw new AppError(404, "VISIT_NOT_FOUND", "Visit not found");
    const customer = await CustomerModel.findOne({ _id: visit.customerId, salonId })
      .select("notificationConsent")
      .lean()
      .exec();
    if (!customer) throw new AppError(404, "CUSTOMER_NOT_FOUND", "Customer not found");
    let queued = 0;
    for (const { key, channel } of CHANNELS) {
      if (!customer.notificationConsent[key]) continue;
      try {
        await NotificationModel.create({
          salonId,
          customerId: visit.customerId,
          visitId,
          trigger,
          idempotencyKey: `${visitId}:${trigger}:${channel}`,
          status: "QUEUED",
          attempts: [],
        });
        queued += 1;
      } catch (error) {
        if (!isDuplicateKey(error)) throw error;
        const existing = await NotificationModel.exists({
          salonId,
          idempotencyKey: `${visitId}:${trigger}:${channel}`,
        });
        if (!existing) throw error;
      }
    }
    return queued;
  }

  async dispatchPending(salonId: string, limit = 50): Promise<number> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new AppError(400, "INVALID_NOTIFICATION_BATCH", "Notification batch size must be between 1 and 100");
    }
    if (!this.provider) {
      throw new AppError(503, "NOTIFICATION_PROVIDER_NOT_CONFIGURED", "No notification delivery provider is configured");
    }
    let sent = 0;
    for (let index = 0; index < limit; index += 1) {
      const now = new Date();
      const notification = await NotificationModel.findOneAndUpdate(
        {
          salonId,
          "attempts.4": { $exists: false },
          $or: [
            { status: "QUEUED" },
            { status: "FAILED", nextAttemptAt: { $lte: now } },
            { status: "PROCESSING", lockedAt: { $lte: new Date(now.getTime() - LOCK_TTL_MS) } },
          ],
        },
        { $set: { status: "PROCESSING", lockedAt: now }, $unset: { nextAttemptAt: 1 } },
        { sort: { createdAt: 1 }, returnDocument: "after" },
      ).exec();
      if (!notification) break;
      await this.deliverOne(notification);
      sent += 1;
    }
    return sent;
  }

  async recordReceipt(
    salonId: string,
    notificationId: string,
    input: { status: "DELIVERED" | "FAILED"; providerReference?: string; failureCode?: string },
  ): Promise<void> {
    const notification = await NotificationModel.findOne({
      _id: notificationId,
      salonId,
    }).exec();
    if (!notification) throw new AppError(404, "NOTIFICATION_NOT_FOUND", "Accepted notification not found");
    if (notification.status === input.status) return;
    if (notification.status !== "ACCEPTED") {
      throw new AppError(409, "NOTIFICATION_RECEIPT_CONFLICT", "Notification is not awaiting a receipt");
    }
    const attempt = [...notification.attempts].reverse().find((item) => item.status === "ACCEPTED");
    if (!attempt) throw new AppError(409, "NOTIFICATION_RECEIPT_CONFLICT", "No accepted attempt is awaiting a receipt");
    if (
      input.providerReference &&
      attempt.providerReference &&
      input.providerReference !== attempt.providerReference
    ) {
      throw new AppError(404, "NOTIFICATION_NOT_FOUND", "Accepted notification not found");
    }
    attempt.status = input.status;
    if (input.failureCode) attempt.failureCode = input.failureCode;
    notification.status = input.status;
    await notification.save();
  }

  private async deliverOne(notification: NotificationDocument): Promise<void> {
    if (!this.provider) return;
    const customer = await CustomerModel.findOne({
      _id: notification.customerId,
      salonId: notification.salonId,
    }).select("+phoneNormalized notificationConsent").exec();
    if (!customer) {
      await this.failAttempt(notification, "CUSTOMER_NOT_FOUND");
      return;
    }
    const channel = channelFromKey(notification.idempotencyKey);
    const consentKey = channel === "WEB_PUSH" ? "webPush" : channel?.toLowerCase();
    if (!channel || !consentKey || !customer.notificationConsent[consentKey as "webPush" | "whatsapp" | "sms"]) {
      await this.failAttempt(notification, "CONSENT_REVOKED");
      return;
    }
    if (channel !== "WEB_PUSH" && !customer.phoneNormalized) {
      await this.failAttempt(notification, "RECIPIENT_UNAVAILABLE");
      return;
    }
    try {
      const result = await this.provider.send({
        idempotencyKey: notification.idempotencyKey,
        channel,
        customerId: customer.id,
        visitId: notification.visitId.toString(),
        trigger: notification.trigger,
        ...(channel === "WEB_PUSH" ? {} : { phone: customer.phoneNormalized }),
      });
      notification.attempts.push({
        channel,
        status: "ACCEPTED",
        ...(result.providerReference ? { providerReference: result.providerReference } : {}),
        attemptedAt: new Date(),
      });
      notification.status = "ACCEPTED";
      notification.set("lockedAt", undefined);
      await notification.save();
    } catch {
      await this.failAttempt(notification, "PROVIDER_DELIVERY_FAILED");
    }
  }

  private async failAttempt(notification: NotificationDocument, failureCode: string): Promise<void> {
    const channel = channelFromKey(notification.idempotencyKey);
    if (!channel) throw new Error("Notification idempotency key has an invalid channel");
    const attemptCount = notification.attempts.length + 1;
    notification.attempts.push({
      channel,
      status: "FAILED",
      failureCode,
      attemptedAt: new Date(),
    });
    notification.status = "FAILED";
    notification.set("lockedAt", undefined);
    if (attemptCount < MAX_ATTEMPTS) {
      notification.nextAttemptAt = new Date(Date.now() + Math.min(60 * 60_000, 30_000 * 2 ** (attemptCount - 1)));
    }
    await notification.save();
  }
}

function channelFromKey(key: string): NotificationChannel | undefined {
  if (key.endsWith(":WEB_PUSH")) return "WEB_PUSH";
  if (key.endsWith(":WHATSAPP")) return "WHATSAPP";
  if (key.endsWith(":SMS")) return "SMS";
  return undefined;
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}
