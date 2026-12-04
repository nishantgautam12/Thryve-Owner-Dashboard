import { createHmac, randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { AppError } from "../../common/errors/app-error.js";
import { AuditEventModel } from "../audit/audit-event.model.js";
import { SalonModel } from "../salons/salon.model.js";
import { MonitorTokenModel } from "./monitor-token.model.js";
import { QueueService } from "../queue/queue.service.js";

const TOKEN_TTL_MS = 24 * 60 * 60 * 1_000;

export class MonitorService {
  constructor(
    private readonly tokenSecret: string,
    private readonly queue: QueueService,
  ) {}

  async create(actorId: string, salonId: string) {
    const salon = await SalonModel.findById(salonId).select("_id").exec();
    if (!salon) throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
    const session = await mongoose.startSession();
    let tokenId: string | undefined;
    try {
      await session.withTransaction(async () => {
        const [record] = await MonitorTokenModel.create([{
          salonId,
          tokenHash: this.hash(token),
          expiresAt,
          createdBy: actorId,
        }], { session });
        if (!record) throw new Error("Monitor token creation did not return a document");
        await AuditEventModel.create([{
          actorId,
          action: "MONITOR_TOKEN_CREATED",
          entityType: "MonitorToken",
          entityId: record._id,
          metadata: { salonId, expiresAt },
        }], { session });
        tokenId = record.id;
      });
    } finally {
      await session.endSession();
    }
    if (!tokenId) throw new Error("Monitor token transaction completed without a token");
    return { token, id: tokenId, expiresAt };
  }

  async revoke(actorId: string, salonId: string, tokenId: string): Promise<void> {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const token = await MonitorTokenModel.findOneAndUpdate(
          { _id: tokenId, salonId, revokedAt: { $exists: false } },
          { $set: { revokedAt: new Date() } },
          { returnDocument: "after", session },
        ).exec();
        if (!token) throw new AppError(404, "MONITOR_TOKEN_NOT_FOUND", "Monitor token not found");
        await AuditEventModel.create([{
          salonId,
          actorId,
          action: "MONITOR_TOKEN_REVOKED",
          entityType: "MonitorToken",
          entityId: token._id,
          metadata: {},
        }], { session });
      });
    } finally {
      await session.endSession();
    }
  }

  async getPublicState(slug: string, token: string) {
    const salon = await SalonModel.findOne({ slug, status: "ACTIVE" }).select("_id slug").exec();
    if (!salon) throw new AppError(404, "SALON_NOT_FOUND", "Salon not found");
    const credential = await MonitorTokenModel.findOne({
      salonId: salon._id,
      tokenHash: this.hash(token),
      revokedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    }).select("+tokenHash").exec();
    if (!credential) throw new AppError(401, "INVALID_MONITOR_TOKEN", "Monitor token is invalid or expired");
    return { salon: { slug: salon.slug }, queue: await this.queue.getQueueState(salon.id) };
  }

  async getSalonIdForToken(token: string): Promise<string | null> {
    const credential = await MonitorTokenModel.findOne({
      tokenHash: this.hash(token),
      revokedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    }).select("+tokenHash salonId").exec();
    return credential?.salonId.toString() ?? null;
  }

  private hash(token: string): string {
    return createHmac("sha256", this.tokenSecret).update(token).digest("hex");
  }
}
