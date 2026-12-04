import { createHmac, randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { AppError } from "../../common/errors/app-error.js";
import { requireActiveSalonMembership } from "../../common/authorization/salon-authorization.js";
import { AuditEventModel } from "../audit/audit-event.model.js";
import {
  BarberProfileModel,
  type BarberProfileDocument,
} from "../barbers/barber-profile.model.js";
import { CustomerModel } from "../customers/customer.model.js";
import { CustomerRepository } from "../customers/customer.repository.js";
import { SalonMembershipModel } from "../memberships/salon-membership.model.js";
import { SalonServiceModel } from "../services/service.model.js";
import { AssignmentModel } from "../queue/assignment.model.js";
import { QueueService } from "../queue/queue.service.js";
import { createDomainEvent, silentEventPublisher, type EventPublisher } from "../realtime/event-publisher.js";
import { VisitModel, type VisitDocument } from "./visit.model.js";
import { VisitRepository } from "./visit.repository.js";

export class VisitService {
  private readonly visits = new VisitRepository();
  private readonly customers = new CustomerRepository();

  constructor(
    private readonly tokenSecret: string,
    private readonly queue: QueueService,
    private readonly publisher: EventPublisher = silentEventPublisher,
  ) {}

  async listForStaff(actorId: string, salonId: string, status: string | undefined, page: number, pageSize: number) {
    const membership = await requireActiveSalonMembership(actorId, salonId);
    const filter: Record<string, unknown> = status ? { status } : {};
    if (membership.role === "BARBER") {
      const profile = await BarberProfileModel.findOne({ salonId, userId: actorId }).select("_id").exec();
      if (!profile) throw new AppError(404, "BARBER_PROFILE_NOT_FOUND", "Barber profile not found");
      filter.$or = [
        { status: "WAITING", requestedBarberProfileId: { $exists: false } },
        { status: "WAITING", requestedBarberProfileId: profile._id },
        { assignedBarberProfileId: profile._id, status: { $in: ["ASSIGNED", "IN_PROGRESS"] } },
      ];
    }
    const [visits, total] = await this.visits.listInSalon(salonId, filter, page, pageSize);
    return {
      visits: visits.map((visit) => toStaffVisit(visit)),
      pagination: { page, pageSize, total },
    };
  }

  async getForStaff(actorId: string, salonId: string, visitId: string) {
    const membership = await requireActiveSalonMembership(actorId, salonId);
    const visit = await this.visits.findInSalon(salonId, visitId);
    if (!visit) throw new AppError(404, "VISIT_NOT_FOUND", "Visit not found");
    if (membership.role === "BARBER") {
      const profile = await BarberProfileModel.findOne({ salonId, userId: actorId }).select("_id").exec();
      const isRequested = visit.requestedBarberProfileId?.toString() === profile?.id;
      const isAssigned = visit.assignedBarberProfileId?.toString() === profile?.id;
      const isVisibleQueueEntry = visit.status === "WAITING" &&
        (!visit.requestedBarberProfileId || isRequested);
      if (!isRequested && !isAssigned && !isVisibleQueueEntry) {
        throw new AppError(404, "VISIT_NOT_FOUND", "Visit not found");
      }
    }
    const customer = await CustomerModel.findOne({ _id: visit.customerId, salonId })
      .select("name")
      .lean()
      .exec();
    return toStaffVisit(visit, customer?.name);
  }

  async addService(actorId: string, salonId: string, visitId: string, serviceId: string) {
    await requireActiveSalonMembership(actorId, salonId, ["BARBER"]);
    const session = await mongoose.startSession();
    let updated: VisitDocument | undefined;
    try {
      await session.withTransaction(async () => {
        const [profile, visit, service] = await Promise.all([
          BarberProfileModel.findOne({ userId: actorId, salonId }).session(session).exec(),
          VisitModel.findOne({
            _id: visitId,
            salonId,
            assignedBarberProfileId: { $exists: true },
            status: { $in: ["ASSIGNED", "IN_PROGRESS"] },
          }).session(session).exec(),
          SalonServiceModel.findOne({ _id: serviceId, salonId, active: true }).session(session).exec(),
        ]);
        if (!profile || !visit || visit.assignedBarberProfileId?.toString() !== profile.id || profile.activeVisitId?.toString() !== visit.id) {
          throw new AppError(403, "VISIT_ASSIGNMENT_REQUIRED", "Only the assigned barber can update this visit");
        }
        if (!service) throw new AppError(404, "SERVICE_NOT_FOUND", "Active salon service not found");
        if (visit.services.some((item) => item.serviceId.toString() === service.id)) {
          throw new AppError(409, "SERVICE_ALREADY_ADDED", "This service is already included in the visit");
        }
        const now = new Date();
        visit.services.push({
          serviceId: service._id,
          serviceName: service.name,
          priceSnapshot: service.price,
          durationSnapshot: service.estimatedDuration,
          addedBy: new mongoose.Types.ObjectId(actorId),
          addedByType: "USER",
          addedAt: now,
          kind: "ADDITIONAL",
        });
        visit.serviceTotal = roundPrice(visit.services.reduce((sum, item) => sum + item.priceSnapshot, 0));
        await visit.save({ session });
        await AuditEventModel.create([{
          salonId,
          actorId,
          action: "VISIT_SERVICE_ADDED",
          entityType: "Visit",
          entityId: visit._id,
          metadata: { serviceId: service.id, kind: "ADDITIONAL" },
        }], { session });
        updated = visit;
      });
    } finally {
      await session.endSession();
    }
    if (!updated) throw new Error("Service addition transaction completed without a visit");
    this.publishVisitEvent("service:updated", salonId, updated.id, {
      visitId: updated.id,
      serviceTotal: updated.serviceTotal,
    });
    await this.queue.refreshWaitingEstimates(salonId);
    return toStaffVisit(updated);
  }

  async start(actorId: string, salonId: string, visitId: string) {
    await requireActiveSalonMembership(actorId, salonId, ["BARBER"]);
    const session = await mongoose.startSession();
    let updated: VisitDocument | undefined;
    try {
      await session.withTransaction(async () => {
        const profile = await BarberProfileModel.findOne({
          userId: actorId,
          salonId,
          availability: "BUSY",
          activeVisitId: visitId,
        }).session(session).exec();
        if (!profile) throw new AppError(403, "VISIT_ASSIGNMENT_REQUIRED", "This visit is not assigned to you");
        const visit = await VisitModel.findOneAndUpdate(
          {
            _id: visitId,
            salonId,
            status: "ASSIGNED",
            assignedBarberProfileId: profile._id,
          },
          { $set: { status: "IN_PROGRESS", startedAt: new Date() } },
          { returnDocument: "after", session },
        ).exec();
        if (!visit) throw new AppError(409, "INVALID_VISIT_TRANSITION", "Visit is not ready to start");
        await AuditEventModel.create([{
          salonId,
          actorId,
          action: "SERVICE_STARTED",
          entityType: "Visit",
          entityId: visit._id,
          metadata: { barberProfileId: profile.id },
        }], { session });
        updated = visit;
      });
    } finally {
      await session.endSession();
    }
    if (!updated) throw new Error("Service start transaction completed without a visit");
    this.publishVisitEvent("service:started", salonId, updated.id, {
      visitId: updated.id,
      status: updated.status,
    });
    await this.queue.refreshWaitingEstimates(salonId);
    await this.queue.publishQueueState(salonId);
    return toStaffVisit(updated);
  }

  async complete(actorId: string, salonId: string, visitId: string) {
    await requireActiveSalonMembership(actorId, salonId, ["BARBER"]);
    const session = await mongoose.startSession();
    let updated: VisitDocument | undefined;
    try {
      await session.withTransaction(async () => {
        const visit = await VisitModel.findOne({
          _id: visitId,
          salonId,
          status: "IN_PROGRESS",
          assignedBarberProfileId: { $exists: true },
        }).session(session).exec();
        if (!visit) throw new AppError(409, "INVALID_VISIT_TRANSITION", "Only an in-progress visit can be completed");
        const profile = await BarberProfileModel.findOne({
          userId: actorId,
          salonId,
          activeVisitId: visit._id,
          availability: "BUSY",
        }).session(session).exec();
        if (!profile || visit.assignedBarberProfileId?.toString() !== profile.id) {
          throw new AppError(403, "VISIT_ASSIGNMENT_REQUIRED", "Only the assigned barber can complete this visit");
        }
        const now = new Date();
        const released = await BarberProfileModel.updateOne(
          { _id: profile._id, salonId, activeVisitId: visit._id, availability: "BUSY" },
          { $set: { availability: "AVAILABLE", lastAvailableAt: now }, $unset: { activeVisitId: 1 } },
          { session },
        );
        if (released.modifiedCount !== 1) {
          throw new AppError(409, "BARBER_ASSIGNMENT_CONFLICT", "The barber assignment changed concurrently");
        }
        const assignment = await AssignmentModel.updateOne(
          { salonId, visitId: visit._id, barberProfileId: profile._id, status: "ACTIVE" },
          { $set: { status: "COMPLETED", releasedAt: now } },
          { session },
        );
        if (assignment.modifiedCount !== 1) {
          throw new AppError(409, "ASSIGNMENT_NOT_ACTIVE", "The active assignment was not found");
        }
        const currentAssignment = [...visit.assignments].reverse().find((item) => !item.releasedAt);
        if (currentAssignment) {
          currentAssignment.releasedAt = now;
          currentAssignment.reason = "COMPLETED";
        }
        visit.status = "COMPLETED";
        visit.completedAt = now;
        await visit.save({ session });
        await this.customers.incrementCompletedVisit(salonId, visit.customerId, now, session);
        await AuditEventModel.create([{
          salonId,
          actorId,
          action: "SERVICE_COMPLETED",
          entityType: "Visit",
          entityId: visit._id,
          metadata: { serviceTotal: visit.serviceTotal, valueType: "COMPLETED_SERVICE_VALUE" },
        }], { session });
        updated = visit;
      });
    } finally {
      await session.endSession();
    }
    if (!updated) throw new Error("Service completion transaction completed without a visit");
    this.publishVisitEvent("service:completed", salonId, updated.id, {
      visitId: updated.id,
      status: updated.status,
      serviceTotal: updated.serviceTotal,
    });
    await this.queue.assignWaitingVisits(salonId);
    return toStaffVisit(updated);
  }

  async skip(actorId: string, salonId: string, visitId: string) {
    const membership = await requireActiveSalonMembership(actorId, salonId, ["OWNER", "BARBER"]);
    const session = await mongoose.startSession();
    let updated: VisitDocument | undefined;
    let releasedProfileId: string | undefined;
    try {
      await session.withTransaction(async () => {
        const visit = await VisitModel.findOne({
          _id: visitId,
          salonId,
          status: { $in: ["WAITING", "ASSIGNED"] },
        }).session(session).exec();
        if (!visit) throw new AppError(409, "INVALID_VISIT_TRANSITION", "Visit cannot be skipped in its current state");
        let profile: BarberProfileDocument | null = null;
        releasedProfileId = undefined;
        if (membership.role === "BARBER") {
          profile = await BarberProfileModel.findOne({
            userId: actorId,
            salonId,
            activeVisitId: visit._id,
            availability: "BUSY",
          }).session(session).exec();
          if (!profile || visit.assignedBarberProfileId?.toString() !== profile.id || visit.status !== "ASSIGNED") {
            throw new AppError(403, "VISIT_ASSIGNMENT_REQUIRED", "Only the assigned barber can mark this visit absent");
          }
        } else if (visit.status === "ASSIGNED" && visit.assignedBarberProfileId) {
          profile = await BarberProfileModel.findOne({
            _id: visit.assignedBarberProfileId,
            salonId,
            activeVisitId: visit._id,
          }).session(session).exec();
          if (!profile) {
            throw new AppError(409, "BARBER_ASSIGNMENT_CONFLICT", "The active barber assignment could not be found");
          }
        }
        const now = new Date();
        if (profile) {
          const release = await BarberProfileModel.updateOne(
            { _id: profile._id, activeVisitId: visit._id, availability: "BUSY" },
            { $set: { availability: "AVAILABLE", lastAvailableAt: now }, $unset: { activeVisitId: 1 } },
            { session },
          );
          if (release.modifiedCount !== 1) {
            throw new AppError(409, "BARBER_ASSIGNMENT_CONFLICT", "The barber assignment changed concurrently");
          }
          const activeAssignment = await AssignmentModel.updateOne(
            { salonId, visitId: visit._id, barberProfileId: profile._id, status: "ACTIVE" },
            { $set: { status: "SKIPPED", releasedAt: now } },
            { session },
          );
          if (activeAssignment.modifiedCount !== 1) {
            throw new AppError(409, "ASSIGNMENT_NOT_ACTIVE", "The active assignment was not found");
          }
          const current = [...visit.assignments].reverse().find((item) => !item.releasedAt);
          if (current) {
            current.releasedAt = now;
            current.reason = "SKIPPED";
          }
          releasedProfileId = profile.id;
        }
        visit.status = "SKIPPED";
        visit.skippedAt = now;
        visit.set("assignedBarberProfileId", undefined);
        await visit.save({ session });
        await AuditEventModel.create([{
          salonId,
          actorId,
          action: "VISIT_SKIPPED",
          entityType: "Visit",
          entityId: visit._id,
          metadata: { releasedBarberProfileId: releasedProfileId ?? null },
        }], { session });
        updated = visit;
      });
    } finally {
      await session.endSession();
    }
    if (!updated) throw new Error("Skip transaction completed without a visit");
    this.publishVisitEvent("visit:skipped", salonId, updated.id, {
      visitId: updated.id,
      status: updated.status,
    });
    if (releasedProfileId) await this.queue.assignWaitingVisits(salonId);
    else await this.queue.publishQueueState(salonId);
    return toStaffVisit(updated);
  }

  async getPublicTracking(token: string) {
    const visit = await VisitModel.findOne({ trackingTokenHash: this.hash(token) }).exec();
    if (!visit) throw new AppError(404, "TRACKING_NOT_FOUND", "Tracking token is invalid or expired");
    const position = visit.status === "WAITING"
      ? await VisitModel.countDocuments({
        salonId: visit.salonId,
        status: "WAITING",
        $or: [
          { queuePriority: { $lt: visit.queuePriority } },
          { queuePriority: visit.queuePriority, queueSequence: { $lt: visit.queueSequence } },
        ],
      }) + 1
      : null;
    return {
      tokenNumber: visit.tokenNumber,
      status: visit.status,
      queuePosition: position,
      services: visit.services.map((service) => service.serviceName),
      estimatedWait: {
        minMinutes: visit.estimatedWaitMin,
        maxMinutes: visit.estimatedWaitMax,
        isEstimate: true,
      },
    };
  }

  async rotateTrackingToken(actorId: string, salonId: string, visitId: string) {
    await requireActiveSalonMembership(actorId, salonId, ["OWNER"]);
    const token = randomBytes(32).toString("base64url");
    const session = await mongoose.startSession();
    let version: number | undefined;
    try {
      await session.withTransaction(async () => {
        const visit = await VisitModel.findOneAndUpdate(
          { _id: visitId, salonId },
          { $set: { trackingTokenHash: this.hash(token) }, $inc: { trackingTokenVersion: 1 } },
          { returnDocument: "after", session },
        ).exec();
        if (!visit) throw new AppError(404, "VISIT_NOT_FOUND", "Visit not found");
        await AuditEventModel.create([{
          salonId,
          actorId,
          action: "TRACKING_TOKEN_ROTATED",
          entityType: "Visit",
          entityId: visit._id,
          metadata: { trackingTokenVersion: visit.trackingTokenVersion },
        }], { session });
        version = visit.trackingTokenVersion;
      });
    } finally {
      await session.endSession();
    }
    if (!version) throw new Error("Tracking token rotation completed without a version");
    return { token, trackingPath: "/api/v1/public/tracking/status" };
  }

  private hash(token: string): string {
    return createHmac("sha256", this.tokenSecret).update(token).digest("hex");
  }

  private publishVisitEvent(
    name: "service:updated" | "service:started" | "service:completed" | "visit:skipped",
    salonId: string,
    visitId: string,
    payload: Record<string, unknown>,
  ): void {
    this.publisher.publish(createDomainEvent({
      name,
      salonId,
      visitId,
      visibility: "PRIVATE",
      payload,
    }));
    this.publisher.publish(createDomainEvent({
      name,
      salonId,
      visitId,
      visibility: "VISIT_TRACKING",
      payload,
    }));
  }
}

function toStaffVisit(visit: VisitDocument, customerName?: string) {
  return {
    id: visit.id,
    tokenNumber: visit.tokenNumber,
    queueSequence: visit.queueSequence,
    status: visit.status,
    source: visit.source,
    ...(customerName ? { customerName } : {}),
    services: visit.services.map((service) => ({
      serviceId: service.serviceId.toString(),
      name: service.serviceName,
      price: service.priceSnapshot,
      durationMinutes: service.durationSnapshot,
      kind: service.kind,
    })),
    serviceTotal: visit.serviceTotal,
    estimatedWait: {
      minMinutes: visit.estimatedWaitMin,
      maxMinutes: visit.estimatedWaitMax,
      isEstimate: true,
    },
    ...(visit.assignedBarberProfileId
      ? { assignedBarberProfileId: visit.assignedBarberProfileId.toString() }
      : {}),
    createdAt: visit.createdAt,
    ...(visit.startedAt ? { startedAt: visit.startedAt } : {}),
    ...(visit.completedAt ? { completedAt: visit.completedAt } : {}),
    ...(visit.skippedAt ? { skippedAt: visit.skippedAt } : {}),
  };
}

function roundPrice(price: number): number {
  return Math.round((price + Number.EPSILON) * 100) / 100;
}
